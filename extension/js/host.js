// Talks to After Effects and to the disk. Nothing else in the panel knows about
// CEP and the Node.js that comes with it.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const SCRIPTS = ["host.jsx", "scene.jsx", "box.jsx", "parallax.jsx"];
  const cep = globalThis.__adobe_cep__;
  let ready;

  // ASCII-only, because evalScript mangles other characters.
  const literal = (value) =>
    JSON.stringify(value).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

  const evaluate = (script) => new Promise((resolve) => cep.evalScript(script, resolve));

  // The folder the panel is installed in.
  const root = () => decodeURIComponent(cep.getSystemPath("extension")).replace(/^file:\/{2,3}(?=[A-Za-z]:)/, "");

  async function load() {
    for (const script of SCRIPTS) {
      const file = literal(`${root()}/jsx/${script}`);
      const answer = await evaluate(`try { $.evalFile(new File(${file})); "ok"; } catch (e) { String(e); }`);
      if (answer !== "ok") throw new Error(`Could not load ${script}: ${answer}`);
    }
  }

  // Runs a command from jsx/ and returns its answer.
  async function call(command, args = null) {
    if (!cep) throw new Error("Open this panel in After Effects.");
    await (ready ??= load().catch((error) => {
      ready = undefined;
      throw error;
    }));
    const answer = await evaluate(`SETSUNA.run(${literal(command)}, ${literal(args)})`);
    let result;
    try {
      result = JSON.parse(answer);
    } catch {
      throw new Error("After Effects did not answer. Close any open dialog and try again.");
    }
    if (!result.ok) throw new Error(result.error);
    return result.value;
  }

  // The panel background After Effects is using, as [red, green, blue].
  function background() {
    if (!cep) return null;
    const { color } = JSON.parse(cep.getHostEnvironment()).appSkinInfo.panelBackgroundColor;
    return [color.red, color.green, color.blue].map(Math.round);
  }

  const onThemeChange = (listener) => cep?.addEventListener("com.adobe.csxs.events.ThemeColorChanged", listener);

  // Only the synchronous functions of Node.js are used. The others can stop
  // answering, without an error, once the panel has been reloaded.
  const node = (name) => globalThis.cep_node.require(name);
  const disk = () => node("fs");

  function read(path) {
    const { buffer, byteOffset, byteLength } = disk().readFileSync(path);
    return buffer.slice(byteOffset, byteOffset + byteLength);
  }

  const write = (path, bytes) => disk().writeFileSync(path, new Uint8Array(bytes));

  // Where the panel keeps files of its own.
  const dataFolder = () => `${globalThis.cep_node.process.env.LOCALAPPDATA}/APBC Setsuna`;

  // The size of a file in bytes, or null if there is none.
  const size = (path) => disk().statSync(path, { throwIfNoEntry: false })?.size ?? null;

  // Downloads a file and keeps it only if it is complete and the right one.
  async function download(url, path, sha256, progress, signal) {
    const part = `${path}.part`;
    disk().mkdirSync(node("path").dirname(path), { recursive: true });
    const file = disk().openSync(part, "w");
    const hash = node("crypto").createHash("sha256");
    let failure = null;
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`The server answered ${response.status}.`);
      const reader = response.body.getReader();
      for (let received = 0;;) {
        const { done, value } = await reader.read();
        if (done) break;
        hash.update(value);
        disk().writeSync(file, value);
        progress(received += value.length);
      }
      if (hash.digest("hex") !== sha256) throw new Error("The file arrived damaged.");
    } catch (error) {
      failure = error;
    }
    disk().closeSync(file);
    if (failure) {
      disk().rmSync(part, { force: true });
      throw new Error(`The download failed. Check your connection and try again. (${failure.message})`);
    }
    disk().renameSync(part, path);
  }

  // Reads a PNG that After Effects is still writing, then deletes it.
  async function takePng(path) {
    const END = "IEND";
    for (let tries = 0; tries < 200; tries++) {
      let bytes = null;
      try {
        bytes = read(path);
      } catch { /* not there yet, or locked while it is written */ }
      // A complete file ends with this mark and a checksum of four bytes.
      if (bytes && String.fromCharCode(...new Uint8Array(bytes.slice(-8, -4))) === END) {
        disk().rmSync(path, { force: true });
        return bytes;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("After Effects did not draw the picture. Try again.");
  }

  // Makes a new folder in parent, named after name.
  function makeFolder(parent, name) {
    const safe = name.replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").replace(/[. ]+$/, "") || "Picture";
    disk().mkdirSync(parent, { recursive: true });
    for (let n = 1;; n++) {
      const path = `${parent}/${n === 1 ? safe : `${safe} ${n}`}`;
      try {
        disk().mkdirSync(path);
        return path;
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
    }
  }

  const removeFolder = (path) => disk().rmSync(path, { recursive: true, force: true });

  Setsuna.host = {
    call,
    root,
    background,
    onThemeChange,
    files: { read, write, size, dataFolder, download, takePng, makeFolder, removeFolder },
  };
})();
