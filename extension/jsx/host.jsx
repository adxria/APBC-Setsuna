// Entry point for the panel. Commands are functions on SETSUNA.commands; the
// panel calls them by name and gets a JSON answer. ExtendScript is ES3.
$.global.SETSUNA = { commands: {} };

(function (S) {
    var ESCAPES = { "\"": "\\\"", "\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t" };

    function quote(text) {
        return "\"" + text.replace(/["\\\x00-\x1f\x7f-\uffff]/g, function (c) {
            return ESCAPES[c] || "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4);
        }) + "\"";
    }

    function toJson(value) {
        var parts = [], i, key;
        if (value === null || value === undefined) { return "null"; }
        if (typeof value === "string") { return quote(value); }
        if (typeof value !== "object") { return String(value); }
        if (value instanceof Array) {
            for (i = 0; i < value.length; i++) { parts.push(toJson(value[i])); }
            return "[" + parts.join(",") + "]";
        }
        for (key in value) {
            if (value.hasOwnProperty(key)) { parts.push(quote(key) + ":" + toJson(value[key])); }
        }
        return "{" + parts.join(",") + "}";
    }

    // An error the user can act on, as opposed to a fault in the script.
    S.Problem = function (message) { this.message = message; };

    S.run = function (name, args) {
        try {
            return toJson({ ok: true, value: S.commands[name](args) });
        } catch (e) {
            if (e instanceof S.Problem) { return toJson({ ok: false, error: e.message }); }
            return toJson({ ok: false, error: "After Effects reported: " + (e.message || e) + (e.line ? " (line " + e.line + ")" : "") });
        }
    };
}($.global.SETSUNA));
