// Guesses which surface a layer is for from its name.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const SIDES = ["back", "left", "right", "front"];

  // "BackWall_02.png" -> ["back", "wall", "png"]
  function split(name) {
    const parts = name.normalize("NFC").match(/\p{Lu}?\p{Ll}+|\p{Lu}+(?!\p{Ll})/gu) ?? [];
    return parts.map((part) => part.toLowerCase().replaceAll("ё", "е"));
  }

  function guess(name) {
    const { words } = Setsuna;
    const parts = split(name);
    const has = (role) => parts.some((part) => words[role].includes(part));

    if (has("floor") !== has("ceiling")) return has("floor") ? "floor" : "ceiling";
    if (has("floor")) return "ignore";

    const sides = SIDES.filter(has);
    const isWall = has("walls") || has("wallMaterial");
    if (sides.length === 1) {
      // Without "wall" in the name, "left" could just as well be a left hand.
      const known = [...words[sides[0]], ...words.filler];
      if (isWall || parts.every((part) => known.includes(part))) return sides[0];
    }
    if (has("walls") || sides.length) return isWall ? "walls" : "ignore";
    if (has("floorMaterial") !== has("wallMaterial")) return has("floorMaterial") ? "floor" : "walls";
    return "ignore";
  }

  Setsuna.names = { split, guess };
})();
