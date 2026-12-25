// The image arithmetic behind the parallax: choosing where to cut the depth of a
// picture, cutting it there with soft edges, and separating the colors that mix
// along them. Everything works on plain arrays, row by row.
//
// Depth values run from 0, the farthest point, to 1, the nearest.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});

  const BINS = 256;
  // Long side of the picture on which edges are worked out, and the reach of that
  // work in its pixels. The result is applied at full size.
  const EDGE_SIZE = 1024;
  const EDGE_RADIUS = 4;
  const EDGE_SMOOTHNESS = 1e-4;
  // How much a color seen through an almost clear pixel is distrusted.
  const DISTRUST = 0.05;

  const clamp = (value) => Math.min(1, Math.max(0, value));

  // Turns what the depth model answers, where only the order and rough ratios
  // mean something, into depth values. The square root spreads out the distance,
  // where the model leaves a mill and the hills behind it almost equal.
  function normalize(raw) {
    let near = 0;
    for (const value of raw) near = Math.max(near, value);
    return Float32Array.from(raw, (value) => near > 0 ? Math.sqrt(clamp(value / near)) : 0);
  }

  // The count - 1 depths, from far to near, that divide the picture into the most
  // uniform groups (Otsu's method for any number of groups).
  function chooseCuts(depth, count) {
    const weight = new Float64Array(BINS + 1);
    const sum = new Float64Array(BINS + 1);
    for (const value of depth) weight[Math.min(BINS - 1, Math.floor(value * BINS)) + 1]++;
    for (let i = 1; i <= BINS; i++) {
      sum[i] = sum[i - 1] + weight[i] * (i - 0.5);
      weight[i] += weight[i - 1];
    }
    // How well bins from a up to b hold together, higher being better.
    const score = (a, b) => weight[b] > weight[a] ? (sum[b] - sum[a]) ** 2 / (weight[b] - weight[a]) : 0;

    let best = Float64Array.from({ length: BINS + 1 }, (_, end) => score(0, end));
    const starts = [];
    for (let group = 1; group < count; group++) {
      const next = new Float64Array(BINS + 1).fill(-Infinity);
      const start = new Uint16Array(BINS + 1);
      for (let end = group + 1; end <= BINS; end++) {
        for (let cut = group; cut < end; cut++) {
          const total = best[cut] + score(cut, end);
          if (total > next[end]) {
            next[end] = total;
            start[end] = cut;
          }
        }
      }
      best = next;
      starts.push(start);
    }
    const cuts = [];
    for (let end = BINS; starts.length;) cuts.unshift(end = starts.pop()[end]);
    return cuts.map((cut) => cut / BINS);
  }

  // Calls visit(index, i00, i10, i01, i11, fx, fy) for every pixel of a w × h
  // picture with the four pixels around it in a sw × sh one.
  function eachBilinear(sw, sh, w, h, visit) {
    for (let y = 0, index = 0; y < h; y++) {
      const v = Math.min(sh - 1, Math.max(0, (y + 0.5) * sh / h - 0.5));
      const top = Math.floor(v) * sw;
      const bottom = Math.min(sh - 1, Math.floor(v) + 1) * sw;
      for (let x = 0; x < w; x++, index++) {
        const u = Math.min(sw - 1, Math.max(0, (x + 0.5) * sw / w - 0.5));
        const left = Math.floor(u);
        const right = Math.min(sw - 1, left + 1);
        visit(index, top + left, top + right, bottom + left, bottom + right, u - left, v - Math.floor(v));
      }
    }
  }

  const mix = (a, i00, i10, i01, i11, fx, fy) =>
    (a[i00] * (1 - fx) + a[i10] * fx) * (1 - fy) + (a[i01] * (1 - fx) + a[i11] * fx) * fy;

  function resize(values, sw, sh, w, h) {
    if (sw === w && sh === h) return values;
    const out = new Float32Array(w * h);
    eachBilinear(sw, sh, w, h, (i, ...at) => out[i] = mix(values, ...at));
    return out;
  }

  // Mean over a square window, with the window cut off at the borders.
  function blur(values, w, h, radius) {
    const rows = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const pass = (from, to, start, step, length) => {
      let total = 0;
      for (let i = 0; i < Math.min(radius, length); i++) total += from[start + i * step];
      for (let i = 0; i < length; i++) {
        if (i + radius < length) total += from[start + (i + radius) * step];
        if (i > radius) total -= from[start + (i - radius - 1) * step];
        to[start + i * step] = total / (Math.min(length - 1, i + radius) - Math.max(0, i - radius) + 1);
      }
    };
    for (let y = 0; y < h; y++) pass(values, rows, y * w, 1, w);
    for (let x = 0; x < w; x++) pass(rows, out, x, w, h);
    return out;
  }

  // Makes a rough mask follow the edges in the picture (a guided filter with a
  // color guide). small is the picture at the size of the mask, full the picture
  // at the size wanted; both are { width, height, data } with four bytes a pixel.
  function followEdges(mask, small, full) {
    const { width: w, height: h } = small;
    const size = w * h;
    const mean = (values) => blur(values, w, h, EDGE_RADIUS);
    const channel = (c) => Float32Array.from({ length: size }, (_, i) => small.data[i * 4 + c] / 255);
    const times = (a, b) => a.map((value, i) => value * b[i]);
    const guide = [0, 1, 2].map(channel);
    const guideMean = guide.map(mean);
    const maskMean = mean(mask);
    const cross = guide.map((g) => mean(times(g, mask)));
    const [rr, rg, rb, gg, gb, bb] = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]]
      .map(([a, b]) => mean(times(guide[a], guide[b])));

    const slope = [0, 1, 2].map(() => new Float32Array(size));
    const offset = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const r = guideMean[0][i], g = guideMean[1][i], b = guideMean[2][i];
      const p = maskMean[i];
      const cr = cross[0][i] - r * p, cg = cross[1][i] - g * p, cb = cross[2][i] - b * p;
      const a00 = rr[i] - r * r + EDGE_SMOOTHNESS, a01 = rg[i] - r * g, a02 = rb[i] - r * b;
      const a11 = gg[i] - g * g + EDGE_SMOOTHNESS, a12 = gb[i] - g * b, a22 = bb[i] - b * b + EDGE_SMOOTHNESS;
      const i00 = a11 * a22 - a12 * a12, i01 = a02 * a12 - a01 * a22, i02 = a01 * a12 - a02 * a11;
      const i11 = a00 * a22 - a02 * a02, i12 = a01 * a02 - a00 * a12, i22 = a00 * a11 - a01 * a01;
      const determinant = a00 * i00 + a01 * i01 + a02 * i02;
      const sr = slope[0][i] = (i00 * cr + i01 * cg + i02 * cb) / determinant;
      const sg = slope[1][i] = (i01 * cr + i11 * cg + i12 * cb) / determinant;
      const sb = slope[2][i] = (i02 * cr + i12 * cg + i22 * cb) / determinant;
      offset[i] = p - sr * r - sg * g - sb * b;
    }

    const [ar, ag, ab] = slope.map(mean);
    const shift = mean(offset);
    const out = new Float32Array(full.width * full.height);
    eachBilinear(w, h, full.width, full.height, (i, ...at) => {
      const value = mix(ar, ...at) * full.data[i * 4] + mix(ag, ...at) * full.data[i * 4 + 1] +
        mix(ab, ...at) * full.data[i * 4 + 2];
      // Stretched a little, so that surfaces end up fully solid and gaps fully clear.
      out[i] = clamp((value / 255 + mix(shift, ...at)) * 1.2 - 0.1);
    });
    return out;
  }

  // The size at which edges are worked out for a picture.
  function edgeSize(width, height) {
    const scale = Math.min(1, EDGE_SIZE / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  }

  // Everything nearer than cut, as a soft mask at the size of full.
  function maskNearer(depth, cut, small, full) {
    const at = resize(depth.values, depth.width, depth.height, small.width, small.height);
    return followEdges(at.map((value) => value > cut ? 1 : 0), small, full);
  }

  // The area to repaint behind a mask, with a margin for colors that spill over
  // its edge. 1 is to be repainted.
  function hole(mask, width, height, margin) {
    const solid = mask.map((value) => value > 0.02 ? 1 : 0);
    return blur(solid, width, height, margin).map((value) => value > 1e-4 ? 1 : 0);
  }

  // The colors of what a mask cuts out, without what shines through its soft
  // edges. Laid over behind, the result looks like picture again.
  function cutOut(picture, behind, mask) {
    const { width, height, data } = picture;
    const solid = mask.map((value) => value > 0.95 ? 1 : 0);
    const reach = Math.max(2, Math.round(Math.max(width, height) / EDGE_SIZE * EDGE_RADIUS));
    const near = blur(solid, width, height, reach);
    const out = new Uint8ClampedArray(data.length);
    for (let c = 0; c < 3; c++) {
      const spread = blur(solid.map((value, i) => value * data[i * 4 + c]), width, height, reach);
      for (let i = 0; i < mask.length; i++) {
        const a = mask[i], seen = data[i * 4 + c];
        if (a > 0.99) out[i * 4 + c] = seen;
        else if (a > 0) {
          const guess = near[i] > 1e-4 ? spread[i] / near[i] : seen;
          out[i * 4 + c] = (a * (seen - (1 - a) * behind.data[i * 4 + c]) + DISTRUST * guess) / (a * a + DISTRUST);
        }
      }
    }
    for (let i = 0; i < mask.length; i++) out[i * 4 + 3] = mask[i] * data[i * 4 + 3];
    return { width, height, data: out };
  }

  // Depth of a repainted picture is measured anew, on a scale of its own. Brings
  // it to the scale of the first by comparing what was not repainted.
  function alignDepth(raw, reference, repainted) {
    let n = 0, x = 0, y = 0, xx = 0, xy = 0;
    for (let i = 0; i < raw.length; i++) {
      if (repainted[i] > 0) continue;
      n++;
      x += raw[i];
      y += reference[i];
      xx += raw[i] * raw[i];
      xy += raw[i] * reference[i];
    }
    const spread = n * xx - x * x;
    const scale = spread > 1e-6 ? Math.max(0, (n * xy - x * y) / spread) : 0;
    const shift = n ? (y - scale * x) / n : 0;
    return Float32Array.from(raw, (value, i) => repainted[i] > 0 ? value * scale + shift : reference[i]);
  }

  Setsuna.planes = {
    normalize,
    chooseCuts,
    resize,
    blur,
    edgeSize,
    maskNearer,
    hole,
    cutOut,
    alignDepth,
  };
})();
