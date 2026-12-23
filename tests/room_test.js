import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import "../extension/js/box/geometry.js";
import "../extension/js/box/surfaces.js";

const { geometry, surfaces } = globalThis.Setsuna;
const HD = { width: 1920, height: 1080 };
const TALL = { width: 1080, height: 1920 };

// Runs an expression against stand-ins for the After Effects objects it uses.
function run(expression, { room, own = {}, eye = [0, 0, 0], value = 100 }) {
  const reader = (values) => (name) => () => {
    assert(name in values, `unknown control ${name}`);
    return values[name];
  };
  const parent = { effect: reader({ "Texture Scale": 100, ...room }), fromWorld: (p) => p };
  const thisComp = { activeCamera: { toWorld: () => eye } };
  const effect = reader({
    "Texture Scale": 100,
    "Texture Offset": [0, 0],
    "Texture Rotation": 1,
    "Mirror Repeats": 0,
    ...own,
  });
  return new Function("thisLayer", "thisComp", "effect", "value", "code", "return eval(code)")(
    { parent },
    thisComp,
    effect,
    value,
    expression,
  );
}

const SIZE = { width: 1920, height: 1080, depth: 2000 };
const ROOM = { Width: 1920, Height: 1080, Depth: 2000 };
const TEXTURE = { width: 960, height: 540, aspect: 1 };

const expressions = (id, texture = TEXTURE) => surfaces.describe(id, texture, SIZE).expressions;

Deno.test("the opening fills the frame at any focal length", () => {
  for (const comp of [HD, TALL]) {
    for (const mm of [15, 35, 85]) {
      const size = geometry.matchFrame(comp, mm, 3);
      const { zoom, camera, center } = geometry.layout(comp, mm, 3, size);
      const opening = center[2] - size.depth / 2;
      const projected = (size.width * zoom) / (opening - camera[2]);
      assertAlmostEquals(projected, comp.width, 1e-9);
    }
  }
});

Deno.test("with four walls the camera starts inside and the back wall stays put", () => {
  const three = geometry.matchFrame(HD, 35, 3);
  const four = geometry.matchFrame(HD, 35, 4);
  const a = geometry.layout(HD, 35, 3, three);
  const b = geometry.layout(HD, 35, 4, four);
  assertAlmostEquals(a.center[2] + three.depth / 2, b.center[2] + four.depth / 2, 1e-9);
  assert(b.center[2] - four.depth / 2 < b.camera[2]);
  assert(b.cameraInside);
  assert(!geometry.layout(HD, 35, 4, { ...four, depth: 100 }).cameraInside);
});

Deno.test("surfaces sit on the faces of the room, around its center", () => {
  const at = (id) => run(expressions(id).position, { room: ROOM });
  assertEquals(at("back"), [0, 0, 1000]);
  assertEquals(at("front"), [0, 0, -1000]);
  assertEquals(at("left"), [-960, 0, 0]);
  assertEquals(at("right"), [960, 0, 0]);
  assertEquals(at("floor"), [0, 540, 0]);
  assertEquals(at("ceiling"), [0, -540, 0]);
});

// Length covered by the tiled texture along its own axes.
function covered(id, room, own = {}, texture = TEXTURE) {
  const e = expressions(id, texture);
  const scale = run(e.scale, { room, own })[0] / 100;
  return [
    (run(e.tileWidth, { room, own }) / 100) * texture.width * texture.aspect * scale,
    (run(e.tileHeight, { room, own }) / 100) * texture.height * scale,
  ].map(Math.round);
}

Deno.test("tiling covers the surface at any room size, texture scale and turn", () => {
  const room = { Width: 3000, Height: 700, Depth: 5000, "Texture Scale": 40 };
  assertEquals(covered("back", room), [3020, 720]);
  assertEquals(covered("left", room, { "Texture Scale": 250 }), [5020, 720]);
  assertEquals(covered("floor", room), [3020, 5020]);
  assertEquals(covered("floor", room, { "Texture Rotation": 2 }), [5020, 3020]);
  assertEquals(covered("floor", room, { "Texture Rotation": 3 }), [3020, 5020]);
});

Deno.test("textures with wide pixels cover the same area", () => {
  const wide = { width: 1440, height: 1080, aspect: 4 / 3 };
  assertEquals(covered("back", ROOM, {}, wide), [1940, 1100]);
  assertEquals(covered("floor", ROOM, { "Texture Rotation": 2 }, wide), [2020, 1940]);
  const { scale, tileCenter } = expressions("floor", wide);
  assertAlmostEquals(run(scale, { room: ROOM })[0], 100, 1e-9);
  assertAlmostEquals(run(tileCenter, { room: ROOM, own: { "Texture Offset": [40, 0] } })[0], 720 + 30, 1e-9);
});

Deno.test("resizing the room leaves the texture scale alone", () => {
  const { scale } = expressions("left");
  assertEquals(run(scale, { room: ROOM }), run(scale, { room: { Width: 1, Height: 9000, Depth: 50 } }));
});

Deno.test("one texture spans a wall's height and the floor's width as built", () => {
  assertEquals(run(expressions("left").scale, { room: ROOM })[1], 200);
  assertEquals(run(expressions("floor").scale, { room: ROOM })[0], 200);
});

Deno.test("the offset follows the surface, not the turned texture", () => {
  const { tileCenter } = expressions("back");
  for (let turn = 0; turn < 4; turn++) {
    const own = { "Texture Offset": [100, 40], "Texture Rotation": turn + 1 };
    const [x, y] = run(tileCenter, { room: ROOM, own });
    const [dx, dy] = [(x - 480) * 2, (y - 270) * 2];
    const angle = (turn * Math.PI) / 2;
    assertAlmostEquals(dx * Math.cos(angle) - dy * Math.sin(angle), 100, 1e-9);
    assertAlmostEquals(dx * Math.sin(angle) + dy * Math.cos(angle), 40, 1e-9);
  }
});

Deno.test("the front wall hides from a camera outside the room", () => {
  const { opacity } = expressions("front");
  assertEquals(run(opacity, { room: ROOM, eye: [0, 0, -500] }), 100);
  assertEquals(run(opacity, { room: ROOM, eye: [0, 0, -1500] }), 0);
});
