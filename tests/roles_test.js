import { assertEquals } from "@std/assert";
import "../extension/js/box/words.js";
import "../extension/js/box/names.js";
import "../extension/js/box/roles.js";

const { merge, resolve } = globalThis.Setsuna.roles;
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
const summary = ({ layers }) => layers.map(({ id, role }) => [id, role]);

Deno.test("without a selection only layers with telling names are added", () => {
  const layers = [read(1, "floor"), read(2, "character"), read(3, "Стена"), read(4, "logo.png")];
  const merged = merge([], { fromSelection: false, kept: [], layers });
  assertEquals(summary(merged), [[1, "floor"], [3, "walls"]]);
  assertEquals(merged.added, 2);
});

Deno.test("selected layers are added whatever their name", () => {
  const merged = merge([], { fromSelection: true, kept: [], layers: [read(2, "IMG_0042")] });
  assertEquals(summary(merged), [[2, "ignore"]]);
});

Deno.test("adding keeps listed layers and the roles they were given", () => {
  const listed = [{ ...read(1, "old name"), role: "ceiling" }];
  const both = [read(1, "floor"), read(2, "wall")];
  const merged = merge(listed, { fromSelection: true, kept: [both[0]], layers: both });
  assertEquals(summary(merged), [[1, "ceiling"], [2, "walls"]]);
  assertEquals(merged.layers[0].name, "floor");
  assertEquals(merged.added, 1);
});

Deno.test("layers that are gone, or in another composition, leave the list", () => {
  const listed = [{ ...read(1, "floor"), role: "floor" }];
  assertEquals(summary(merge(listed, { fromSelection: true, kept: [], layers: [read(5, "wall")] })), [[5, "walls"]]);
});
