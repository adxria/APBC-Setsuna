// The status line of a tool, and the rule that it does one thing at a time.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});

  // tool is the element that holds the tool, status the one that shows messages.
  function attach(tool, status) {
    let busy = false;

    function say(message, isError = false) {
      status.textContent = message;
      status.classList.toggle("error", isError);
    }

    // Wraps an action for use as a listener. While it runs, further clicks are
    // ignored; what goes wrong is shown.
    const guard = (action) => async (event) => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      tool.classList.add("busy");
      try {
        await action();
      } catch (error) {
        say(error.message, true);
      } finally {
        busy = false;
        tool.classList.remove("busy");
      }
    };

    return { say, guard };
  }

  Setsuna.ui = { attach };
})();
