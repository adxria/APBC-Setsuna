import { assertEquals } from "@std/assert";
import "../extension/js/box/words.js";
import "../extension/js/box/names.js";
import "../extension/js/box/roles.js";

const { merge, resolve, update } = globalThis.Setsuna.roles;
const layer = (id, role) => ({ id, name: `layer ${id}`, role });
const ids = (surfaces) => Object.fromEntries(Object.entries(surfaces).map(([k, v]) => [k, v.id]));

Deno.test("one texture covers every wall", () => {
  const layers = [layer(1, "walls"), layer(2, "floor"), layer(3, "ceiling")];
  assertEquals(ids(resolve(layers, 3).surfaces), { back: 1, left: 1, right: 1, floor: 2, ceiling: 3 });
  assertEquals(ids(resolve(layers, 4).surfaces), { back: 1, left: 1, right: 1, front: 1, floor: 2, ceiling: 3 });
});

Deno.test("a single wall beats all walls", () => {
  const { surfaces } = resolve([layer(1, "walls"), layer(2, "back")], 3);
  assertEquals(ids(surfaces), { back: 2, left: 1, right: 1 });
});

Deno.test("surfaces without a texture are reported", () => {
  assertEquals(resolve([layer(1, "back")], 3).missing, ["left", "right", "floor", "ceiling"]);
});

Deno.test("a role given twice is a conflict", () => {
  assertEquals(resolve([layer(1, "floor"), layer(2, "floor")], 3).conflicts, [
    { role: "floor", layers: ["layer 1", "layer 2"] },
  ]);
});

Deno.test("ignored layers and an unused front wall never conflict", () => {
  const layers = [layer(1, "ignore"), layer(2, "ignore"), layer(3, "front"), layer(4, "front")];
  assertEquals(resolve(layers, 3).conflicts, []);
  assertEquals(resolve(layers, 4).conflicts.length, 1);
});

const read = (id, name) => ({ id, name, width: 100, height: 100 });
const summary = (layers) => layers.map(({ id, role }) => [id, role]);

Deno.test("added layers get a role from their name", () => {
  const added = merge([], [read(1, "floor"), read(2, "Стена"), read(3, "IMG_0042")]);
  assertEquals(summary(added), [[1, "floor"], [2, "walls"], [3, "ignore"]]);
});

Deno.test("adding keeps listed layers and the roles they were given", () => {
  const listed = [{ ...read(1, "floor"), role: "ceiling" }];
  assertEquals(summary(merge(listed, [read(1, "floor"), read(2, "wall")])), [[1, "ceiling"], [2, "walls"]]);
});

Deno.test("adding a listed layer again brings its name and size up to date", () => {
  const listed = [{ ...read(1, "floor"), role: "ceiling" }];
  assertEquals(merge(listed, [{ id: 1, name: "tiles", width: 500, height: 400 }]), [
    { id: 1, name: "tiles", width: 500, height: 400, role: "ceiling" },
  ]);
});

Deno.test("updating keeps layers that were not read and adds none", () => {
  const listed = [{ ...read(1, "floor"), role: "floor" }, { ...read(2, "wall"), role: "walls" }];
  const updated = update(listed, [{ ...read(2, "wall"), width: 300 }, read(3, "ceiling")]);
  assertEquals(updated, [listed[0], { ...listed[1], width: 300 }]);
});
