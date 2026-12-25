// Camera and effects of a parallax scene that is already built: ready-made moves,
// and sliders for a move of the user's own.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const { host, ui, controls } = Setsuna;
  const PAUSE = 80; // milliseconds a slider rests before After Effects is told
  const $ = (id) => document.getElementById(`camera-${id}`);
  const { say } = ui.attach($("scene"), $("status"));

  const rows = new Map(); // what shows each slider, by name
  const changed = new Map(); // values on their way to After Effects, by name
  let timer = null;
  let sceneId = null;
  let preset = null; // the move on the scene, which strength and direction refer to
  let queue = Promise.resolve();

  // After Effects gets one command at a time, in the order they were given.
  function send(command, args) {
    queue = queue.then(async () => {
      show(await host.call(command, args));
      say("");
    }).catch((error) => {
      choose(null);
      say(error.message, true);
    });
  }

  function show(scene) {
    $("scene").hidden = !scene;
    $("none").hidden = !!scene;
    if (!scene) return;
    if (scene.id !== sceneId) choose(null);
    sceneId = scene.id;
    $("name").textContent = `${scene.name}, in ${scene.compName}`;
    for (const [name, row] of rows) {
      const slider = scene.sliders[name];
      row.item.hidden = !slider;
      if (!slider || changed.has(name)) continue; // the hand on the slider is right
      row.input.value = slider.value;
      row.number.value = tidy(slider.value);
      row.key.classList.toggle("animated", slider.animated);
      row.key.setAttribute("aria-pressed", slider.key);
      row.key.textContent = slider.key ? "◆" : "◇";
    }
  }

  const tidy = (value) => Number(value.toFixed(1));

  function flush() {
    clearTimeout(timer);
    for (const [name, value] of changed) {
      changed.delete(name);
      send("setSlider", { name, value });
    }
  }

  // Shows a value in both places and hands it over once the slider rests, so that
  // a drag is not a hundred steps to undo.
  function change(name, value) {
    const { input, number } = rows.get(name);
    input.value = value;
    number.value = tidy(value);
    choose(null); // the scene no longer has the move as it was designed
    changed.set(name, value);
    clearTimeout(timer);
    timer = setTimeout(flush, PAUSE);
  }

  function row({ name, min, max, value, hint }) {
    const item = document.createElement("div");
    const label = document.createElement("label");
    const input = Object.assign(document.createElement("input"), { type: "range", min, max, step: 1, value });
    const number = Object.assign(document.createElement("input"), { type: "number", min, max, step: "any", value });
    const key = Object.assign(document.createElement("button"), { type: "button", className: "key", textContent: "◇" });
    input.id = `camera-${name.toLowerCase().replaceAll(" ", "-")}`;
    label.htmlFor = input.id;
    label.textContent = name;
    item.className = "slider";
    item.title = `${hint}. Double-click the slider to reset it.`;
    number.setAttribute("aria-label", `${name}, value`);
    key.title = "Add or remove a keyframe at the current time";
    key.setAttribute("aria-label", `Keyframe for ${name}`);
    input.addEventListener("input", () => change(name, input.valueAsNumber));
    input.addEventListener("change", flush);
    input.addEventListener("dblclick", () => change(name, value));
    number.addEventListener("change", () => {
      const typed = Number.isNaN(number.valueAsNumber) ? value : number.valueAsNumber;
      change(name, Math.min(max, Math.max(min, typed)));
      flush();
    });
    number.addEventListener("keydown", (event) => {
      if (event.key === "Enter") number.blur();
    });
    key.addEventListener("click", () => {
      flush();
      choose(null);
      send("toggleKey", { name });
    });
    item.append(label, input, number, key);
    rows.set(name, { item, input, number, key });
    return item;
  }

  function choose(id) {
    preset = id;
    for (const button of $("presets").children) button.setAttribute("aria-pressed", button.value === id);
  }

  function apply() {
    if (!preset) return;
    const sliders = controls.keyframes(preset, $("strength").valueAsNumber / 100, $("reverse").checked);
    send("setSliders", { title: `Move: ${controls.PRESETS[preset].label}`, sliders });
  }

  function tile([id, { label }]) {
    const button = Object.assign(document.createElement("button"), { type: "button", value: id, textContent: label });
    button.addEventListener("click", () => {
      choose(id);
      apply();
    });
    return button;
  }

  // Time and selection change in After Effects without the panel hearing of it.
  function refresh() {
    const typing = document.hasFocus() && document.activeElement.type === "number";
    if (!changed.size && !typing) send("readScene");
  }

  function start() {
    $("sliders").append(...controls.CONTROLS.map(row));
    $("presets").append(...Object.entries(controls.PRESETS).map(tile));
    $("strength").addEventListener("input", () => $("strengthValue").textContent = `${$("strength").value}%`);
    $("strength").addEventListener("change", apply);
    $("reverse").addEventListener("change", apply);
    for (const radio of document.getElementsByName("animate")) {
      radio.addEventListener("change", () => {
        $("ready").hidden = radio.value !== "preset";
        $("own").hidden = radio.value !== "own";
      });
    }
    $("panel").addEventListener("pointerenter", refresh);
  }

  Setsuna.cameraView = { start, show, refresh };
})();
