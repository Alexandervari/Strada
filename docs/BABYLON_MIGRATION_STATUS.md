# STRADA Babylon/WebGPU migration status

Branch: `babylon-webgpu-migration`

## Scope and safety

This branch develops an optional Babylon.js/WebGPU preview renderer alongside the existing Three.js game renderer. It is additive: Three.js remains the shipped renderer and the source of truth for simulation, driving, route generation, assets, world streaming, weather and gameplay. The `main` branch has not been changed.

The Babylon bridge is opt-in. Normal startup does not enable it and no gameplay system has been silently replaced.

## Implemented preview systems

- WebGPU-first Babylon runtime with Babylon WebGL fallback and device/context lifecycle hooks.
- Road-corridor conversion from existing CPU route packets.
- Vehicle visual proxy synchronized from the source vehicle; physics and source vehicle remain untouched.
- Babylon lighting mapped from the live source sun, key, bounce and mist values.
- Bounded directional shadow frustum, 2K default shadow map, exponential blur and streamed caster lifecycle.
- Vehicle-following environment reflection probe with shared reflection strength.
- Bounded rain, smoke and spark effect mirrors.
- Optional bridge synchronization and cleanup.
- Automated tests for runtime, road, vehicle, lighting, effects and all post-processing stages.

## Isolated post-processing passes

The original Three.js `Optics` system remains intact. Babylon ports are separate preview passes rather than a monolithic rewrite:

1. **Color grading** — contrast, saturation, dusk warmth, cool shadow toe, vignette, highlight shoulder and subtle grain.
2. **Bloom** — dedicated Babylon bloom stage; unrelated default-pipeline effects remain disabled.
3. **Glare** — thresholded radial screen-space scattering toward the projected source sun.
4. **Motion blur** — restrained radial screen-space blur driven by the source motion flag and vehicle speed. It is an approximation, not the original depth-aware per-pixel blur.
5. **Depth of field** — depth-aware neighbourhood blur, driven by the source photo-lens aperture and focus. It is an approximation of the original multi-view iris integration.
6. **Temporal AA/reconstruction candidate** — Babylon TAA initialized first in the camera chain, with history clamping and velocity-prepass reprojection when the backend supports it. Unsupported backends fall back to stationary-camera accumulation rather than unvalidated camera-motion trails.

A combined post-stack test verifies that the optional passes can coexist on one preview camera. This proves construction/lifecycle compatibility under NullEngine; it does not prove visual quality or runtime shader compilation on a physical GPU.

## Visual parity still outstanding

The current Babylon lighting/reflection and post-processing work is a first functional approximation, not pixel parity. STRADA's original renderer still contains custom systems that have not been fully reproduced:

- snapped temporal shadow atlas and its per-material integration;
- scheduled multi-face environment capture and the planar road mirror;
- original volumetric light shafts and multi-resolution glare extraction;
- depth-aware, per-pixel motion reprojection and moving-object handling;
- the complete depth-aware temporal history/reconstruction path;
- full photo iris integration and original film response.

These remain reference systems in Three.js and must not be removed until a browser/GPU comparison demonstrates acceptable quality and performance.

## Automated verification

Latest full CI run: [`51680088961`](https://github.com/Alexandervari/Strada/actions/runs/51680088961)

The run completed successfully for dependency installation, the full Node test suite, production build, route-data verification, portable build and portable-build verification.

Automated tests do not establish WebGPU shader compilation, WebGL fallback rendering, frame-time cost, shadow softness, reflection fidelity or visual match. No local browser/GPU visual test is claimed here.

## Next acceptance gates

1. Run the optional Babylon preview in a real browser on WebGPU and verify the WebGL fallback.
2. Compare identical scenes and camera states against the active Three.js renderer: road materials, vehicle paint/glass, shadows, reflections, glare, motion blur, photo DOF and temporal stability.
3. Profile GPU/CPU frame time, memory and long-session resource cleanup.
4. Fix visual and lifecycle differences before considering any production handoff.

Do not switch normal startup, delete Three.js, or modify `main` as part of this preview-stage work.
