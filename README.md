<h1 align="center">APBC Setsuna</h1>

<p align="center">
  A panel of time-saving tools for motion designers in After Effects.
</p>

![A room built from three flat textures](docs/room.png)

*Setsuna* (刹那) is Japanese for an instant, the shortest moment of time.

## Box Builder

<img src="docs/panel.png" width="300" align="right" alt="The Setsuna panel with three textures assigned" />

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
load unsigned extensions. To remove the panel, run `uninstall.cmd`.

## Development

The panel is a CEP extension in plain HTML, CSS and JavaScript, with no build
step.

| Path | Contents |
| --- | --- |
| `extension/js/host.js` | The only file that talks to CEP |
| `extension/js/box/` | Box Builder: name matching, roles, measurements, expressions and view |
| `extension/jsx/` | ExtendScript that reads layers and builds the room |
| `tests/` | Tests for everything that runs without After Effects |

With [Deno](https://deno.com) installed:

```
deno task check
```

To recognize more layer names, add words to `extension/js/box/words.js`.

## License

[MIT](LICENSE)
