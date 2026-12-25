// Reads a picture from the composition and builds its planes.
(function (S) {
    var scene = S.scene;
    var CONTROLLER = "Parallax Controller";
    var picked = null; // the composition and the id of the layer last read
    var shown = null; // the same for the controller whose sliders the panel shows

    // Its composition need not be the active one: dividing a picture takes long
    // enough to go on working elsewhere.
    function find(place) {
        return place !== null && scene.stillOpen(place.comp) ? scene.layersById(place.comp)[place.layerId] : null;
    }

    function findPicture() {
        var layer = find(picked);
        if (!layer) { throw new S.Problem("The picture is no longer in the project. Choose it again."); }
        return { comp: picked.comp, layer: layer };
    }

    function isPicture(layer) {
        if (!(layer instanceof AVLayer) || layer.source === null || !layer.hasVideo || layer.nullLayer || layer.adjustmentLayer) {
            return false;
        }
        return layer.source instanceof CompItem || (layer.source.mainSource.isStill && !(layer.source.mainSource instanceof SolidSource));
    }

    // The time inside a layer's source that shows at the current time.
    function sourceTime(comp, layer) {
        var time = layer.timeRemapEnabled ? layer.property("ADBE Time Remapping").value : (comp.time - layer.startTime) * 100 / layer.stretch;
        return Math.max(0, Math.min(time, layer.source.duration - layer.source.frameDuration));
    }

    // Has After Effects draw the source, whatever kind of file it is. The file is
    // written in the background, so the panel has to wait for it.
    function drawSource(comp, layer) {
        var source = layer.source, colors = app.project.workingSpace;
        var file = new File(Folder.temp.fsName + "/setsuna-" + new Date().getTime() + ".png"), canvas = null;
        app.beginUndoGroup("Read Picture");
        try {
            // The file says nothing about its colors. In a working space they would
            // be converted here, and again when the planes are imported.
            if (colors !== "") { app.project.workingSpace = ""; }
            if (source instanceof CompItem) {
                source.saveFrameToPng(sourceTime(comp, layer), file);
            } else {
                canvas = app.project.items.addComp("Setsuna", source.width, source.height, source.pixelAspect, 1, 1);
                canvas.layers.add(source);
                canvas.saveFrameToPng(0, file);
            }
        } finally {
            if (canvas !== null) { canvas.remove(); }
            if (colors !== "") { app.project.workingSpace = colors; }
            app.endUndoGroup();
        }
        return file;
    }

    S.commands.readPicture = function () {
        var comp = scene.activeComp(), selected = comp.selectedLayers, layer = selected[0], file;
        if (selected.length !== 1) { throw new S.Problem("Select one layer with a picture first."); }
        if (!isPicture(layer)) {
            throw new S.Problem("Parallax works on still pictures. To use anything else, precompose it: the frame at the current time is used.");
        }
        file = drawSource(comp, layer);
        picked = { comp: comp, layerId: layer.id };
        return {
            compName: comp.name, name: layer.name.replace(/\.\w{2,5}$/, ""),
            width: layer.source.width, height: layer.source.height, file: file.fsName
        };
    };

    // Where the picture is in the frame now, and where files for it belong.
    S.commands.locatePicture = function () {
        var found = findPicture(), layer = found.layer, w = layer.source.width, h = layer.source.height;
        var saved = app.project.file, home = saved ? saved.parent.fsName : Folder.myDocuments.fsName;
        return {
            comp: { width: found.comp.width, height: found.comp.height },
            corners: {
                topLeft: layer.sourcePointToComp([0, 0]),
                topRight: layer.sourcePointToComp([w, 0]),
                bottomLeft: layer.sourcePointToComp([0, h])
            },
            folder: home + "/Setsuna Parallax"
        };
    };

    function importPlane(path, folder) {
        var item = app.project.importFile(new ImportOptions(new File(path)));
        item.mainSource.alphaMode = AlphaMode.STRAIGHT;
        item.parentFolder = folder;
        return item;
    }

    function addController(comp, args, created) {
        var layer = scene.addNull(comp, CONTROLLER, args.middle, created), i;
        for (i = 0; i < args.controls.length; i++) {
            scene.addControl(layer, "ADBE Slider Control", args.controls[i].name, args.controls[i].value);
        }
        scene.addControl(layer, "ADBE Checkbox Control", "Extend Edges", args.extend ? 1 : 0);
        return layer;
    }

    function addPlane(comp, item, plane, code, controller, above, created) {
        var layer = comp.layers.add(item), transform = layer.property("ADBE Transform Group"), tile;
        created.push(layer);
        layer.moveBefore(above);
        layer.name = scene.uniqueName(comp, plane.name);
        layer.threeDLayer = true;
        layer.parent = controller;
        transform.property("ADBE Position").setValue([0, 0, 0]);
        transform.property("ADBE Scale").setValue([plane.scale[0], plane.scale[1], 100]);
        transform.property("ADBE Rotate Z").setValue(plane.rotation);
        scene.addControl(layer, "ADBE Slider Control", "Distance", plane.distance);
        tile = scene.effects(layer).addProperty("ADBE Tile");
        tile.name = "Extended Edges";
        tile.property(6).setValue(1); // mirrored, so that no seam shows
        scene.setExpression(tile.property(4), code.extended);
        scene.setExpression(tile.property(5), code.extended);
        scene.setExpression(transform.property("ADBE Position"), code.position);
        scene.setExpression(transform.property("ADBE Scale"), code.scale);
        return layer;
    }

    // Sets the aperture at full blur. With the same one, Advanced 3D blurs 11 times
    // less than Classic 3D, measured in After Effects 26.3. The renderer may be
    // switched at any time, and expressions cannot see it.
    function matchLens(controller) {
        var comp = controller.containingComp, layer, holder, i;
        var full = comp.width * 0.24 * (comp.renderer === "ADBE Advanced 3d" ? 11 : 1);
        function open(camera) { camera.property("ADBE Camera Options Group").property("ADBE Camera Aperture").setValue(full); }
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            holder = layer instanceof CameraLayer ? layer.parent : null;
            if (holder !== null && holder.parent !== null && holder.parent.id === controller.id) {
                try { scene.unlocked(layer, open); } catch (e) {} // hidden with the Cinema 4D renderer
            }
        }
    }

    function addCamera(comp, args, controller, created) {
        var holder = scene.addNull(comp, "Parallax Camera Null", [0, 0, 0], created);
        var transform = holder.property("ADBE Transform Group"), code = args.cameraExpressions, options;
        holder.parent = controller;
        transform.property("ADBE Position").setValue([0, 0, -args.zoom]);
        scene.setExpression(transform.property("ADBE Position"), code.position);
        scene.setExpression(transform.property("ADBE Rotate X"), code.xRotation);
        scene.setExpression(transform.property("ADBE Rotate Y"), code.yRotation);
        scene.setExpression(transform.property("ADBE Rotate Z"), code.zRotation);

        options = scene.addCamera(comp, "Parallax Camera", args.zoom, holder, created).property("ADBE Camera Options Group");
        scene.setExpression(options.property("ADBE Camera Zoom"), args.lensExpressions.zoom);
        try {
            options.property("ADBE Camera Depth of Field").setValue(1);
            scene.setExpression(options.property("ADBE Camera Focus Distance"), args.lensExpressions.focus);
            scene.setExpression(options.property("ADBE Camera Aperture"), args.lensExpressions.aperture);
        } catch (e) {} // hidden with the Cinema 4D renderer, which cannot blur
        matchLens(controller);
    }

    // args: { name, zoom, middle, extend, planes: [{ name, file, distance, scale, rotation }],
    //   planeExpressions, cameraExpressions, lensExpressions, controls: [{ name, value }] },
    //   with the planes from far to near
    S.commands.buildParallax = function (args) {
        var found = findPicture(), comp = found.comp, source = found.layer, folder = null;
        try {
            shown = { comp: comp, layerId: scene.build(comp, "Build Parallax", [source], function (created) {
                var controller, above = source, i;
                folder = app.project.items.addFolder(args.name + " Parallax");
                controller = addController(comp, args, created);
                for (i = 0; i < args.planes.length; i++) {
                    // In place of the picture, under whatever lies over it.
                    above = addPlane(comp, importPlane(args.planes[i].file, folder), args.planes[i], args.planeExpressions, controller, above, created);
                }
                addCamera(comp, args, controller, created);
                controller.moveToBeginning();
                // Everything lasts as long as the picture.
                for (i = 0; i < created.length; i++) {
                    created[i].inPoint = source.inPoint;
                    created[i].outPoint = source.outPoint;
                }
                return controller;
            }).id };
        } catch (e) {
            if (folder !== null) { folder.remove(); }
            throw e;
        }
        return describeScene(findController());
    };

    function findController() {
        var layer = find(shown);
        if (!layer) { throw new S.Problem("The scene is no longer in the project."); }
        return layer;
    }

    function isController(layer) {
        var fx = layer.nullLayer ? scene.effects(layer) : null;
        return fx !== null && fx.property("Move Sideways") !== null && fx.property("Dolly Zoom") !== null;
    }

    function control(layer, name) {
        var effect = scene.effects(layer).property(name);
        if (effect === null) { throw new S.Problem("The slider " + name + " was removed from " + layer.name + ". Undo that, or build the scene again."); }
        return effect.property(1);
    }

    // The number of the keyframe at the current time, or 0.
    function keyHere(property, comp) {
        var n = property.numKeys > 0 ? property.nearestKeyIndex(comp.time) : 0;
        return n > 0 && Math.abs(property.keyTime(n) - comp.time) < comp.frameDuration / 2 ? n : 0;
    }

    function describeScene(layer) {
        var comp = layer.containingComp, fx = scene.effects(layer), sliders = {}, property, i;
        for (i = 1; i <= fx.numProperties; i++) {
            property = fx.property(i).property(1);
            if (fx.property(i).matchName === "ADBE Slider Control") {
                sliders[fx.property(i).name] = { value: property.value, animated: property.numKeys > 0, key: keyHere(property, comp) > 0 };
            }
        }
        return { id: layer.id, name: layer.name, compName: comp.name, sliders: sliders };
    }

    // The controller the user is working with: the one a selected layer belongs to,
    // or else the one shown before, or else the first in the composition.
    function currentController(comp) {
        var before = find(shown), layer, i;
        for (i = 0; i < comp.selectedLayers.length; i++) {
            for (layer = comp.selectedLayers[i]; layer !== null; layer = layer.parent) {
                if (isController(layer)) { return layer; }
            }
        }
        if (before && before.containingComp.id === comp.id) { return before; }
        for (i = 1; i <= comp.numLayers; i++) {
            if (isController(comp.layer(i))) { return comp.layer(i); }
        }
        return null;
    }

    // null if the active composition has no scene.
    S.commands.readScene = function () {
        var comp = app.project ? app.project.activeItem : null;
        var layer = comp instanceof CompItem ? currentController(comp) : null;
        if (layer === null) { return null; }
        shown = { comp: comp, layerId: layer.id };
        return describeScene(layer);
    };

    // Runs change on the controller as one undo step.
    function changeScene(title, change) {
        var layer = findController();
        app.beginUndoGroup(title);
        try {
            scene.unlocked(layer, change);
            matchLens(layer);
        } finally {
            app.endUndoGroup();
        }
        return describeScene(layer);
    }

    function smooth(property, n) {
        var ease = [new KeyframeEase(0, 100 / 3)];
        property.setTemporalEaseAtKey(n, ease, ease);
    }

    function addKey(property, time, value) {
        var n = property.addKey(time);
        property.setValueAtKey(n, value);
        smooth(property, n);
    }

    // A slider that is animated gets a keyframe, as in After Effects.
    // args: { name, value }
    S.commands.setSlider = function (args) {
        return changeScene(args.name, function (layer) {
            var property = control(layer, args.name), time = layer.containingComp.time, n = keyHere(property, layer.containingComp);
            if (property.numKeys === 0) {
                property.setValue(args.value);
            } else if (n > 0) {
                property.setValueAtKey(n, args.value);
            } else {
                addKey(property, time, args.value);
            }
        });
    };

    // Adds a keyframe at the current time, or removes the one that is there.
    // args: { name }
    S.commands.toggleKey = function (args) {
        return changeScene("Keyframe " + args.name, function (layer) {
            var property = control(layer, args.name), comp = layer.containingComp, n = keyHere(property, comp);
            if (n > 0) { property.removeKey(n); } else { addKey(property, comp.time, property.value); }
        });
    };

    // Replaces what is on the sliders. Several values become keyframes, spread
    // over the part of the scene that is inside the composition.
    // args: { title, sliders: [{ name, values }] }
    S.commands.setSliders = function (args) {
        return changeScene(args.title, function (layer) {
            var comp = layer.containingComp, frame = comp.frameDuration;
            var first = Math.round(Math.max(0, layer.inPoint) / frame);
            var length = Math.max(1, Math.round(Math.min(comp.duration, layer.outPoint) / frame) - 1 - first);
            var properties = [], property, values, i, k;
            // All of them first, so that a missing one leaves the scene as it was.
            for (i = 0; i < args.sliders.length; i++) { properties.push(control(layer, args.sliders[i].name)); }
            for (i = 0; i < properties.length; i++) {
                property = properties[i];
                values = args.sliders[i].values;
                while (property.numKeys > 0) { property.removeKey(1); }
                if (values.length === 1) { property.setValue(values[0]); continue; }
                for (k = 0; k < values.length; k++) {
                    addKey(property, (first + Math.round(length * k / (values.length - 1))) * frame, values[k]);
                }
            }
        });
    };
}($.global.SETSUNA));
