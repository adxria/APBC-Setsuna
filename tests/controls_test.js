import { assert, assertEquals } from "@std/assert";
import "../extension/js/parallax/controls.js";

const { CONTROLS, PRESETS, keyframes } = globalThis.Setsuna.controls;

const moving = (sliders) => Object.fromEntries(sliders.map(({ name, values }) => [name, values]));

Deno.test("presets only use sliders that exist and may be moved", () => {
  const names = CONTROLS.filter(({ keep }) => !keep).map(({ name }) => name);
  for (const { moves } of Object.values(PRESETS)) {
    for (const name of Object.keys(moves)) assert(names.includes(name), name);
  }
});

Deno.test("a preset puts every other slider back to rest", () => {
  const values = moving(keyframes("slide"));
  assertEquals(values["Move Sideways"], [-60, 60]);
  assertEquals(values["Move Up"], [0]);
  assertEquals(values["Blur"], [0]);
  assert(!("Depth" in values));
});

Deno.test("still has no keyframes", () => {
  assert(keyframes("still").every(({ values }) => values.length === 1));
});

Deno.test("strength scales a move within the limits of the slider", () => {
  assertEquals(moving(keyframes("slide", 0.5))["Move Sideways"], [-30, 30]);
  assertEquals(moving(keyframes("slide", 2))["Move Sideways"], [-100, 100]);
});

Deno.test("strength does not change what is in focus", () => {
  assertEquals(moving(keyframes("focusPull", 0.5))["Focus"], [0, 100]);
});

Deno.test("a move can run backwards, and does not stay that way", () => {
  assertEquals(moving(keyframes("pushIn", 1, true))["Move Closer"], [50, 0]);
  assertEquals(moving(keyframes("pushIn"))["Move Closer"], [0, 50]);
});
