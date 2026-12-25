# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[semantic versioning](https://semver.org/).

## [0.2.1] - 2026-12-25

### Fixed

- Parallax: Blur was hardly visible with the Advanced 3D renderer. New scenes
  blur as much as with Classic 3D. If you switch the renderer, the blur is matched
  again when you move a slider in the panel.

## [0.2.0] - 2026-12-25

### Added

- Parallax: splits a still picture into 2 to 5 planes by depth, paints in what
  was hidden behind them, and builds 3D layers with a camera.
- Camera moves for Parallax: ready-made ones that become ordinary keyframes, and
  sliders for position, dolly zoom, tilt, blur, focus and shake to animate by hand.
- Start screen with a button for each tool.

### Changed

- Box Builder is now called 3D Box and has a screen of its own.
- The uninstaller also removes the AI models that Parallax downloads.

## [0.1.0] - 2026-12-24

### Added

- Box Builder: builds a 3D room from flat texture layers, with a floor, a
  ceiling and three or four walls.
- Texture list filled from the selected layers, with a button to remove each.
- Texture roles guessed from layer names in English and Russian, and changeable
  in the panel.
- Number fields that can be dragged, as in After Effects.
- Room Controller with live, keyframable width, height, depth and texture scale.
- Scale, offset, rotation and mirroring for the texture on each surface.
- Camera at a chosen focal length, parented to a null for animation.
- Installer and uninstaller for Windows.

[0.2.1]: https://github.com/adxria/APBC-Setsuna/releases/tag/v0.2.1
[0.2.0]: https://github.com/adxria/APBC-Setsuna/releases/tag/v0.2.0
[0.1.0]: https://github.com/adxria/APBC-Setsuna/releases/tag/v0.1.0
