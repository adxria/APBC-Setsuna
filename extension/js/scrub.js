// Number fields that work like the ones in After Effects: drag sideways to
// change the value, click to type. Shift makes a drag ten times faster, Ctrl ten
// times finer. Enter confirms what was typed and Escape takes it back.
//
// data-scrub on the input is the change per pixel.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const THRESHOLD = 3; // pixels of movement that turn a click into a drag

  const speed = ({ shiftKey, ctrlKey }) => (shiftKey ? 10 : ctrlKey ? 0.1 : 1);

  // Keeps the value inside its limits and drops floating point noise.
  function tidy(value, { min, max }) {
    return Number(Math.min(max, Math.max(min, value)).toFixed(2));
  }

  function attach(input) {
    const perPixel = Number(input.dataset.scrub);
    const limits = {
      min: input.min === "" ? -Infinity : Number(input.min),
      max: input.max === "" ? Infinity : Number(input.max),
    };
    let drag = null;
    let typedOver = "";

    const editing = () => document.activeElement === input;
    const set = (value) => {
      if (input.value === String(value)) return;
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };

    // Without this the press would already put the field in typing mode.
    input.addEventListener("mousedown", (event) => {
      if (!editing()) event.preventDefault();
    });

    input.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || editing()) return;
      document.activeElement?.blur();
      input.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, travelled: 0, moving: false, value: input.valueAsNumber || 0 };
    });

    input.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const distance = event.clientX - drag.x;
      drag.x = event.clientX;
      if (!drag.moving) {
        drag.travelled += distance;
        if (Math.abs(drag.travelled) < THRESHOLD) return;
        drag.moving = true;
        document.documentElement.classList.add("scrubbing");
        return;
      }
      // Kept unrounded, so that slow drags add up.
      drag.value = Math.min(limits.max, Math.max(limits.min, drag.value + distance * perPixel * speed(event)));
      set(tidy(drag.value, limits));
    });

    const end = (event) => {
      if (!drag) return;
      const clicked = !drag.moving && event.type === "pointerup";
      drag = null;
      document.documentElement.classList.remove("scrubbing");
      if (clicked) {
        input.focus();
        input.select();
      }
    };
    input.addEventListener("pointerup", end);
    input.addEventListener("pointercancel", end);

    input.addEventListener("focus", () => typedOver = input.value);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") set(typedOver);
      else if (event.key !== "Enter") return;
      event.preventDefault();
      input.blur();
    });
  }

  Setsuna.scrub = { attach };
})();
