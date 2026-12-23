// The surfaces of the room and the expressions that keep them in place.
//
// Every surface is parented to the controller, whose origin is the center of
// the room, and reads its size from there. Expressions stick to syntax that
// both After Effects expression engines accept.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});

  // across and down are the room dimensions along the texture's x and y axes.
  // The rotations turn the front of each layer to the inside of the room, so
  // that textures are never mirrored.
  const SURFACES = {
    back: { name: "Back Wall", across: "Width", down: "Height", position: "[0, 0, d / 2]", rotation: [0, 0] },
    left: { name: "Left Wall", across: "Depth", down: "Height", position: "[-w / 2, 0, 0]", rotation: [0, -90] },
    right: { name: "Right Wall", across: "Depth", down: "Height", position: "[w / 2, 0, 0]", rotation: [0, 90] },
    front: { name: "Front Wall", across: "Width", down: "Height", position: "[0, 0, -d / 2]", rotation: [0, 180] },
    floor: { name: "Floor", across: "Width", down: "Depth", position: "[0, h / 2, 0]", rotation: [-90, 0] },
    ceiling: { name: "Ceiling", across: "Width", down: "Depth", position: "[0, -h / 2, 0]", rotation: [90, 0] },
  };

  // Pixels added to each side of a surface, half at either end. Surfaces then run
  // through each other, and the background cannot show in the corners.
  const OVERLAP = 20;

  const ROOM = [
    "var room = thisLayer.parent;",
    'var w = room.effect("Width")(1);',
    'var h = room.effect("Height")(1);',
    'var d = room.effect("Depth")(1);',
  ].join("\n");

  const TURNS = 'var turns = Math.round(effect("Texture Rotation")(1)) - 1;';

  const textureScale = (base) =>
    `var s = Math.max(0.001, ${base} * thisLayer.parent.effect("Texture Scale")(1) / 100 * effect("Texture Scale")(1) / 100);`;

  // The scale at which one texture spans the height of a wall, or the width of
  // the floor and ceiling.
  function baseScale(id, texture, size) {
    const flat = id === "floor" || id === "ceiling";
    return flat ? size.width / texture.width : size.height / texture.height;
  }

  function tileOutput(surface, scale, texture, axis) {
    const [even, odd] = axis === "x" ? [surface.across, surface.down] : [surface.down, surface.across];
    const pixels = axis === "x" ? texture.width : texture.height;
    return [
      scale,
      TURNS,
      `var length = thisLayer.parent.effect(turns % 2 == 0 ? "${even}" : "${odd}")(1);`,
      `100 * (Math.max(0, length) + ${OVERLAP}) / (${pixels} * s);`,
    ].join("\n");
  }

  // texture: { width, height }, the pixel size of the layer.
  // size: { width, height, depth }, the room as first built.
  function describe(id, texture, size) {
    const surface = SURFACES[id];
    const scale = textureScale(baseScale(id, texture, size));
    const expressions = {
      position: `${ROOM}\n${surface.position};`,
      scale: `${scale}\n[s * 100, s * 100, s * 100];`,
      zRotation: `${TURNS}\nturns * 90;`,
      // The offset is in room pixels along the surface, whichever way the
      // texture is turned.
      tileCenter: [
        scale,
        TURNS,
        'var o = effect("Texture Offset")(1);',
        "var x = o[0] / s, y = o[1] / s;",
        "for (var i = 0; i < turns; i++) { var t = x; x = y; y = -t; }",
        `[${texture.width / 2} + x, ${texture.height / 2} + y];`,
      ].join("\n"),
      tileWidth: tileOutput(surface, scale, texture, "x"),
      tileHeight: tileOutput(surface, scale, texture, "y"),
      mirror: 'effect("Mirror Repeats")(1);',
    };
    if (id === "front") {
      // Steps aside when the camera looks at the room from outside.
      expressions.opacity = [
        "var room = thisLayer.parent;",
        "var eye = room.fromWorld(thisComp.activeCamera.toWorld([0, 0, 0]));",
        'eye[2] > -room.effect("Depth")(1) / 2 ? value : 0;',
      ].join("\n");
    }
    return { name: surface.name, rotation: surface.rotation, expressions };
  }

  Setsuna.surfaces = { SURFACES, describe };
})();
