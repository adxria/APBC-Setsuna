<h1 align="center">APBC Setsuna</h1>

<p align="center">
  A panel of time-saving tools for motion designers in After Effects.
</p>

![A still picture turned into a scene with depth, with the camera moving past](docs/parallax.webp)

*Setsuna* (刹那) is Japanese for an instant, the shortest moment of time.

The panel opens with a button for each tool:

- **[Parallax](#parallax)** splits a still picture into planes at different depths
  and moves a camera past them.
- **[3D Box](#3d-box)** builds a room from flat textures.

The tools are independent of each other.

## Parallax

<img src="docs/parallax.png" width="300" align="right" alt="The Parallax screen with a divided picture and the ready-made moves" />

Turns one still picture into a scene with depth. It finds out what is near and
what is far, cuts the picture into planes, paints in what was hidden behind each
of them, and sets up a camera. Then choose a ready-made move or animate it
yourself.

The first time, choose **Download models**. Parallax uses two AI models (258 MB)
that run on your computer. They come from Hugging Face; after the download it
works offline, and pictures are never sent anywhere.

1. Select a layer with a still picture and choose **Use selected layer**. The
   preview shows the planes: the darker, the farther away.
2. Choose how many planes you want, from 2 to 5. To change where one ends and the
   next begins, drag the handles between **Far** and **Near**. **Automatic** goes
   back to the borders that were found for you.
3. Choose **Build parallax**. This takes about a minute. Keep After Effects in
   front if you can: Windows slows it down to a third while you use another app.

Nothing moves yet, and the picture looks as it did before. A single undo removes
the whole scene, and your original layer stays in the composition, switched off.

<br clear="right" />

### Animating

**Camera and effects** in the panel works on the scene in the open composition,
also one you built earlier. If there are several, select a layer of the one you
mean.

**Presets** are ready-made moves: Slide, Rise, Push in, Pull out, Arc, Dolly zoom,
Focus pull and Handheld. A preset puts ordinary keyframes on the sliders of the
controller, from the first to the last frame of the scene, and replaces those
that are there. **Strength** makes the move smaller or larger. **Still** takes
the movement out again.

**My own** has a slider for each part of the move. Drag it or type a number, and
double-click it to reset it. To animate, choose **◇** to set a keyframe, go to
another time and change the slider again.

| Slider | What it does |
| --- | --- |
| **Move Sideways**, **Move Up**, **Move Closer** | Move the camera |
| **Dolly Zoom** | Stretches the background while the foreground keeps its size |
| **Tilt** | Leans the camera to one side |
| **Keep Aim** | At 100 the camera keeps facing the middle of the scene, at 0 it looks straight ahead |
| **Depth** | Distance between the planes |
| **Blur**, **Focus** | Blur what is out of focus, and choose what is sharp: 0 is the foreground, 100 the background |
| **Shake**, **Shake Speed** | Move the camera as if it were held by hand |

### After building

| Layer | What it does |
| --- | --- |
| **Parallax Controller** | The sliders of the panel, in Effect Controls, with their keyframes. **Extend Edges** mirrors the picture beyond the frame, so that no gap shows at the sides. |
| **Parallax Camera Null** | Moves the camera. Animate it for anything the sliders cannot do; the sliders are added to it. |
| **Foreground**, **Middle Ground**, **Background** | One picture each. **Distance** moves a plane nearer or farther without changing how it looks from the front. |

### Good to know

- The planes are PNG files in a **Setsuna Parallax** folder next to your project,
  or in Documents if the project has not been saved yet. Keep them with the
  project.
- What was hidden is painted in at a lower resolution than the picture. It is
  meant for the edges that a move uncovers, so very large moves show it. They
  also show the mirrored edges.
- **Blur** needs the Classic 3D renderer, or Advanced 3D in After Effects 26.3 or
  later. Its strength is matched to the renderer. If you switch, move any slider
  in the panel to match it again.
- Effects, masks, opacity and blending mode of the layer are not included.
  Precompose the layer to keep effects and masks. The frame at the current time
  is used, which also works for a frame of a video.
- The camera affects every 3D layer in the composition. For several scenes, give
  each its own composition.

## 3D Box

![A room built from three flat textures](docs/room.png)

<img src="docs/box.png" width="300" align="right" alt="The 3D Box screen with three textures assigned" />

Turns flat texture layers into a 3D room with a camera, in one click. The room
stays adjustable afterwards.

1. Select your texture layers in the composition and choose **Add layers**. Add
   more the same way; **×** takes a texture off the list.
2. Check what each texture is for. Names such as `floor`, `wall_left`,
   `wooden plank`, `пол` or `левая стена` are recognized; anything else can be
   set by hand. **All walls** puts one texture on every wall that has none of its
   own.
3. Choose three walls (back, left, right) or four, which adds one behind the
   camera.
4. Set the focal length. The room is sized so that its opening fills the frame;
   change the sizes if you like, or choose **Match frame** to go back. Numbers
   work as in After Effects: drag to change them, with Shift for bigger steps and
   Ctrl for finer ones, or click to type.
5. Choose **Build box**.

A single undo removes the whole room. Your original layers stay in the
composition, switched off.

<br clear="right" />

### After building

| Layer | What it does |
| --- | --- |
| **Room Controller** | Width, Height, Depth and Texture Scale, in Effect Controls. The room grows and shrinks around its center, and the camera stays where it is. Move or rotate the layer to move the whole room. |
| **Camera Null** | Animate this one to move and turn the camera. |
| **Room Camera** | Follows the null. Change the lens in its Camera Settings. |
| **Back Wall**, **Floor** and so on | Each has its own Texture Scale, Texture Offset, Texture Rotation in quarter turns, and Mirror Repeats. |

Everything can be keyframed. Rooms are made of built-in effects and
expressions, so projects open and render on computers without Setsuna.

### Good to know

- Textures repeat to cover a surface and keep their scale when the room is
  resized. If a drawing doesn't tile and the seam shows, turn on **Mirror
  Repeats** or move the seam with **Texture Offset**.
- With four walls, part of the depth lies behind the camera. The front wall
  hides itself when the camera is outside the room.
- Precompose text and shape layers to use them as textures.
- The composition needs square pixels. Textures may have any pixel aspect ratio.
- The room is silent. If a texture has sound, it keeps playing from the original
  layer.
- After Effects cannot draw extremely large layers. A room 30,000 px deep with
  textures 1,672 px wide renders; one 40,000 px deep does not. Very small
  textures and texture scales reach the limit sooner.

## Install

Requires Windows and After Effects 2026. After Effects 2027 is allowed but has
not been tested.

1. Download the zip from the
   [latest release](https://github.com/adxria/APBC-Setsuna/releases/latest)
   and extract it.
2. Run `install.cmd`.
3. Restart After Effects and open **Window > Extensions > APBC Setsuna**.

Setsuna is not signed by Adobe. The installer therefore asks to turn on Adobe's
`PlayerDebugMode` setting, which lets **all** Adobe apps on your Windows account
load unsigned extensions. To remove the panel and its AI models, run
`uninstall.cmd`.

To update, run the new `install.cmd`; it replaces the panel and keeps the models.

## Development

The panel is a CEP extension in plain HTML, CSS and JavaScript, with no build
step.

| Path | Contents |
| --- | --- |
| `extension/js/host.js` | The only file that talks to CEP and the disk |
| `extension/js/box/` | 3D Box: name matching, roles, measurements, expressions and view |
| `extension/js/parallax/` | Parallax: dividing pictures, the engine that runs the models, expressions, camera moves and view |
| `extension/jsx/` | ExtendScript: one file for each tool, and `scene.jsx` for what they share |
| `extension/vendor/` | [ONNX Runtime Web](https://onnxruntime.ai) 1.18.0, unchanged |
| `tests/` | Tests for everything that runs without After Effects |

With [Deno](https://deno.com) installed:

```
deno task check
```

To recognize more layer names, add words to `extension/js/box/words.js`.

## License

[MIT](LICENSE). ONNX Runtime Web is included under its own
[MIT license](extension/vendor/onnxruntime/LICENSE). The models are downloaded
from their publishers, both under Apache 2.0:
[Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small)
and [LaMa](https://huggingface.co/Carve/LaMa-ONNX).

The illustration in the Parallax pictures belongs to its artist and is not covered
by the MIT license.
