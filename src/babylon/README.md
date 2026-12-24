# Babylon rendering layer

The Babylon rendering layer is developed additively alongside STRADA's existing renderer. Its modules are small and independently testable, and the original game systems remain the source of truth.

## Runtime

`runtime.js` creates a WebGPU-first backend and falls back to Babylon WebGL when WebGPU is unavailable or initialization fails. It does not create a second application loop: STRADA owns simulation timing, and the bridge renders only when explicitly enabled.

## Road and vehicle boundaries

`road.js` converts CPU road packets from the existing route generator into Babylon meshes. It preserves positions, normals, UVs, indices and road metadata.

`vehicle.js` creates a visual proxy and synchronizes its transform from the existing vehicle. It does not replace vehicle physics, the original vehicle model or driving controls.

## Lighting, shadows and reflections

`lighting.js` maps STRADA's live sun, key-light, bounce and mist values to Babylon lights. The shadow generator uses a bounded directional-light frustum, a 2K default map and exponential blur. Streamed road meshes and the vehicle proxy are registered and unregistered as shadow casters with chunk lifetime.

The environment reflection probe follows the vehicle rather than the chase camera. Its shared cube texture has one global reflection strength; the probe does not capture the vehicle itself. This is an initial approximation of STRADA's environment probe, not a replacement for its custom shadow atlas, scheduled cube capture or planar road mirror.

## Effects

`effects.js` mirrors a bounded subset of rain and crash smoke/sparks into Babylon pools. The source weather and crash systems remain unchanged.

## Post-processing

The original `Optics` implementation is intentionally not copied as one monolithic shader. It combines temporal reprojection, depth-aware reconstruction, aerial perspective, glare extraction, radial scattering, motion blur, depth of field and film response. Babylon ports are introduced as separate passes, tested individually, and compared against the still-active source renderer before any handoff.

`color-grading.js` is the first isolated post-process. It ports only the source renderer's contrast, saturation, warm dusk response, cool shadow toe, vignette, highlight shoulder and subtle grain. It reads dusk/rain/time from the existing STRADA frame state. The pass is attached only to the optional Babylon camera and is disposed with the bridge.

`bloom.js` is the second isolated post-processing component. It enables only Babylon's bloom stage in a dedicated `DefaultRenderingPipeline`; unrelated pipeline effects remain disabled. Threshold, weight, blur kernel and scale are independently configurable. Bloom energy responds modestly to the existing dusk/rain state. This is a first functional bloom pass, not yet a visual match for STRADA's custom highlight extraction and scattering.

`glare.js` is the third isolated pass. It performs thresholded radial sampling toward the projected STRADA sun position and adds a restrained warm scattering contribution. It receives the live sun projection, dusk and rain state from the bridge. It does not replace the original shadow-map volumetric shafts or the source renderer's multi-resolution glare extraction; it is a screen-space approximation isolated from bloom.

Next passes remain separate: motion blur, depth of field, then depth-aware temporal reconstruction. Each needs its own automated lifecycle/uniform tests and a browser comparison before being considered a candidate replacement.

## Live application boundary

The existing renderer loop contains optional bridge synchronization hooks, but the Babylon bridge is not automatically enabled by the normal game startup. This keeps the shipped/default rendering path unchanged while the preview renderer is developed and validated. Enabling the bridge requires an explicit canvas and call to `enableBabylonBridge`.

## Testing

Node tests use Babylon's `NullEngine` or injected compatible classes to validate lifecycle, data conversion and state synchronization without requiring a physical GPU. A browser/GPU comparison is still required for visual quality and performance.
