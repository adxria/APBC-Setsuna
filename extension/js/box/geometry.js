// Measurements of the room. Units are composition pixels; x points right,
// y down and z away from the camera, as in After Effects.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});

  // After Effects measures focal length against a 36 mm wide film.
  const FILM_WIDTH = 36;
  // Room left behind the camera when there is a front wall, in camera distances.
  const BEHIND = 1.25;

  const zoom = (comp, focalLength) => (comp.width * focalLength) / FILM_WIDTH;

  // z of the near end of the room. Without a front wall it is the plane that
  // the frame fits exactly; with one it is behind the camera.
  const nearEnd = (comp, focalLength, wallCount) => wallCount === 4 ? -Math.round(zoom(comp, focalLength) * BEHIND) : 0;

  // The size at which the opening fills the frame.
  function matchFrame(comp, focalLength, wallCount) {
    return {
      width: comp.width,
      height: comp.height,
      depth: comp.width - nearEnd(comp, focalLength, wallCount),
    };
  }

  function layout(comp, focalLength, wallCount, size) {
    const near = nearEnd(comp, focalLength, wallCount);
    const x = comp.width / 2;
    const y = comp.height / 2;
    const distance = zoom(comp, focalLength);
    return {
      zoom: distance,
      camera: [x, y, -distance],
      center: [x, y, near + size.depth / 2],
      cameraInside: near + size.depth > -distance,
    };
  }

  Setsuna.geometry = { zoom, matchFrame, layout };
})();
