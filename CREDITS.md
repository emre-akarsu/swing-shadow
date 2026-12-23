# Credits

Swing Atlas uses a few third-party works, listed below. Everything else (code, motion data, text, racket, court) is original.

## Body model: human-muscle-rig (CC BY 4.0)

> human-muscle-rig © 2026 Robin Neubauer, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/).

Files in `assets/body/`, unmodified. For the "Mannequin" look the app changes the mesh as it loads it (smoothing, rounder neck, softened skin weights) and draws clothes over it; this is our adaptation, not the author's. Full notice: `assets/body/human-muscle-rig.NOTICE.md`.
The posing and palette code in `src/engine/` is ported from that project's viewer (MIT, © 2026 Robin Neubauer);
its licence text is in `assets/body/human-muscle-rig.CODE-LICENSE-MIT.txt`.

## three.js (MIT)

Copyright © 2010-2025 three.js authors. Files in `vendor/three/`.

The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## meshoptimizer decoder (MIT)

`vendor/three/addons/libs/meshopt_decoder.module.js`, Copyright (C) 2016-2022 Arseny Kapoulkine, MIT License.

## MediaPipe (Apache-2.0), used by Analyse video

MediaPipe Tasks Vision and the Pose Landmarker models, Copyright The MediaPipe Authors (Google LLC), licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0). Files in `vendor/mediapipe/`, unmodified. Your video is processed in your own browser and is not uploaded.
