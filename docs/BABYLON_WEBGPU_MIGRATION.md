# Babylon.js + WebGPU migration

## Objective

Replace the Three.js rendering stack with Babylon.js, preferring WebGPU and retaining Babylon's WebGL backend as a compatibility fallback. The migration must preserve STRADA's simulation, driving, race, traffic, damage, audio, save data, user interface, assets, and private-drive behaviour.

This is a staged replacement, not a second renderer shipped alongside Three.js. Temporary coexistence is allowed only while individual systems are being ported and validated.

## Protected starting point

- Base branch: `main`
- Base commit: `49c6e860c5370dbeac152e8b1a59f57cb88c219a`
- Migration branch: `babylon-webgpu-migration`
- Starting package versions: Three.js `0.180.0`, Vite `7.3.8`
- Starting verification scripts: `npm test`, `npm run build`, `npm run verify:route`, `npm run verify:portable`, `npm run verify:shaders`

No baseline build or test result is claimed until a runner executes those commands. The migration branch is isolated from `main`.

## Runtime contract to preserve

The application currently constructs `Renderer(canvas, report)` in `src/main.js` and awaits `prepare(quality, redraw)`. The game loop relies on:

- `prepare`, `draw`, `refine`, `resize`, `setFidelity`, and `changeCar`
- `scene`, `camera`, `canvas`, `car`, `reflector`, and `rig`
- `r.getContext()` for GPU timing and device-facing helpers
- `images`, `trails`, `crashes`, `cockpit`, `leaves`, and the world streaming subsystems

These are compatibility obligations, not a requirement to reproduce Three.js internals. The new renderer should expose explicit Babylon-native services and a small application-facing contract. GPU timing, screenshot capture, resize, context/device-loss handling, and quality changes must be redesigned rather than emulated with fake WebGL objects.

## Migration sequence

1. Establish this branch and baseline automation.
2. Introduce Babylon's engine bootstrap: WebGPU first, WebGL fallback, scene, camera, resize and device-loss lifecycle. Do not switch the production entry point until the contract is ready.
3. Port streamed road and terrain geometry, then vegetation, rocks, bridges, tunnels and structures.
4. Port vehicle geometry, wheel transforms, paint, glass, cockpit and damage while leaving simulation code intact.
5. Port lighting, shadows, reflections, mirrors, weather, particles and crash effects.
6. Rebuild the post-processing and photo pipeline with Babylon render targets and post-processes.
7. Switch the application entry point, remove Three.js-only modules and dependencies, and verify no Three.js imports remain.

## Architectural boundaries

- Keep `src/drive.js`, race timing, traffic simulation, persistence, input, audio and network/private-drive logic renderer-independent.
- Keep `src/landscape.js` worker scheduling and CPU-side route/scatter generation where possible; convert its output at the Babylon geometry upload boundary.
- Replace Three.js-specific geometry, materials, textures, render targets, cube cameras, layers, shader uniforms and matrix/vector types at their owning module boundaries.
- GLSL ES 3 shaders are not assumed to be WebGPU-compatible. Port each shader deliberately to Babylon-supported material pipelines or WGSL.
- Preserve existing binary vehicle and world assets until a verified need for a format change exists.
- Do not combine this renderer migration with Electron packaging work.

## Acceptance gates

- Existing simulation and gameplay tests continue to pass.
- Production build and portable build checks pass.
- The game boots through Babylon WebGPU on a supported browser/device and falls back to Babylon WebGL when WebGPU is unavailable.
- Route streaming, all cars, camera modes, traffic, races, damage, weather, photo mode, saves and private-drive flows are checked.
- No Three.js dependency or runtime import remains after the final migration stage.
- Performance is measured on target hardware; WebGPU is not assumed to be automatically faster.
