// Reads texture layers and builds the room.
(function (S) {
    function activeComp() {
        var item = app.project ? app.project.activeItem : null;
        if (!(item instanceof CompItem)) { throw new S.Problem("Open a composition first."); }
        return item;
    }

    function effects(layer) { return layer.property("ADBE Effect Parade"); }

    // Surfaces built earlier are copies of textures, not textures.
    function isSurface(layer) {
        var fx = effects(layer);
        return fx !== null && fx.property("Texture Rotation") !== null && fx.property("Mirror Repeats") !== null;
    }

    function isTexture(layer) {
        return layer instanceof AVLayer && layer.source !== null && layer.hasVideo &&
            !layer.nullLayer && !layer.adjustmentLayer && !layer.guideLayer && !isSurface(layer);
    }

    function texturesIn(layers) {
        var found = [], i, layer;
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            if (isTexture(layer)) {
                found.push({ id: layer.id, name: layer.name, width: layer.width, height: layer.height });
            }
        }
        return found;
    }

    // The selected textures, or every texture in the composition when none is
    // selected. listed holds the ids already in the panel; those that still exist
    // come back as kept, with their current names.
    S.commands.readLayers = function (listed) {
        var comp = activeComp(), all = [], known = {}, kept = [], everything, selected, i;
        for (i = 1; i <= comp.numLayers; i++) { all.push(comp.layer(i)); }
        everything = texturesIn(all);
        if (everything.length === 0) {
            throw new S.Problem("This composition has no image, video or precomp layers. Precompose text and shape layers first.");
        }
        for (i = 0; i < listed.length; i++) { known[listed[i]] = true; }
        for (i = 0; i < everything.length; i++) { if (known[everything[i].id]) { kept.push(everything[i]); } }
        selected = texturesIn(comp.selectedLayers);
        return {
            comp: { id: comp.id, name: comp.name, width: comp.width, height: comp.height },
            fromSelection: selected.length > 0,
            kept: kept,
            layers: selected.length > 0 ? selected : everything
        };
    };

    function addControl(layer, matchName, name, value) {
        var effect = effects(layer).addProperty(matchName);
        effect.name = name;
        effect.property(1).setValue(value);
    }

    function addMenu(layer, name, items) {
        var effect = effects(layer).addProperty("ADBE Dropdown Control"), index = effect.propertyIndex;
        effect.property(1).setPropertyParameters(items);
        effects(layer).property(index).name = name; // setPropertyParameters invalidates the reference
    }

    function uniqueName(comp, name) {
        var candidate = name, n = 2;
        while (comp.layers.byName(candidate) !== null) { candidate = name + " " + n++; }
        return candidate;
    }

    function reset(property, value) {
        if (property.canSetExpression) { property.expression = ""; }
        while (property.numKeys > 0) { property.removeKey(1); }
        property.setValue(value);
    }

    function addNull(comp, name, position) {
        var layer = comp.layers.addNull(comp.duration);
        layer.name = uniqueName(comp, name);
        layer.source.name = layer.name;
        layer.startTime = 0;
        layer.threeDLayer = true;
        layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([0, 0, 0]);
        layer.property("ADBE Transform Group").property("ADBE Position").setValue(position);
        return layer;
    }

    function addController(comp, args) {
        var layer = addNull(comp, "Room Controller", args.center);
        addControl(layer, "ADBE Slider Control", "Width", args.size.width);
        addControl(layer, "ADBE Slider Control", "Height", args.size.height);
        addControl(layer, "ADBE Slider Control", "Depth", args.size.depth);
        addControl(layer, "ADBE Slider Control", "Texture Scale", 100);
        return layer;
    }

    function addCamera(comp, args) {
        var holder = addNull(comp, "Camera Null", args.camera);
        var camera = comp.layers.addCamera(uniqueName(comp, "Room Camera"), [comp.width / 2, comp.height / 2]);
        var options = camera.property("ADBE Camera Options Group");
        camera.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
        camera.parent = holder;
        camera.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0, 0]);
        camera.property("ADBE Transform Group").property("ADBE Orientation").setValue([0, 0, 0]);
        options.property("ADBE Camera Zoom").setValue(args.zoom);
        try {
            options.property("ADBE Camera Focus Distance").setValue(args.zoom);
            options.property("ADBE Camera Depth of Field").setValue(0);
        } catch (e) {} // hidden with the Cinema 4D renderer
        return [holder, camera];
    }

    function dressSurface(comp, layer, surface, controller) {
        var transform = layer.property("ADBE Transform Group"), fx = effects(layer), code = surface.expressions, tile;
        layer.name = uniqueName(comp, surface.name);
        layer.enabled = true;
        layer.shy = false;
        layer.threeDLayer = true;
        layer.parent = null;
        if (transform.property("ADBE Position").dimensionsSeparated) {
            transform.property("ADBE Position").dimensionsSeparated = false;
        }
        layer.parent = controller;

        reset(transform.property("ADBE Anchor Point"), [layer.width / 2, layer.height / 2, 0]);
        reset(transform.property("ADBE Position"), [0, 0, 0]);
        reset(transform.property("ADBE Scale"), [100, 100, 100]);
        reset(transform.property("ADBE Orientation"), [0, 0, 0]);
        reset(transform.property("ADBE Rotate X"), surface.rotation[0]);
        reset(transform.property("ADBE Rotate Y"), surface.rotation[1]);
        reset(transform.property("ADBE Rotate Z"), 0);
        reset(transform.property("ADBE Opacity"), 100);

        addControl(layer, "ADBE Slider Control", "Texture Scale", 100);
        addControl(layer, "ADBE Point Control", "Texture Offset", [0, 0]);
        addMenu(layer, "Texture Rotation", ["0", "90", "180", "270"]);
        addControl(layer, "ADBE Checkbox Control", "Mirror Repeats", 0);
        tile = fx.addProperty("ADBE Tile");
        tile.name = "Texture Tiling";

        setExpression(transform.property("ADBE Position"), code.position);
        setExpression(transform.property("ADBE Scale"), code.scale);
        setExpression(transform.property("ADBE Rotate Z"), code.zRotation);
        if (code.opacity) { setExpression(transform.property("ADBE Opacity"), code.opacity); }
        setExpression(tile.property(1), code.tileCenter);
        setExpression(tile.property(4), code.tileWidth);
        setExpression(tile.property(5), code.tileHeight);
        setExpression(tile.property(6), code.mirror);
    }

    function setExpression(property, code) {
        property.expression = code;
        if (property.expressionError) { throw new Error(property.name + ": " + property.expressionError); }
    }

    // After Effects solos new layers when others are soloed, but not copies.
    // Treats the whole room as new, so it is never partly hidden.
    function matchSolo(comp, created, sources) {
        var ids = {}, soloed = false, i;
        for (i = 0; i < created.length; i++) { ids[created[i].id] = true; }
        for (i = 0; i < sources.length; i++) { ids[sources[i].id] = true; } // about to be hidden
        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).solo && !ids[comp.layer(i).id]) { soloed = true; }
        }
        for (i = 0; i < created.length; i++) { created[i].solo = soloed; }
    }

    function findLayer(comp, id) {
        var i;
        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).id === id) { return comp.layer(i); }
        }
        throw new S.Problem("A texture in the list no longer exists. Choose Add layers to update the list.");
    }

    // args: { compId, size, center, camera, zoom, surfaces: [{ layerId, name, rotation, expressions }] }
    S.commands.buildBox = function (args) {
        var comp = activeComp(), created = [], sources = [], names = [], controller, copy, top, wasLocked, i;
        if (comp.id !== args.compId) {
            throw new S.Problem("The textures are from another composition. Open it, or add layers from this one.");
        }
        for (i = 0; i < args.surfaces.length; i++) { sources.push(findLayer(comp, args.surfaces[i].layerId)); }

        app.beginUndoGroup("Build Box");
        try {
            top = sources[0];
            for (i = 1; i < sources.length; i++) { if (sources[i].index < top.index) { top = sources[i]; } }

            controller = addController(comp, args);
            created.push(controller);
            for (i = 0; i < sources.length; i++) {
                wasLocked = sources[i].locked;
                sources[i].locked = false;
                copy = sources[i].duplicate();
                created.push(copy);
                sources[i].locked = wasLocked;
                dressSurface(comp, copy, args.surfaces[i], controller);
                copy.moveBefore(top);
                names.push(copy.name);
            }
            created = created.concat(addCamera(comp, args));
            matchSolo(comp, created, sources);
            for (i = 1; i <= comp.numLayers; i++) { comp.layer(i).selected = false; }
            controller.selected = true;

            // Last, so that a failure above leaves the originals untouched.
            for (i = 0; i < sources.length; i++) {
                wasLocked = sources[i].locked;
                sources[i].locked = false;
                sources[i].enabled = false;
                sources[i].locked = wasLocked;
            }
        } catch (e) {
            for (i = created.length - 1; i >= 0; i--) { created[i].remove(); }
            throw e;
        } finally {
            app.endUndoGroup();
        }
        return { controller: controller.name, surfaces: names };
    };
}($.global.SETSUNA));
