// Box Builder: assign roles to texture layers, size the room, build it.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const { host, names, roles, geometry, surfaces } = Setsuna;
  const SIZES = ["width", "height", "depth"];
  const $ = (id) => document.getElementById(id);

  let comp = null;
  let layers = [];
  // Sizes follow the frame until one is typed in.
  const edited = new Set();

  const wallCount = () => Number(document.querySelector("[name=walls]:checked").value);
  const focalLength = () => $("focal").valueAsNumber;

  function say(message, isError = false) {
    $("status").textContent = message;
    $("status").classList.toggle("error", isError);
  }

  function fillSizes() {
    if (!comp || !(focalLength() > 0)) return;
    const size = geometry.matchFrame(comp, focalLength(), wallCount());
    for (const side of SIZES) if (!edited.has(side)) $(side).value = size[side];
  }

  const list = (ids) => ids.map((id) => roles.label(id).toLowerCase()).join(", ");

  function refresh() {
    const { surfaces: found, missing, conflicts } = roles.resolve(layers, wallCount());
    const clashing = new Set(conflicts.map(({ role }) => role));
    for (const item of $("layers").children) {
      const role = item.querySelector("select").value;
      item.classList.toggle("conflict", clashing.has(role));
      item.classList.toggle("ignored", role === "ignore");
    }

    const notes = conflicts.map(({ role, layers }) =>
      `${roles.label(role)} is set on ${layers.join(" and ")}. Keep one.`
    );
    if (layers.length && !conflicts.length) {
      if (!Object.keys(found).length) notes.push("Choose what at least one layer is for.");
      else if (missing.length) notes.push(`No texture for: ${list(missing)}. These will be left open.`);
    }
    $("notes").textContent = notes.join(" ");
    $("build").disabled = !Object.keys(found).length || conflicts.length > 0;
  }

  function showLayers() {
    const items = layers.map((layer) => {
      const item = document.createElement("li");
      const label = document.createElement("label");
      const name = document.createElement("span");
      const select = document.createElement("select");
      name.textContent = name.title = layer.name;
      select.append(...roles.ROLES.map(({ id, label }) => new Option(label, id, false, id === layer.role)));
      select.addEventListener("change", () => {
        layer.role = select.value;
        refresh();
      });
      label.append(name, select);
      item.append(label);
      return item;
    });
    $("layers").replaceChildren(...items);
  }

  async function read() {
    const answer = await host.call("readLayers");
    if (comp?.id !== answer.comp.id) edited.clear();
    comp = answer.comp;
    for (const id of [...SIZES, "match"]) $(id).disabled = false;
    layers = answer.layers.map((layer) => ({ ...layer, role: names.guess(layer.name) }));
    // Recognized layers first; otherwise in composition order.
    layers.sort((a, b) => (a.role === "ignore") - (b.role === "ignore"));
    $("source").textContent = `${answer.fromSelection ? "Selected layers" : "All layers"} in ${comp.name}`;
    showLayers();
    fillSizes();
    refresh();
    say("");
  }

  async function build() {
    const size = Object.fromEntries(SIZES.map((side) => [side, $(side).valueAsNumber]));
    const { zoom, camera, center, cameraInside } = geometry.layout(comp, focalLength(), wallCount(), size);
    if (!cameraInside) {
      throw new Error("The room is too shallow: its back wall would be behind the camera. Increase the depth.");
    }
    const { surfaces: found } = roles.resolve(layers, wallCount());
    const built = await host.call("buildBox", {
      compId: comp.id,
      size,
      center,
      camera,
      zoom,
      surfaces: Object.entries(found).map(([id, layer]) => ({
        layerId: layer.id,
        ...surfaces.describe(id, layer, size),
      })),
    });
    say(`Built. Resize the room on ${built.controller}, in Effect Controls.`);
  }

  // Runs one action at a time and shows what went wrong.
  let busy = false;
  const guard = (action) => async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    try {
      await action();
    } catch (error) {
      say(error.message, true);
    } finally {
      busy = false;
    }
  };

  function start() {
    $("read").addEventListener("click", guard(read));
    $("room").addEventListener("submit", guard(build));
    $("focal").addEventListener("input", fillSizes);
    for (const side of SIZES) $(side).addEventListener("input", () => edited.add(side));
    for (const radio of document.getElementsByName("walls")) {
      radio.addEventListener("change", () => {
        fillSizes();
        refresh();
      });
    }
    $("match").addEventListener("click", () => {
      edited.clear();
      fillSizes();
    });
  }

  Setsuna.boxView = { start };
})();
