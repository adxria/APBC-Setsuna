import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import "../extension/js/parallax/controls.js";
import "../extension/js/parallax/stage.js";

const { stage, controls } = globalThis.Setsuna;

const comp = { width: 1920, height: 1080 };
const picture = { width: 3840, height: 2160 };
const filling = { topLeft: [0, 0], topRight: [1920, 0], bottomLeft: [0, 1080] };

const add = (a, b) => a.map((value, i) => value + b[i]);
const mul = (a, factor) => a.map((value) => value * factor);

const RESTING = Object.fromEntries(controls.CONTROLS.map(({ name, value }) => [name, value]));

// Runs an expression the way After Effects would. wiggle moves by the full amount.
function evaluate(code, { value, own = {}, sliders = {} }) {
  const effect = (values) => (name) => () => values[name];
  const controller = { effect: effect({ ...RESTING, ...sliders }) };
  const functions = {
    value,
    effect: effect(own),
    thisLayer: { parent: { ...controller, parent: controller } },
    add,
    sub: (a, b) => add(a, mul(b, -1)),
    mul,
    wiggle: (_, amount) => value.map((v) => v + amount),
    radiansToDegrees: (radians) => radians * 180 / Math.PI,
  };
  const body = code.trim().split("\n");
  body.push(`return ${body.pop()}`);
  return new Function(...Object.keys(functions), body.join("\n"))(...Object.values(functions));
}

Deno.test("planes are named from far to near", () => {
  assertEquals(stage.names(2), ["Background", "Foreground"]);
  assertEquals(stage.names(3), ["Background", "Middle Ground", "Foreground"]);
  assertEquals(stage.names(4), ["Background", "Middle Ground 1", "Middle Ground 2", "Foreground"]);
});

Deno.test("the nearest plane is at distance 0 and the farthest at 100", () => {
  const { planes } = stage.describe(comp, picture, filling, [0.1, 0.5, 0.9]);
  assertEquals(planes.map(({ distance }) => distance), [100, 50, 0]);
});

Deno.test("planes of equal depth are spread evenly", () => {
  const { planes } = stage.describe(comp, picture, filling, [0.5, 0.5, 0.5]);
  assertEquals(planes.map(({ distance }) => distance), [100, 50, 0]);
});

Deno.test("an empty plane never lands behind the background", () => {
  const { planes } = stage.describe(comp, picture, filling, [0.1, 0, 0.8]);
  assertEquals(planes.map(({ distance }) => distance), [100, 100, 0]);
});

Deno.test("every plane covers the picture exactly when seen from the resting camera", () => {
  const off = { topLeft: [100, 50], topRight: [1060, 50], bottomLeft: [100, 590] };
  const scene = stage.describe(comp, picture, off, [0, 0.3, 1]);
  for (const { distance, scale } of scene.planes) {
    const own = { Distance: distance };
    const [x, y, z] = evaluate(scene.planeExpressions.position, { value: [0, 0, 0], own });
    const grown = evaluate(scene.planeExpressions.scale, { value: [...scale, 100], own });
    const seen = scene.zoom / (scene.zoom + z);
    assertAlmostEquals(x * seen + 960, 580, 0.01);
    assertAlmostEquals(y * seen + 540, 320, 0.01);
    assertAlmostEquals(grown[0] * seen, 25, 0.01);
  }
});

Deno.test("turned and flipped pictures keep their place", () => {
  const turned = stage.describe(comp, { width: 200, height: 100 }, {
    topLeft: [100, 0],
    topRight: [100, 200],
    bottomLeft: [0, 0],
  }, [0, 1]).planes[0];
  assertEquals([turned.rotation, ...turned.scale], [90, 100, 100]);

  const flipped = stage.describe(comp, { width: 200, height: 100 }, {
    topLeft: [200, 0],
    topRight: [0, 0],
    bottomLeft: [200, 100],
  }, [0, 1]).planes[0];
  // A half turn and upside down is the same as left and right swapped.
  assertEquals([flipped.rotation, ...flipped.scale], [180, 100, -100]);
});

Deno.test("edges are extended only where the picture fills the frame", () => {
  const small = { topLeft: [100, 100], topRight: [900, 100], bottomLeft: [100, 600] };
  assert(stage.describe(comp, picture, filling, [0, 1]).extend);
  assert(!stage.describe(comp, picture, small, [0, 1]).extend);
});

const scene = stage.describe(comp, picture, filling, [0, 1]);
const { zoom, cameraExpressions: camera, lensExpressions: lens } = scene;
const position = (sliders) => evaluate(camera.position, { value: [0, 0, -zoom], sliders });

Deno.test("nothing moves until a slider is changed", () => {
  position({}).forEach((value, i) => assertAlmostEquals(value, [0, 0, -zoom][i], 1e-6));
  for (const turn of [camera.xRotation, camera.yRotation, camera.zRotation]) {
    assertAlmostEquals(evaluate(turn, { value: 7 }), 7, 1e-6);
  }
  assertAlmostEquals(evaluate(lens.zoom, { value: zoom }), zoom, 1e-6);
  assertAlmostEquals(evaluate(lens.aperture, { value: 25 }), 0, 1e-6);
});

Deno.test("blur opens the lens as a part of its aperture, and never less than closed", () => {
  const aperture = (blur) => evaluate(lens.aperture, { value: 460, sliders: { Blur: blur } });
  assertEquals([-10, 0, 50, 100].map(aperture), [0, 0, 230, 460]);
});

Deno.test("the camera goes where the sliders say", () => {
  assert(position({ "Move Sideways": 50 })[0] > 0, "right");
  assert(position({ "Move Up": 50 })[1] < 0, "up");
  assert(position({ "Move Closer": 50 })[2] > -zoom, "closer");
  assert(position({ "Shake": 50 })[0] > 0, "shaken");
});

Deno.test("the camera turns back to the middle, unless it should not", () => {
  const turn = (sliders) => evaluate(camera.yRotation, { value: 0, sliders });
  assert(turn({ "Move Sideways": 50 }) < 0);
  assertAlmostEquals(turn({ "Move Sideways": 50, "Keep Aim": 0 }), 0, 1e-9);
});

Deno.test("a dolly zoom keeps the size of the foreground and changes the background", () => {
  for (const amount of [-100, 40, 100]) {
    const sliders = { "Dolly Zoom": amount };
    const distance = -position(sliders)[2];
    const seen = evaluate(lens.zoom, { value: zoom, sliders });
    assertAlmostEquals(seen / distance, 1, 1e-3);
    const background = seen / (distance + 1.5 * zoom) * 2.5;
    assert(amount > 0 ? background > 1.1 : background < 0.95, `${amount}: ${background}`);
  }
});

Deno.test("focus reaches from the foreground to the background, wherever the camera is", () => {
  for (const closer of [0, 60]) {
    const at = (focus) => {
      const sliders = { "Move Closer": closer, Focus: focus };
      return evaluate(lens.focus, { value: 0, sliders }) + position(sliders)[2];
    };
    assertAlmostEquals(at(0), 0, 0.1);
    assertAlmostEquals(at(100), 1.5 * zoom, 0.1);
  }
});
