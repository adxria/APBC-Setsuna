import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import "../extension/js/parallax/planes.js";

const { planes } = globalThis.Setsuna;

const fill = (length, value) => Float32Array.from({ length }, (_, i) => typeof value === "function" ? value(i) : value);

// A picture that is one gray on the left and another on the right.
function halves(width, height, left, right) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const gray = i % width < width / 2 ? left : right;
    data.set([gray, gray, gray, 255], i * 4);
  }
  return { width, height, data };
}

Deno.test("depth runs from 0 to 1 and keeps its order", () => {
  const depth = planes.normalize([0, 1, 4]);
  assertEquals([...depth], [0, 0.5, 1]);
});

Deno.test("a flat depth map is all far", () => {
  assertEquals([...planes.normalize([0, 0, 0])], [0, 0, 0]);
});

Deno.test("cuts fall between groups of depths", () => {
  const depth = [...fill(50, 0.1), ...fill(30, 0.5), ...fill(20, 0.9)];
  const [first, second] = planes.chooseCuts(depth, 3);
  assert(first > 0.1 && first < 0.5, `${first}`);
  assert(second > 0.5 && second < 0.9, `${second}`);
});

Deno.test("there is one cut less than planes, in order and inside the range, whatever the depth", () => {
  for (const depth of [fill(10, 0), fill(10, 1), fill(1000, (i) => i / 999)]) {
    for (const count of [2, 3, 4, 5]) {
      const cuts = planes.chooseCuts(depth, count);
      assertEquals(cuts.length, count - 1);
      cuts.forEach((cut, i) => assert(cut > (cuts[i - 1] ?? 0) && cut < 1, `${cuts}`));
    }
  }
});

Deno.test("resizing keeps an even area even", () => {
  assertEquals([...planes.resize(fill(6, 0.25), 3, 2, 5, 4)], [...fill(20, 0.25)]);
});

Deno.test("blurring averages the window and ignores what is outside", () => {
  assertEquals([...planes.blur([3, 0, 0, 3], 4, 1, 1)], [1.5, 1, 1, 1.5]);
});

Deno.test("a mask moves to the edge in the picture", () => {
  const picture = halves(64, 32, 20, 220);
  // The depth map puts the edge one pixel too far to the left.
  const depth = { width: 64, height: 32, values: fill(64 * 32, (i) => i % 64 < 31 ? 0 : 1) };
  const mask = planes.maskNearer(depth, 0.5, picture, picture);
  const row = [...mask.slice(16 * 64, 17 * 64)];
  assertEquals(row[10], 0);
  assertEquals(row[50], 1);
  assert(row[31] < 0.5, `left of the edge: ${row[31]}`);
  assert(row[32] > 0.5, `right of the edge: ${row[32]}`);
});

Deno.test("the hole reaches past the mask", () => {
  const mask = [0, 0, 0, 1, 0, 0, 0];
  assertEquals([...planes.hole(Float32Array.from(mask), 7, 1, 1)], [0, 0, 1, 1, 1, 0, 0]);
});

Deno.test("a cut-out laid over what is behind it gives the picture back", () => {
  const picture = halves(64, 8, 200, 60);
  const behind = halves(64, 8, 60, 60);
  const mask = fill(64 * 8, (i) => i % 64 < 31 ? 1 : i % 64 === 31 ? 0.5 : 0);
  // The pixel in between is a mix of both sides.
  for (let i = 31; i < 64 * 8; i += 64) picture.data.set([130, 130, 130], i * 4);
  const { data } = planes.cutOut(picture, behind, mask);
  for (let i = 0; i < mask.length; i++) {
    const alpha = data[i * 4 + 3] / 255;
    assertAlmostEquals(alpha * data[i * 4] + (1 - alpha) * behind.data[i * 4], picture.data[i * 4], 3);
  }
  assertAlmostEquals(data[31 * 4], 200, 3);
});

Deno.test("a second depth map is brought to the scale of the first", () => {
  const reference = Float32Array.from([0.2, 0.4, 0.6, 0.9]);
  const raw = [0.1, 0.2, 0.3, 0.15]; // half of it; the last was repainted
  const aligned = planes.alignDepth(raw, reference, [0, 0, 0, 1]);
  assertAlmostEquals(aligned[3], 0.3, 1e-5);
  assertEquals(aligned.slice(0, 3), reference.slice(0, 3));
});

Deno.test("depth is kept when nothing is left to compare", () => {
  assertEquals([...planes.alignDepth([5, 5], [0.5, 0.5], [1, 1])], [0, 0]);
});
