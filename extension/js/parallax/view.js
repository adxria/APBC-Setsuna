// Parallax: take a picture from the composition, look at how it divides into
// planes, build them.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const { host, ui, models, engine, planes, stage, controls, cameraView } = Setsuna;
  const $ = (id) => document.getElementById(`parallax-${id}`);
  const { say, guard } = ui.attach(document.getElementById("parallax"), $("status"));

  let picture = null; // what is being divided, as After Effects described it
  let depth = null;
  let shown = null; // its pixels, at the size of the depth map
  let cuts = [];
  let downloading = null;

  const planeCount = () => Number(document.querySelector("[name=planes]:checked").value);

  function showProgress(fraction) {
    $("progress").hidden = fraction === null;
    if (fraction !== null) $("progress").value = fraction;
  }

  function refreshModels() {
    const ready = models.ready();
    $("models").hidden = ready;
    $("tool").hidden = !ready;
    if (!ready) $("size").textContent = `${Math.round(models.downloadSize() / 1e6)} MB`;
  }

  async function download() {
    downloading = new AbortController();
    $("cancel").hidden = false;
    try {
      await models.download((fraction) => {
        showProgress(fraction);
        say(`Downloading… ${Math.floor(fraction * 100)}%`);
      }, downloading.signal);
      say("");
    } catch (error) {
      if (!downloading.signal.aborted) throw error;
      say("Download canceled.");
    } finally {
      $("cancel").hidden = true;
      showProgress(null);
      refreshModels();
    }
  }

  // Shows the picture with each plane darker than the one in front of it.
  function drawPreview() {
    const { width, height, values } = depth;
    const image = new ImageData(shown.data.slice(), width, height);
    for (let i = 0; i < values.length; i++) {
      const plane = cuts.filter((cut) => values[i] > cut).length;
      const light = 0.2 + 0.8 * plane / cuts.length;
      for (let c = 0; c < 3; c++) image.data[i * 4 + c] *= light;
    }
    $("preview").getContext("2d").putImageData(image, 0, 0);
  }

  // One handle for each cut, all on the same track.
  function showCuts() {
    $("cuts").replaceChildren(...cuts.map((cut, index) => {
      const handle = document.createElement("input");
      Object.assign(handle, { type: "range", min: 0, max: 1, step: 0.005, value: cut });
      handle.setAttribute("aria-label", `Border ${index + 1} between planes, from far to near`);
      handle.addEventListener("input", () => {
        const from = index > 0 ? cuts[index - 1] + 0.01 : 0.005;
        const to = index < cuts.length - 1 ? cuts[index + 1] - 0.01 : 0.995;
        cuts[index] = handle.value = Math.min(to, Math.max(from, handle.valueAsNumber));
        drawPreview();
      });
      return handle;
    }));
    drawPreview();
  }

  function chooseCuts() {
    if (!depth) return;
    cuts = planes.chooseCuts(depth.values, planeCount());
    showCuts();
  }

  async function drawAt(file, { width, height }) {
    const context = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d");
    context.drawImage(await createImageBitmap(new Blob([file])), 0, 0, width, height);
    return context.getImageData(0, 0, width, height);
  }

  async function pick() {
    say("Reading the picture…");
    const read = await host.call("readPicture");
    const file = await host.files.takePng(read.file);
    say("Measuring depth…");
    const measured = await engine.open(file);
    const pixels = await drawAt(file, measured);

    [picture, depth, shown] = [read, measured, pixels];
    Object.assign($("preview"), { width: depth.width, height: depth.height });
    $("source").textContent = `${picture.name}, from ${picture.compName}`;
    $("division").hidden = false;
    $("build").disabled = false;
    chooseCuts();
    say("");
  }

  async function build() {
    // Fails early if the picture is gone. It may still move while it is divided.
    await host.call("locatePicture");

    say(
      "Repainting what is hidden behind each plane. This takes about a minute, longer while another window is in front…",
    );
    showProgress(0);
    let divided;
    try {
      divided = await engine.split(cuts, showProgress);
    } finally {
      showProgress(null);
    }

    say("Building layers…");
    const { comp, corners, folder } = await host.call("locatePicture");
    const scene = stage.describe(comp, picture, corners, divided.planes.map((plane) => plane.depth));
    const target = host.files.makeFolder(folder, picture.name);
    let built;
    try {
      for (const [i, plane] of scene.planes.entries()) {
        plane.file = `${target}/${plane.name}.png`;
        host.files.write(plane.file, divided.planes[i].png);
      }
      built = await host.call("buildParallax", { name: picture.name, controls: controls.CONTROLS, ...scene });
    } catch (error) {
      host.files.removeFolder(target);
      throw error;
    }
    cameraView.show(built);
    say("Built. Nothing moves yet: choose a preset below, or animate it yourself.");
  }

  function open() {
    refreshModels();
    cameraView.refresh();
  }

  function start() {
    cameraView.start();
    $("download").addEventListener("click", guard(download));
    $("cancel").addEventListener("click", () => downloading.abort());
    $("pick").addEventListener("click", guard(pick));
    $("division").addEventListener("submit", guard(build));
    $("auto").addEventListener("click", chooseCuts);
    for (const radio of document.getElementsByName("planes")) radio.addEventListener("change", chooseCuts);
  }

  Setsuna.parallaxView = { start, open };
})();
