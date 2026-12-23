// Reads texture layers and builds the room.
(function (S) {
    var last = { comp: null, path: "", project: 0 };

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

    // Ids are unique only within a project, so every project opened gets a number.
    // Closing a project invalidates its compositions; saving it does not.
    function projectNumber(comp) {
        var path = app.project.file ? app.project.file.fsName : "";
        var same = stillOpen(last.comp) || (path !== "" && path === last.path);
        last = { comp: comp, path: path, project: same ? last.project : last.project + 1 };
        return last.project;
    }

    // Identifies a composition across projects. The panel only compares it.
    function compKey(comp) { return projectNumber(comp) + ":" + comp.id; }

    // The active composition, if it is the one the panel's list belongs to.
    function listedComp(args) {
        var comp = activeComp();
        if (compKey(comp) !== args.compKey) {
            throw new S.Problem("The textures are from another composition. Open it, or add layers from this one.");
        }
        return comp;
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

    // aspect is how wide a pixel of the layer is in the composition.
    function describeLayer(layer) {
        return { id: layer.id, name: layer.name, width: layer.width, height: layer.height, aspect: layer.source.pixelAspect };
    }

    function describeComp(comp) {
        return { key: compKey(comp), name: comp.name, width: comp.width, height: comp.height };
    }

    function layersById(comp) {
        var found = {}, layer, i;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            found[layer.id] = layer;
        }
        return found;
    }

    S.commands.readSelection = function () {
        var comp = activeComp(), selected = comp.selectedLayers, layers = [], i, layer;
        if (selected.length === 0) { throw new S.Problem("Select your texture layers first."); }
        for (i = 0; i < selected.length; i++) {
            layer = selected[i];
            if (isTexture(layer)) { layers.push(describeLayer(layer)); }
        }
        if (layers.length === 0) {
            throw new S.Problem("None of the selected layers is an image, video or precomp. Precompose text and shape layers first.");
        }
        return { comp: describeComp(comp), layers: layers };
    };

    // Reads listed layers again. Deleted ones are left out.
    // args: { compKey, layerIds }
    S.commands.readLayers = function (args) {
        var comp = listedComp(args), byId = layersById(comp), layers = [], layer, i;
        for (i = 0; i < args.layerIds.length; i++) {
            layer = byId[args.layerIds[i]];
            if (layer) { layers.push(describeLayer(layer)); }
        }
        return { comp: describeComp(comp), layers: layers };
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

    function addController(comp, args, created) {
        var layer = addNull(comp, "Room Controller", args.center, created);
        addControl(layer, "ADBE Slider Control", "Width", args.size.width);
        addControl(layer, "ADBE Slider Control", "Height", args.size.height);
        addControl(layer, "ADBE Slider Control", "Depth", args.size.depth);
        addControl(layer, "ADBE Slider Control", "Texture Scale", 100);
        return layer;
    }

    function addCamera(comp, args, created) {
        var holder = addNull(comp, "Camera Null", args.camera, created);
        var camera = comp.layers.addCamera(uniqueName(comp, "Room Camera"), [comp.width / 2, comp.height / 2]);
        var options = camera.property("ADBE Camera Options Group");
        created.push(camera);
        camera.startTime = 0;
        camera.inPoint = 0;
        camera.outPoint = comp.duration;
        camera.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
        camera.parent = holder;
        camera.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0, 0]);
        camera.property("ADBE Transform Group").property("ADBE Orientation").setValue([0, 0, 0]);
        options.property("ADBE Camera Zoom").setValue(args.zoom);
        try {
            options.property("ADBE Camera Focus Distance").setValue(args.zoom);
            options.property("ADBE Camera Depth of Field").setValue(0);
        } catch (e) {} // hidden with the Cinema 4D renderer
    }

    function dressSurface(comp, layer, surface, controller) {
        var transform = layer.property("ADBE Transform Group"), fx = effects(layer), code = surface.expressions, tile;
        layer.name = uniqueName(comp, surface.name);
        layer.enabled = true;
        layer.shy = false;
        layer.threeDLayer = true;
        layer.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
        if (layer.hasTrackMatte) { layer.removeTrackMatte(); }
        // Otherwise effects run after the transform, and tiling with them.
        if (layer.canSetCollapseTransformation) { layer.collapseTransformation = false; }
        if (layer.hasAudio) { layer.audioEnabled = false; } // the original keeps playing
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
        for (i = 1; i <= comp.numLayers && !soloed; i++) {
            if (comp.layer(i).solo && !ids[comp.layer(i).id]) { soloed = true; }
        }
        for (i = 0; i < created.length; i++) { created[i].solo = soloed; }
    }

    // The layer that textures each surface.
    function findSources(comp, surfaces) {
        var byId = layersById(comp), sources = [], layer, i;
        for (i = 0; i < surfaces.length; i++) {
            layer = byId[surfaces[i].layerId];
            if (!layer) {
                throw new S.Problem("\"" + surfaces[i].layerName + "\" is no longer in this composition. Remove it from the list.");
            }
            sources.push(layer);
        }
        return sources;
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

    // args: { compKey, size, center, camera, zoom, surfaces: [{ layerId, layerName, name, rotation, expressions }] }
    S.commands.buildBox = function (args) {
        var comp = listedComp(args), sources = findSources(comp, args.surfaces), created = [];
        var controller, copy, selected, top, wasLocked, i;

        app.beginUndoGroup("Build Box");
        try {
            top = sources[0];
            for (i = 1; i < sources.length; i++) { if (sources[i].index < top.index) { top = sources[i]; } }

            controller = addController(comp, args, created);
            for (i = 0; i < sources.length; i++) {
                wasLocked = sources[i].locked;
                sources[i].locked = false;
                copy = sources[i].duplicate();
                created.push(copy);
                sources[i].locked = wasLocked;
                dressSurface(comp, copy, args.surfaces[i], controller);
                copy.moveBefore(top);
            }
            addCamera(comp, args, created);
            matchSolo(comp, created, sources);
            selected = comp.selectedLayers;
            for (i = 0; i < selected.length; i++) { selected[i].selected = false; }
            controller.selected = true;

            // Last, so that a failure above leaves the originals untouched.
            for (i = 0; i < sources.length; i++) {
                wasLocked = sources[i].locked;
                sources[i].locked = false;
                sources[i].enabled = false; // also ends its solo
                sources[i].locked = wasLocked;
            }
        } catch (e) {
            removeAll(created);
            throw e;
        } finally {
            app.endUndoGroup();
        }
        return { controller: controller.name };
    };
}($.global.SETSUNA));
