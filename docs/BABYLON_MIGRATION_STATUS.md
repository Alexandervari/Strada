# STRADA renderer migration status

Branch: `babylon-webgpu-migration`

## Completed in this branch

- Created the migration branch from `main`; the original branch is unchanged.
- Added a CI workflow for the existing test suite, production build, route verification and portable-build verification.
- Added the pinned `@babylonjs/core@9.40.0` dependency and lockfile entry.
- Added a WebGPU-first Babylon runtime bootstrap with a Babylon WebGL fallback.
- Fixed explicit `.js` ESM import specifiers required by Node's ESM resolver.
- Added isolated tests for backend selection, failed WebGPU initialization, rendering lifecycle and disposal.
- Added a Babylon road-corridor conversion layer that maps existing CPU road packets to Babylon meshes and materials, preserving positions, normals, UVs, indices, and road metadata.
- Added tests for road mesh conversion, material creation, and disposal.

## Current boundary

The Babylon runtime and road conversion layer are implemented and independently testable, but neither is connected to the live STRADA application loop. The Three.js renderer is still active. This is intentional: switching the entry point before the world, vehicle, resource-loading and renderer-facing APIs are ported would leave the game unable to render.

The road conversion currently consumes packets from the existing route generator. This keeps the proven road survey/mesh generation logic intact while the renderer-side objects are converted to Babylon. It is an intermediate migration seam, not the final dependency-removal state.

## Next implementation slice

Map the live renderer contract used by `src/main.js`, then port a camera-following vehicle proxy and integrate a first streamed road chunk into a Babylon scene. After that vertical slice renders reliably, begin routing the application loop through the Babylon renderer and move additional world systems across.

## Verification status

The previous CI run installed dependencies successfully and passed 400 of 401 tests. The sole failure was Node ESM resolution of Babylon imports without explicit `.js` extensions; those specifiers have now been corrected. A fresh CI run is required to verify the correction and the new road tests. Browser/GPU validation also remains outstanding.
