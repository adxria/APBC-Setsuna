// Places the planes of a picture in space, and the camera in front of them. At
// rest the planes line up to the picture exactly as it was; they come apart only
// when the camera moves. Units are composition pixels.
//
// Everything is parented to the controller, which stands in the middle of the
// frame. Expressions stick to syntax that both After Effects expression engines
// accept.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});

  // A 35 mm lens. After Effects measures focal length against 36 mm wide film.
  const LENS = 35 / 36;
  // How far the farthest plane lies behind the nearest, in camera distances.
  const SPREAD = 1.5;
  // How much larger planes are made to have something beyond the frame, in percent.
  const EXTENDED = 130;

  // What a slider at 100 does. Lengths across the frame are parts of its width,
  // lengths into it parts of the distance to the camera, and the tilt is in
  // degrees. Moves that shrink the picture reach less far, because they show what
  // lies beyond its edges.
  const SIDEWAYS = 0.12;
  const UP = 0.05;
  const CLOSER = 0.5;
  const AWAY = 0.08;
  const DOLLY_AWAY = 1;
  const DOLLY_CLOSER = 0.2;
  const TILT = 8;
  const SHAKE = 0.02;
  const APERTURE = 0.24;

  const round = (value) => Number(value.toFixed(4));

  // Names from far to near.
  function names(count) {
    const middle = Array.from(
      { length: count - 2 },
      (_, i) => count === 3 ? "Middle Ground" : `Middle Ground ${i + 1}`,
    );
    return ["Background", ...middle, "Foreground"];
  }

  // Where a picture is and how it is turned, from where three of its corners
  // appear in the frame.
  function locate({ width, height }, { topLeft, topRight, bottomLeft }) {
    const across = [topRight[0] - topLeft[0], topRight[1] - topLeft[1]];
    const down = [bottomLeft[0] - topLeft[0], bottomLeft[1] - topLeft[1]];
    const area = across[0] * down[1] - across[1] * down[0];
    return {
      center: [0, 1].map((i) => topLeft[i] + (across[i] + down[i]) / 2),
      scale: [Math.hypot(...across) / width * 100, Math.sign(area) * Math.hypot(...down) / height * 100],
      rotation: Math.atan2(across[1], across[0]) * 180 / Math.PI,
      // Whether a point of the frame is on the picture, give or take a pixel.
      covers([x, y]) {
        const [px, py] = [x - topLeft[0], y - topLeft[1]];
        const u = (px * down[1] - py * down[0]) / area * Math.hypot(...across);
        const v = (across[0] * py - across[1] * px) / area * Math.hypot(...down);
        return u >= -1 && v >= -1 && u <= Math.hypot(...across) + 1 && v <= Math.hypot(...down) + 1;
      },
    };
  }

  // comp and picture: { width, height }. corners: see locate.
  // measured: a depth for each plane, from far to near, 0 being the farthest possible.
  function describe(comp, picture, corners, measured) {
    // An empty plane has no depth of its own and goes where the one behind it is.
    const depths = measured.map((_, i) => Math.max(...measured.slice(0, i + 1)));
    const zoom = comp.width * LENS;
    const middle = [comp.width / 2, comp.height / 2];
    const place = locate(picture, corners);
    const [x, y] = place.center.map((value, i) => round(value - middle[i]));
    const far = depths[0];
    const range = depths[depths.length - 1] - far;

    // Planes grow with their distance, so that they look the same from the camera.
    const DISTANCE = [
      `var z = effect("Distance")(1) / 100 * thisLayer.parent.effect("Depth")(1) / 100 * ${round(zoom * SPREAD)};`,
      `var grow = Math.max(0, 1 + z / ${round(zoom)});`,
    ].join("\n");
    const extended = `thisLayer.parent.effect("Extend Edges")(1) == 1 ? ${EXTENDED} : 100;`;

    // What the sliders of the controller mean for the camera. closer is how far it
    // has come forward and ahead the distance to the middle of the scene.
    const sliders = (controller) =>
      [
        `var stage = ${controller};`,
        "function slider(name) { return stage.effect(name)(1) / 100; }",
        `var zoom = ${round(zoom)};`,
        `var x = slider("Move Sideways") * ${round(comp.width * SIDEWAYS)};`,
        `var y = -slider("Move Up") * ${round(comp.width * UP)};`,
        'var dolly = slider("Dolly Zoom");',
        `dolly = zoom * dolly * (dolly > 0 ? ${DOLLY_AWAY} : ${DOLLY_CLOSER});`,
        'var closer = slider("Move Closer");',
        `closer = zoom * closer * (closer > 0 ? ${CLOSER} : ${AWAY}) - dolly;`,
        `var ahead = Math.max(1, zoom - closer + slider("Depth") * zoom * ${SPREAD / 2});`,
      ].join("\n");
    const CAMERA_SLIDERS = sliders("thisLayer.parent"); // for the null that moves
    const LENS_SLIDERS = sliders("thisLayer.parent.parent"); // for the camera that sits on it

    return {
      zoom,
      middle: [...middle, 0],
      // Beyond the frame there is only something to see if the picture fills it.
      extend: [[0, 0], [comp.width, 0], [0, comp.height], [comp.width, comp.height]].every(place.covers),
      planes: names(depths.length).map((name, i) => ({
        name,
        distance: range > 0 ? round((1 - (depths[i] - far) / range) * 100) : round((1 - i / (depths.length - 1)) * 100),
        scale: place.scale.map(round),
        rotation: round(place.rotation),
      })),
      planeExpressions: {
        position: `${DISTANCE}\nadd(value, [${x} * grow, ${y} * grow, z]);`,
        scale: `${DISTANCE}\nmul(value, grow);`,
        extended,
      },
      // The shake is added to the position only, so that aiming does not undo it.
      // Its speed mixes a slow and a fast one, because a wiggle whose frequency is
      // animated jumps about.
      cameraExpressions: {
        position: [
          CAMERA_SLIDERS,
          `var shaken = slider("Shake") * ${round(comp.width * SHAKE)};`,
          'var fast = slider("Shake Speed");',
          "var shake = add(sub(wiggle(0.4, shaken * (1 - fast)), value), sub(wiggle(5, shaken * fast), value));",
          "add(value, [x + shake[0], y + shake[1], closer + shake[2]]);",
        ].join("\n"),
        xRotation: `${CAMERA_SLIDERS}\nvalue + slider("Keep Aim") * radiansToDegrees(Math.atan2(y, ahead));`,
        yRotation: `${CAMERA_SLIDERS}\nvalue - slider("Keep Aim") * radiansToDegrees(Math.atan2(x, ahead));`,
        zRotation: `${CAMERA_SLIDERS}\nvalue + slider("Tilt") * ${TILT};`,
      },
      // A dolly zoom changes the lens by as much as the camera moves, so that the
      // foreground keeps its size.
      lensExpressions: {
        zoom: `${LENS_SLIDERS}\nvalue * (zoom + dolly) / zoom;`,
        focus: `${LENS_SLIDERS}\nMath.max(1, zoom - closer + slider("Focus") * slider("Depth") * zoom * ${SPREAD});`,
        aperture: `${LENS_SLIDERS}\nMath.max(0, slider("Blur")) * ${round(comp.width * APERTURE)};`,
      },
    };
  }

  Setsuna.stage = { names, describe };
})();
