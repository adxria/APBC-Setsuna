// Starts the engine in a worker and passes messages to and from it.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const { host, models } = Setsuna;
  const RUNTIME = "vendor/onnxruntime";
  const SCRIPTS = [`${RUNTIME}/ort.wasm.min.js`, "js/parallax/planes.js", "js/parallax/engine.js"];
  // The first is used if the browser lets threads share memory.
  const BINARIES = ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd.wasm"];

  const waiting = new Map();
  let nextId = 1;
  let started;

  const own = (path) => host.files.read(`${host.root()}/${path}`);
  const address = (parts, type) => URL.createObjectURL(new Blob(parts, { type }));

  function send(worker, command, args, { transfer = [], progress } = {}) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve, reject, progress });
      worker.postMessage({ id, command, args }, transfer);
    });
  }

  function receive({ data }) {
    const request = waiting.get(data.id);
    if ("progress" in data) return request.progress?.(data.progress);
    waiting.delete(data.id);
    if ("error" in data) request.reject(new Error(data.error));
    else request.resolve(data.value);
  }

  // A page opened from disk may not start a worker from a file, only from memory.
  async function start() {
    const scripts = SCRIPTS.map(own);
    const worker = new Worker(address(scripts.flatMap((script) => [script, "\n;\n"]), "text/javascript"));
    worker.onmessage = receive;
    worker.onerror = (event) => {
      for (const { reject } of waiting.values()) reject(new Error(`The depth engine stopped: ${event.message}`));
      waiting.clear();
      worker.terminate();
      started = undefined;
    };
    const wasm = {};
    for (const name of BINARIES) wasm[name] = address([own(`${RUNTIME}/${name}`)], "application/wasm");
    const loaded = models.read();
    // Leaves room for After Effects and whatever else is open.
    const threads = Math.min(8, Math.max(2, navigator.hardwareConcurrency - 4));
    await send(worker, "start", { wasm, threads, models: loaded }, { transfer: Object.values(loaded) });
    return worker;
  }

  async function run(command, args, options) {
    const worker = await (started ??= start().catch((error) => {
      started = undefined;
      throw error;
    }));
    return send(worker, command, args, options);
  }

  Setsuna.engine = {
    // Reads a picture from the bytes of a file and measures its depth.
    open: (file) => run("open", { file }),
    // Divides the open picture at the given depths.
    split: (cuts, progress) => run("split", { cuts }, { progress }),
  };
})();
