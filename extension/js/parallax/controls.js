// What can be set on a parallax scene, and the ready-made moves. Both work on the
// same sliders of the controller: a move is nothing but keyframes on them.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});

  // name is the effect in After Effects. The sliders of the camera are 0 at rest.
  // Moves leave the ones marked keep as they are.
  const CONTROLS = [
    { name: "Move Sideways", min: -100, max: 100, value: 0, hint: "Slides the camera left or right" },
    { name: "Move Up", min: -100, max: 100, value: 0, hint: "Lifts or lowers the camera" },
    { name: "Move Closer", min: -100, max: 100, value: 0, hint: "Flies into the picture, or backs away" },
    {
      name: "Dolly Zoom",
      min: -100,
      max: 100,
      value: 0,
      hint: "Stretches the background while the foreground keeps its size",
    },
    { name: "Tilt", min: -100, max: 100, value: 0, hint: "Leans the camera to one side" },
    {
      name: "Keep Aim",
      min: 0,
      max: 100,
      value: 100,
      keep: true,
      hint: "100 circles around the middle of the scene, 0 looks straight ahead",
    },
    { name: "Depth", min: 0, max: 200, value: 100, keep: true, hint: "Distance between the planes" },
    { name: "Blur", min: 0, max: 100, value: 0, hint: "Blurs what is out of focus" },
    { name: "Focus", min: 0, max: 100, value: 0, hint: "What is sharp: 0 is the foreground, 100 the background" },
    { name: "Shake", min: 0, max: 100, value: 0, hint: "Moves the camera as if it were held by hand" },
    { name: "Shake Speed", min: 0, max: 100, value: 25, keep: true, hint: "From a slow float to a nervous jitter" },
  ];

  // Values from the first to the last frame, evenly spaced. A single one is held.
  // The move comes to rest at every value, so one in between is where it turns back.
  const PRESETS = {
    still: { label: "Still", moves: {} },
    slide: { label: "Slide", moves: { "Move Sideways": [-60, 60] } },
    rise: { label: "Rise", moves: { "Move Up": [-60, 60] } },
    pushIn: { label: "Push in", moves: { "Move Closer": [0, 50] } },
    pullOut: { label: "Pull out", moves: { "Move Closer": [50, 0] } },
    arc: { label: "Arc", moves: { "Move Sideways": [-70, 70], "Move Closer": [0, 30, 0] } },
    dollyZoom: { label: "Dolly zoom", moves: { "Dolly Zoom": [0, 70] } },
    focusPull: { label: "Focus pull", moves: { "Blur": [50], "Focus": [0, 100], "Move Closer": [0, 10] } },
    handheld: { label: "Handheld", moves: { "Shake": [40], "Move Closer": [0, 15] } },
  };

  // The values of every slider a move sets. strength is 1 as designed. Focus says
  // where, not how much, so strength leaves it alone.
  function keyframes(id, strength = 1, reverse = false) {
    const { moves } = PRESETS[id];
    return CONTROLS.filter(({ keep }) => !keep).map(({ name, min, max, value }) => {
      const factor = name === "Focus" ? 1 : strength;
      const values = (moves[name] ?? [value]).map((v) => Math.min(max, Math.max(min, v * factor)));
      return { name, values: reverse ? values.reverse() : values };
    });
  }

  Setsuna.controls = { CONTROLS, PRESETS, keyframes };
})();
