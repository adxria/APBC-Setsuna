// Talks to After Effects. Nothing else in the panel knows about CEP.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const SCRIPTS = ["host.jsx", "box.jsx"];
  const cep = globalThis.__adobe_cep__;
  let ready;

  // ASCII-only, because evalScript mangles other characters.
  const literal = (value) =>
    JSON.stringify(value).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

  const evaluate = (script) => new Promise((resolve) => cep.evalScript(script, resolve));

  async function load() {
    const root = decodeURIComponent(cep.getSystemPath("extension")).replace(/^file:\/{2,3}(?=[A-Za-z]:)/, "");
    for (const script of SCRIPTS) {
      const file = literal(`${root}/jsx/${script}`);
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

  Setsuna.host = { call, background, onThemeChange };
})();
