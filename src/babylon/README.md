# Babylon rendering layer

The Babylon rendering layer is being migrated from an additive preview toward the primary renderer. The work is deliberately staged: simulation, route generation, vehicle dynamics, input, audio and HUD remain authoritative until their visual counterparts have been ported and verified. The Three.js renderer is retained as a rollback/reference path during migration.

## Current migration baseline

The explicit `?babylon=1` mode now opens a full-screen Babylon WebGPU render surface and enables the `primaryRenderer` path. It does not silently fall back to WebGL: if WebGPU is unavailable or initialization fails, the Babylon surface is removed and the original game renderer remains available. In primary mode the Three.js scene continues to provide authoritative simulation-facing transforms, generated geometry and asset data, but its per-frame shadow, reflection, mirror, optics and final render passes are skipped; Babylon submits the visible frame. The mode uses the `migration` GPU profile, which bounds work by disabling TAA, glare, motion blur and depth of field, reducing shadow-map and reflection-probe sizes, lowering probe refresh frequency and shrinking particle pools.

The default startup remains on the reference renderer. The explicit Babylon test mode now displays the converted road and native terrain, live vehicle and bounded traffic mirrors, the supplied environment roots (forests/vegetation, buildings, bridges, tunnels, water, cockpit and roadside structures), native rain/crash effects, lighting, reflections, rear-view target and the enabled migration-profile post-processing. Standalone instanced foliage meshes such as the moving leaf pool can be supplied as world roots. This is an integrated play-test path, not full visual parity: sky/cloud shaders, tyre contact trails, several source-only shader effects, original water animation and some cockpit/vehicle material semantics still need dedicated Babylon implementations.

## Runtime

`runtime.js` owns Babylon engine and scene lifetime. The migration path can require WebGPU and refuses to create a WebGL renderer in that mode. Device/context loss is reported once and stops further scene submissions until the runtime is rebuilt. STRADA remains the owner of simulation timing; Babylon renders only when the bridge is explicitly called.

## Road and vehicle boundaries

`road.js` converts CPU road packets from the existing route generator into Babylon meshes. It preserves positions, normals, UVs, indices and road metadata; the transitional Three.js hill packet is no longer mirrored. `terrain.js` now builds native Babylon terrain meshes directly from STRADA's route-height function, with separate high/low vertex grids, per-vertex slope/elevation colouring, streamed 80 m chunks, and automatic high detail within two chunks of the player. Terrain sampling reuses a scratch vector to avoid allocating a Three.js vector for every vertex. The native terrain receives shadows and participates in the rear-view and reflection lists. This is the first native landscape replacement; soil contact shading, full rock/cliff asset detail and the source's original terrain material response remain to be ported. `world.js` converts the current Three.js environment hierarchy into Babylon nodes/meshes, keeps source transforms and visibility synchronized, updates versioned position/normal/UV/UV2/vertex-colour buffers for deforming environment meshes, preserves instanced vegetation through capacity-sized Babylon thin-instance buffers (including initially inactive pools) and synchronizes active counts and updated transforms, and converts common material channels, image URL textures and grouped multi-material meshes. Live source material colour, emissive, opacity, roughness and transparency changes are now synchronized each frame. Cockpit rear-view polygons are separated into Babylon render surfaces. Lake tiles use a dedicated Babylon water material with the source wave texture as a bump input and the shared reflection probe; the lake itself is excluded from probe casters to prevent recursive feedback. This is a material approximation, not yet parity with the original animated wave and planar-reflection shader. This adapter makes the terrain, forests, buildings, bridges, tunnels, cockpit and roadside environment visible in the Babylon scene when their source roots are supplied by the renderer, but it is not yet a native rebuild: source-specific shader programs, deformation, animated uniforms and some material semantics are approximated and must be replaced by native Babylon systems before Three.js can be removed.

`vehicle.js` now converts the complete visible vehicle object hierarchy into Babylon meshes and transform nodes, including nested body, glass, lamp and trim geometry where those parts are represented as mesh geometry. Dynamic position, normal and UV buffer versions are copied into updatable Babylon vertex buffers so deformation can follow the live vehicle. Nearby traffic vehicles are mirrored into a bounded Babylon pool (six in the migration profile). Live transforms, visibility and shell paint are synchronized. Grouped multi-material body parts and common diffuse, normal, emissive and alpha texture channels are preserved where the source exposes image URLs; vehicle mirrors now dispose their owned Babylon materials and textures when traffic leaves the bounded pool. The source Three.js vehicle still owns physics, deformation shaders and animation; source-specific shader materials and texture pipelines are not yet visually equivalent. This is a real geometry port, but not yet a native Babylon vehicle implementation.



Streamed environment topology is checked on a bounded interval. When a source root rebuilds, the bridge reconciles that root's Babylon shadow casters: removed meshes are detached from the shadow generator and newly-created meshes are registered. Instance capacity is tracked separately from the active instance count so forest pools created with an initial count of zero can become visible without rebuilding their entire mirror.

## Lighting, shadows and reflections

`lighting.js` maps STRADA's live sun, key-light, bounce and mist values to Babylon lights. Shadow and reflection settings are bounded by the migration profile. These are not yet visual equivalents of the source custom shadow atlas, scheduled cube capture or planar road mirror.

## Effects and post-processing

`effects.js` mirrors a bounded subset of rain and crash smoke/sparks into Babylon pools. The migration profile uses smaller pools.

The source `Optics` implementation is not copied as one monolithic shader. Its temporal reprojection, depth-aware reconstruction, aerial perspective, glare extraction, radial scattering, motion blur, depth of field and film response must be ported and validated as separate passes. The migration profile temporarily omits the most expensive/least validated Babylon passes; this is a performance baseline, not final visual parity. The primary test path deliberately skips Three.js per-frame GPU render passes while retaining its CPU-side game-world updates, so both renderers are not drawing full frames in parallel.

## Required migration gates

The Babylon renderer cannot become the default until each gate is completed and tested:

1. Continue replacing the transitional environment mirror with native Babylon vegetation, rocks, soil, cliffs and roadside structure builders; the first native terrain chunk builder and distance-based LOD are in place, but visual parity and performance still require target-GPU testing.
2. Replace transitional traffic/vehicle and cockpit materials with native Babylon materials and animation; complete rear-view mirror camera alignment/parity, glass, lamps, damage and rivals.
3. Port weather, particles, water, reflections, shadows and post-processing with GPU-budget controls.
4. Keep the existing simulation and gameplay contracts unchanged; compare route position, camera, vehicle state and input against the reference renderer.
5. Run unit tests, browser smoke tests and long-session stability tests on the target Windows GPU.
6. Make Babylon/WebGPU the sole renderer, then remove Three.js only after parity and rollback checks pass.

## Testing

The Node suite uses Babylon's `NullEngine` or injected compatible classes for lifecycle and data-boundary tests, including multi-material environment and vehicle meshes, live environment material changes, and vehicle deformation buffer updates. The Playwright smoke test uses software rendering and is not a substitute for performance or stability testing on the target AMD GPU.