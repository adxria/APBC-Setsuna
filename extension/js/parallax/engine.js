// Divides a picture into planes. Runs in a worker, because it keeps the
// processor busy for a while, and gets everything it needs in messages:
//
//   start  { wasm, models: { depth, repaint } }
//   open   { file }             answers the depth map, { width, height, values }
//   split  { cuts }             answers { planes: [{ png, depth }] }, far to near
//
// Every message is answered with { id, value } or { id, error }. While a split
// is running, { id, progress } says how far it is, from 0 to 1.
(() => {
  const { planes } = globalThis.Setsuna;
  const { ort } = globalThis;

  // What Depth Anything V2 expects: sides that are multiples of the patch, about
  // 518 pixels on the short one, and colors on the scale of its training data.
  const PATCH = 14;
  const SHORT_SIDE = 37 * PATCH;
  const LONG_SIDE = 74 * PATCH;
  const MEAN = [0.485, 0.456, 0.406];
  const DEVIATION = [0.229, 0.224, 0.225];
  // The only size LaMa takes.
  const REPAINT_SIZE = 512;

  let models = null;
  const sessions = {};
  let picture = null;
  let depth = null;

  function canvas(width, height) {
    const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    return context;
  }

  // Draws a picture at another size.
  function scaled({ data, width, height }, to) {
    const source = canvas(width, height);
    source.putImageData(new ImageData(data, width, height), 0, 0);
    const target = canvas(to.width, to.height);
    target.drawImage(source.canvas, 0, 0, to.width, to.height);
    return target.getImageData(0, 0, to.width, to.height);
  }

  // Pixels as the models take them: all of red, then green, then blue.
  function tensor({ data, width, height }, convert) {
    const size = width * height;
    const values = new Float32Array(3 * size);
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < size; i++) values[c * size + i] = convert(data[i * 4 + c] / 255, c);
    }
    return new ort.Tensor("float32", values, [1, 3, height, width]);
  }

  // Models are opened when first needed. Repainting takes a while to open, and
  // looking at the depth of a picture does not need it.
  const session = (name) =>
    sessions[name] ??= ort.InferenceSession.create(models[name], { executionProviders: ["wasm"] });

  async function measureDepth(source) {
    const { width, height } = source;
    const scale = Math.min(SHORT_SIDE / Math.min(width, height), LONG_SIDE / Math.max(width, height));
    const fit = (side) => Math.max(PATCH, Math.round(side * scale / PATCH) * PATCH);
    const size = { width: fit(width), height: fit(height) };
    const input = tensor(scaled(source, size), (value, c) => (value - MEAN[c]) / DEVIATION[c]);
    const answer = await (await session("depth")).run({ pixel_values: input });
    return { ...size, values: answer.predicted_depth.data };
  }

  // Paints over the marked pixels with what could be behind them. The picture is
  // done as a whole, even if that makes the paint a little soft: in parts, the
  // model loses track of the horizon and everything else that runs across.
  async function repaint(source, marked) {
    const { width, height } = source;
    const size = { width: REPAINT_SIZE, height: REPAINT_SIZE };
    const area = REPAINT_SIZE ** 2;
    const mask = planes.resize(marked, width, height, size.width, size.height).map((value) => value > 0 ? 1 : 0);
    const answer = await (await session("repaint")).run({
      image: tensor(scaled(source, size), (value) => value),
      mask: new ort.Tensor("float32", mask, [1, 1, size.height, size.width]),
    });
    const patch = new Uint8ClampedArray(area * 4).fill(255);
    for (let c = 0; c < 3; c++) for (let i = 0; i < area; i++) patch[i * 4 + c] = answer.output.data[c * area + i];
    const painted = scaled({ ...size, data: patch }, source).data;
    const data = source.data.slice();
    marked.forEach((value, i) => {
      if (value > 0) data.set(painted.subarray(i * 4, i * 4 + 3), i * 4);
    });
    return { width, height, data };
  }

  async function png({ data, width, height }) {
    const context = canvas(width, height);
    context.putImageData(new ImageData(data, width, height), 0, 0);
    return (await context.canvas.convertToBlob({ type: "image/png" })).arrayBuffer();
  }

  // The usual depth of what a mask covers.
  function depthOf(mask, map, width, height) {
    const at = planes.resize(mask, width, height, map.width, map.height);
    let total = 0, weight = 0;
    for (let i = 0; i < at.length; i++) {
      total += at[i] * map.values[i];
      weight += at[i];
    }
    return weight > 0 ? total / weight : 0;
  }

  const commands = {
    start(args) {
      ort.env.wasm.wasmPaths = args.wasm;
      ort.env.wasm.numThreads = args.threads;
      models = args.models;
    },

    async open({ file }) {
      const image = await createImageBitmap(new Blob([file]));
      const context = canvas(image.width, image.height);
      context.drawImage(image, 0, 0);
      const read = context.getImageData(0, 0, image.width, image.height);
      const raw = await measureDepth(read);
      picture = read;
      depth = { ...raw, values: planes.normalize(raw.values) };
      return depth;
    },

    // Takes the nearest plane off the picture, repaints what was behind it, and
    // goes on with that picture, so that every plane is complete.
    async split({ cuts }, progress) {
      const { width, height } = picture;
      const edges = planes.edgeSize(width, height);
      const margin = Math.max(2, Math.round(Math.max(width, height) / 400));
      const found = [];
      let rest = picture, map = depth, clear;
      for (let i = cuts.length - 1; i >= 0; i--) {
        const mask = planes.maskNearer(map, cuts[i], scaled(rest, edges), rest);
        const marked = planes.hole(mask, width, height, margin);
        const behind = await repaint(rest, marked);
        found.unshift({ png: await png(planes.cutOut(rest, behind, mask)), depth: depthOf(mask, map, width, height) });
        rest = behind;
        clear = mask.map((value) => 1 - value);
        progress(1 - i / cuts.length);
        if (i === 0) break;

        const raw = await measureDepth(rest);
        const covered = planes.resize(marked, width, height, map.width, map.height);
        map = { ...map, values: planes.alignDepth(planes.normalize(raw.values), map.values, covered) };
      }
      found.unshift({ png: await png(rest), depth: depthOf(clear, map, width, height) });
      return { planes: found };
    },
  };

  globalThis.onmessage = async ({ data: { id, command, args } }) => {
    try {
      const value = await commands[command](args, (progress) => postMessage({ id, progress }));
      postMessage({ id, value });
    } catch (error) {
      postMessage({ id, error: error?.message ?? String(error) });
    }
  };
})();
