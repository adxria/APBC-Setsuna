// Reads texture layers and builds the room.
(function (S) {
    var scene = S.scene;
    var last = { comp: null, path: "", project: 0 };

    // Ids are unique only within a project, so every project opened gets a number.
    // Closing a project invalidates its compositions; saving it does not.
    function projectNumber(comp) {
        var path = app.project.file ? app.project.file.fsName : "";
        var same = scene.stillOpen(last.comp) || (path !== "" && path === last.path);
        last = { comp: comp, path: path, project: same ? last.project : last.project + 1 };
        return last.project;
    }

    // Identifies a composition across projects. The panel only compares it.
    function compKey(comp) { return projectNumber(comp) + ":" + comp.id; }

    // The active composition, if it is the one the panel's list belongs to.
    function listedComp(args) {
        var comp = scene.activeComp();
        if (compKey(comp) !== args.compKey) {
            throw new S.Problem("The textures are from another composition. Open it, or add layers from this one.");
        }
        return comp;
    }

    // Surfaces built earlier are copies of textures, not textures.
    function isSurface(layer) {
        var fx = scene.effects(layer);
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

    S.commands.readSelection = function () {
        var comp = scene.activeComp(), selected = comp.selectedLayers, layers = [], i, layer;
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
        var comp = listedComp(args), byId = scene.layersById(comp), layers = [], layer, i;
        for (i = 0; i < args.layerIds.length; i++) {
            layer = byId[args.layerIds[i]];
            if (layer) { layers.push(describeLayer(layer)); }
        }
        return { comp: describeComp(comp), layers: layers };
    };

    function addMenu(layer, name, items) {
        var effect = scene.effects(layer).addProperty("ADBE Dropdown Control"), index = effect.propertyIndex;
        effect.property(1).setPropertyParameters(items);
        scene.effects(layer).property(index).name = name; // setPropertyParameters invalidates the reference
    }

    function reset(property, value) {
        if (property.canSetExpression) { property.expression = ""; }
        while (property.numKeys > 0) { property.removeKey(1); }
        property.setValue(value);
    }

    function addController(comp, args, created) {
        var layer = scene.addNull(comp, "Room Controller", args.center, created);
        scene.addControl(layer, "ADBE Slider Control", "Width", args.size.width);
        scene.addControl(layer, "ADBE Slider Control", "Height", args.size.height);
        scene.addControl(layer, "ADBE Slider Control", "Depth", args.size.depth);
        scene.addControl(layer, "ADBE Slider Control", "Texture Scale", 100);
        return layer;
    }

    function dressSurface(comp, layer, surface, controller) {
        var transform = layer.property("ADBE Transform Group"), fx = scene.effects(layer), code = surface.expressions, tile;
        layer.name = scene.uniqueName(comp, surface.name);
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

        scene.addControl(layer, "ADBE Slider Control", "Texture Scale", 100);
        scene.addControl(layer, "ADBE Point Control", "Texture Offset", [0, 0]);
        addMenu(layer, "Texture Rotation", ["0", "90", "180", "270"]);
        scene.addControl(layer, "ADBE Checkbox Control", "Mirror Repeats", 0);
        tile = fx.addProperty("ADBE Tile");
        tile.name = "Texture Tiling";

        scene.setExpression(transform.property("ADBE Position"), code.position);
        scene.setExpression(transform.property("ADBE Scale"), code.scale);
        scene.setExpression(transform.property("ADBE Rotate Z"), code.zRotation);
        if (code.opacity) { scene.setExpression(transform.property("ADBE Opacity"), code.opacity); }
        scene.setExpression(tile.property(1), code.tileCenter);
        scene.setExpression(tile.property(4), code.tileWidth);
        scene.setExpression(tile.property(5), code.tileHeight);
        scene.setExpression(tile.property(6), code.mirror);
    }

    // The layer that textures each surface.
    function findSources(comp, surfaces) {
        var byId = scene.layersById(comp), sources = [], layer, i;
        for (i = 0; i < surfaces.length; i++) {
            layer = byId[surfaces[i].layerId];
            if (!layer) {
                throw new S.Problem("\"" + surfaces[i].layerName + "\" is no longer in this composition. Remove it from the list.");
            }
            sources.push(layer);
        }
        return sources;
    }

    // args: { compKey, size, center, camera, zoom, surfaces: [{ layerId, layerName, name, rotation, expressions }] }
    S.commands.buildBox = function (args) {
        var comp = listedComp(args), sources = findSources(comp, args.surfaces), top = sources[0], i;
        for (i = 1; i < sources.length; i++) { if (sources[i].index < top.index) { top = sources[i]; } }

        return { controller: scene.build(comp, "Build Box", sources, function (created) {
            var controller = addController(comp, args, created), copy, i;
            for (i = 0; i < sources.length; i++) {
                copy = scene.unlocked(sources[i], function (layer) { return layer.duplicate(); });
                created.push(copy);
                dressSurface(comp, copy, args.surfaces[i], controller);
                copy.moveBefore(top);
            }
            scene.addCamera(comp, "Room Camera", args.zoom, scene.addNull(comp, "Camera Null", args.camera, created), created);
            return controller;
        }).name };
    };
}($.global.SETSUNA));
