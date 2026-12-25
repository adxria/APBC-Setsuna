// What the tools have in common: finding the composition a panel works with, and
// adding layers to it as one step that is undone if it fails.
$.global.SETSUNA.scene = (function (S) {
    function activeComp() {
        var item = app.project ? app.project.activeItem : null;
        if (!(item instanceof CompItem)) { throw new S.Problem("Open a composition first."); }
        if (Math.abs(item.pixelAspect - 1) > 0.001) {
            throw new S.Problem("This composition does not have square pixels. Set Pixel Aspect Ratio to Square Pixels in Composition Settings.");
        }
        return item;
    }

    // Even comparing a composition of a closed project to null is an error.
    function stillOpen(comp) {
        try { return isValid(comp); } catch (e) { return false; }
    }

    function layersById(comp) {
        var found = {}, layer, i;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            found[layer.id] = layer;
        }
        return found;
    }

    function effects(layer) { return layer.property("ADBE Effect Parade"); }

    function addControl(layer, matchName, name, value) {
        var effect = effects(layer).addProperty(matchName);
        effect.name = name;
        effect.property(1).setValue(value);
    }

    function setExpression(property, code) {
        property.expression = code;
        if (property.expressionError) { throw new Error(property.name + ": " + property.expressionError); }
    }

    function uniqueName(comp, name) {
        var candidate = name, n = 2;
        while (comp.layers.byName(candidate) !== null) { candidate = name + " " + n++; }
        return candidate;
    }

    // Everything added goes into created at once, so that a failure can undo it.
    function addNull(comp, name, position, created) {
        var layer = comp.layers.addNull(comp.duration);
        created.push(layer);
        layer.name = uniqueName(comp, name);
        layer.source.name = layer.name;
        layer.startTime = 0;
        layer.threeDLayer = true;
        layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([0, 0, 0]);
        layer.property("ADBE Transform Group").property("ADBE Position").setValue(position);
        return layer;
    }

    // A camera that sits on a null and looks straight ahead.
    function addCamera(comp, name, zoom, holder, created) {
        var camera = comp.layers.addCamera(uniqueName(comp, name), [comp.width / 2, comp.height / 2]);
        var options = camera.property("ADBE Camera Options Group");
        created.push(camera);
        camera.startTime = 0;
        camera.inPoint = 0;
        camera.outPoint = comp.duration;
        camera.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
        camera.parent = holder;
        camera.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0, 0]);
        camera.property("ADBE Transform Group").property("ADBE Orientation").setValue([0, 0, 0]);
        options.property("ADBE Camera Zoom").setValue(zoom);
        try {
            options.property("ADBE Camera Focus Distance").setValue(zoom);
            options.property("ADBE Camera Depth of Field").setValue(0);
        } catch (e) {} // hidden with the Cinema 4D renderer
        return camera;
    }

    // Runs change on a layer that may be locked.
    function unlocked(layer, change) {
        var wasLocked = layer.locked;
        layer.locked = false;
        try {
            return change(layer);
        } finally {
            layer.locked = wasLocked;
        }
    }

    // After Effects solos new layers when others are soloed, but not copies.
    // Treats everything created as new, so it is never partly hidden.
    function matchSolo(comp, created, sources) {
        var ids = {}, soloed = false, i;
        for (i = 0; i < created.length; i++) { ids[created[i].id] = true; }
        for (i = 0; i < sources.length; i++) { ids[sources[i].id] = true; } // about to be hidden
        for (i = 1; i <= comp.numLayers && !soloed; i++) {
            if (comp.layer(i).solo && !ids[comp.layer(i).id]) { soloed = true; }
        }
        for (i = 0; i < created.length; i++) { created[i].solo = soloed; }
    }

    // Removes added layers, and the solids that After Effects made for the nulls.
    function removeAll(created) {
        var i, solid;
        for (i = created.length - 1; i >= 0; i--) {
            try {
                solid = created[i].nullLayer ? created[i].source : null;
                created[i].remove();
                if (solid !== null && solid.usedIn.length === 0) { solid.remove(); }
            } catch (e) {} // keep going, so that the rest is removed
        }
    }

    // Runs add(created) as one undo step. It puts every layer it adds into created
    // and returns the one to leave selected. The sources are switched off last, so
    // that a failure leaves them untouched.
    function build(comp, title, sources, add) {
        var created = [], main, selected, i;
        app.beginUndoGroup(title);
        try {
            main = add(created);
            matchSolo(comp, created, sources);
            selected = comp.selectedLayers;
            for (i = 0; i < selected.length; i++) { selected[i].selected = false; }
            main.selected = true;
            for (i = 0; i < sources.length; i++) {
                unlocked(sources[i], function (layer) { layer.enabled = false; }); // also ends its solo
            }
        } catch (e) {
            removeAll(created);
            throw e;
        } finally {
            app.endUndoGroup();
        }
        return main;
    }

    return {
        activeComp: activeComp, stillOpen: stillOpen, layersById: layersById,
        effects: effects, addControl: addControl, setExpression: setExpression, uniqueName: uniqueName,
        addNull: addNull, addCamera: addCamera, unlocked: unlocked, build: build
    };
}($.global.SETSUNA));
