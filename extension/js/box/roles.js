// Decides which layer textures which surface.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});

  const ROLES = [
    { id: "walls", label: "All walls" },
    { id: "back", label: "Back wall" },
    { id: "left", label: "Left wall" },
    { id: "right", label: "Right wall" },
    { id: "front", label: "Front wall" },
    { id: "floor", label: "Floor" },
    { id: "ceiling", label: "Ceiling" },
    { id: "ignore", label: "Ignore" },
  ];
  const WALLS = ["back", "left", "right", "front"];

  // layers: [{ id, name, role }]
  // Returns the layer for each surface, the surfaces left without a texture,
  // and the roles given to more than one layer.
  function resolve(layers, wallCount) {
    const walls = wallCount === 4 ? WALLS : WALLS.slice(0, 3);
    const wanted = [...walls, "floor", "ceiling"];
    const byRole = new Map();
    for (const layer of layers) {
      if (layer.role !== "walls" && !wanted.includes(layer.role)) continue;
      byRole.set(layer.role, [...(byRole.get(layer.role) ?? []), layer]);
    }

    const conflicts = [...byRole]
      .filter(([, list]) => list.length > 1)
      .map(([role, list]) => ({ role, layers: list.map((layer) => layer.name) }));

    const surfaces = {};
    const missing = [];
    for (const surface of wanted) {
      const layer = byRole.get(surface)?.[0] ?? (walls.includes(surface) ? byRole.get("walls")?.[0] : undefined);
      if (layer) surfaces[surface] = layer;
      else missing.push(surface);
    }
    return { surfaces, missing, conflicts };
  }

  // Adds layers read from the composition to the ones already listed. Selected
  // layers are always added; others only when their name says what they are for,
  // so that a large composition does not flood the list.
  function merge(listed, { fromSelection, kept, layers }) {
    const current = listed.flatMap((layer) => {
      const update = kept.find(({ id }) => id === layer.id);
      return update ? [{ ...update, role: layer.role }] : [];
    });
    const known = new Set(current.map(({ id }) => id));
    const added = layers
      .filter(({ id }) => !known.has(id))
      .map((layer) => ({ ...layer, role: Setsuna.names.guess(layer.name) }))
      .filter(({ role }) => fromSelection || role !== "ignore");
    return { layers: [...current, ...added], added: added.length };
  }

  const label = (id) => ROLES.find((role) => role.id === id).label;

  Setsuna.roles = { ROLES, resolve, merge, label };
})();
