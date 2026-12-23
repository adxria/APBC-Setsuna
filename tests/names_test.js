import { assertEquals } from "@std/assert";
import "../extension/js/box/words.js";
import "../extension/js/box/names.js";

const { guess, split } = globalThis.Setsuna.names;

const EXPECTED = {
  floor: [
    "floor",
    "Floor_01.png",
    "wood-floor",
    "FLOOR",
    "Пол",
    "пол_дерево",
    "деревянныйПол",
    "Naive graphite wooden plank texture.png",
    "паркет",
  ],
  ceiling: [
    "Ceiling",
    "concrete ceiling v2",
    "Naive graphite ceiling with hairline cracks.png",
    "plank ceiling",
    "Потолок.webp",
  ],
  walls: [
    "wall",
    "Walls",
    "wallpaper flowers",
    "Naive graphite doodle on Soviet wallpaper.png",
    "wood plank wall",
    "red brick",
    "wall2",
    "Стены",
    "обои цветы",
  ],
  back: ["back", "BackWall", "wall_back", "backwall", "BGWall back", "backwall stone", "Задняя стена"],
  left: ["left", "Left 1.png", "wall-left", "left brick", "leftwall_concrete.png", "левая стена", "слева"],
  right: ["right", "RIGHT_WALL", "Правая стена"],
  front: ["front", "front wall", "Передняя стена"],
  ignore: [
    "character",
    "left hand",
    "left plank",
    "brick and plank",
    "right arm.png",
    "background",
    "полка",
    "стенд",
    "floor to ceiling",
    "",
    "123",
  ],
};

for (const [role, names] of Object.entries(EXPECTED)) {
  Deno.test(`names read as ${role}`, () => {
    for (const name of names) assertEquals(guess(name), role, name);
  });
}

Deno.test("several sides in one wall name mean all walls", () => {
  assertEquals(guess("left right wall"), "walls");
  assertEquals(guess("leftwall rightwall"), "walls");
});

Deno.test("splits camel case, digits and decomposed letters", () => {
  assertEquals(split("BGWallLeft_02"), ["bg", "wall", "left"]);
  assertEquals(split("задний".normalize("NFD")), ["задний"]);
});
