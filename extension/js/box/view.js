// Box Builder: assign roles to texture layers, size the room, build it.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const { host, scrub, roles, geometry, surfaces } = Setsuna;
  const SIZES = ["width", "height", "depth"];
  const $ = (id) => document.getElementById(id);

  let comp = null;
  let layers = [];
  // Sizes changed by hand. The others follow the frame.
  const edited = new Set();

  const wallCount = () => Number(document.querySelector("[name=walls]:checked").value);
  const focalLength = () => $("focal").valueAsNumber;
  const framed = () => geometry.matchFrame(comp, focalLength(), wallCount());

  function say(message, isError = false) {
    $("status").textContent = message;
    $("status").classList.toggle("error", isError);
  }

  function fillSizes() {
    if (!comp || !(focalLength() > 0)) return;
    const size = framed();
    for (const side of SIZES) if (!edited.has(side)) $(side).value = size[side];
  }

  const list = (ids) => ids.map((id) => roles.label(id).toLowerCase()).join(", ");

  // Shows what is wrong or missing. Returns the layer for each surface, or null
  // while there is nothing to build.
  function refresh() {
    const { surfaces: found, missing, conflicts } = roles.resolve(layers, wallCount());
    const clashing = new Set(conflicts.map(({ role }) => role));
    for (const item of $("layers").children) {
      const role = item.querySelector("select").value;
      item.classList.toggle("conflict", clashing.has(role));
      item.classList.toggle("ignored", role === "ignore");
    }

    const some = Object.keys(found).length > 0;
    const notes = conflicts.map(({ role, layers }) =>
      `${roles.label(role)} is set on ${layers.join(" and ")}. Keep one.`
    );
    if (layers.length && !conflicts.length) {
      if (!some) notes.push("Choose what at least one layer is for.");
      else if (missing.length) notes.push(`Left open, without a texture: ${list(missing)}.`);
    }
    $("notes").textContent = notes.join(" ");
    const ready = some && !conflicts.length;
    $("build").disabled = !ready;
    return ready ? found : null;
  }

  function setLayers(next) {
    layers = next;
    $("layers").replaceChildren(...layers.map(row));
    $("clear").hidden = !layers.length;
    return refresh();
  }

  function remove(layer) {
    const index = layers.indexOf(layer);
    setLayers(layers.filter((other) => other !== layer));
    say("");
    // Keep the keyboard where it was.
    const buttons = $("layers").querySelectorAll("button");
    (buttons[Math.min(index, buttons.length - 1)] ?? $("add")).focus();
  }

  function clear() {
    setLayers([]);
    say("");
    $("add").focus();
  }

  function row(layer) {
    const item = document.createElement("li");
    const label = document.createElement("label");
    const name = document.createElement("span");
    const select = document.createElement("select");
    const button = document.createElement("button");
    name.textContent = name.title = layer.name;
    select.append(...roles.ROLES.map(({ id, label }) => new Option(label, id, false, id === layer.role)));
    select.addEventListener("change", () => {
      layer.role = select.value;
      refresh();
    });
    button.type = "button";
    button.className = "remove";
    button.textContent = "×";
    button.title = "Remove from the list";
    button.setAttribute("aria-label", `Remove ${layer.name} from the list`);
    button.addEventListener("click", () => remove(layer));
    label.append(name, select);
    item.append(label, button);
    return item;
  }

  // Takes over what was just read from After Effects.
  function show(newComp, newLayers) {
    comp = newComp;
    $("source").textContent = `From ${comp.name}`;
    fillSizes();
    return setLayers(newLayers);
  }

  async function add() {
    const answer = await host.call("readSelection");
    // The list belongs to one composition.
    if (comp?.key !== answer.comp.key) {
      layers = [];
      edited.clear();
    }
    const before = layers.length;
    for (const id of [...SIZES, "match"]) $(id).disabled = false;
    show(answer.comp, roles.merge(layers, answer.layers));
    say(layers.length > before ? "" : "The selected layers are already in the list.");
  }

  async function build() {
    // The composition and the textures may have changed since they were added.
    const latest = await host.call("readLayers", { compKey: comp.key, layerIds: layers.map(({ id }) => id) });
    const found = show(latest.comp, roles.update(layers, latest.layers));
    if (!found) return; // the list was changed in the meantime

    const size = Object.fromEntries(SIZES.map((side) => [side, $(side).valueAsNumber]));
    const { zoom, camera, center, cameraInside } = geometry.layout(comp, focalLength(), wallCount(), size);
    if (!cameraInside) {
      throw new Error("The room is too shallow: its back wall would be behind the camera. Increase the depth.");
    }
    const built = await host.call("buildBox", {
      compKey: comp.key,
      size,
      center,
      camera,
      zoom,
      surfaces: Object.entries(found).map(([id, layer]) => ({
        layerId: layer.id,
        layerName: layer.name,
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
    $("add").addEventListener("click", guard(add));
    $("clear").addEventListener("click", clear);
    $("room").addEventListener("submit", guard(build));
    for (const id of ["focal", ...SIZES]) scrub.attach($(id));
    $("focal").addEventListener("input", fillSizes);
    for (const side of SIZES) {
      $(side).addEventListener("input", () => {
        if ($(side).valueAsNumber === framed()[side]) edited.delete(side);
        else edited.add(side);
      });
    }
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
