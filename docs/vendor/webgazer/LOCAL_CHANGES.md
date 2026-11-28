# WebGazer 3.5.3 local distribution

Source: https://registry.npmjs.org/webgazer/-/webgazer-3.5.3.tgz

WebGazer license: GPL-3.0-or-later. See LICENSE.md and COPYING.txt. The original
source supplied by the npm distribution is retained under src/. Existing
copyright/license headers in third-party model files are preserved.

Local change (2026-11-17): the two MediaPipe Emscripten loaders' createNamedFunction
helpers use a normal strict forwarding function plus Object.defineProperty(name).
The craftInvokerFunction and __emval_get_method_caller helpers use equivalent
closures for wire-type conversion, calling and cleanup instead of generating
JavaScript source. This preserves invocation/constructor behavior and avoids
requiring unsafe-eval in the application's Content Security Policy. Reproduce with
`node scripts/patch-webgazer-csp.mjs` after restoring the npm distribution.

No gaze values, regression results, eye patches or model weights are modified.
The npm archive's bundled webgazer.js is otherwise unmodified. Models, WASM and JS
are served locally under vendor/webgazer/mediapipe/face_mesh.

Upstream API and documentation: https://github.com/brownhci/WebGazer
