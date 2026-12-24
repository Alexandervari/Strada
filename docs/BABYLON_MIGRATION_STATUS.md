# STRADA renderer migration status

Branch: `babylon-webgpu-migration`

## Completed in this branch

- Created the migration branch from `main`; the original branch is unchanged.
- Added a CI workflow for the existing test suite, production build, route verification and portable-build verification.
- Added the pinned `@babylonjs/core@9.40.0` dependency and lockfile entry.
- Added a WebGPU-first Babylon runtime bootstrap with a Babylon WebGL fallback.
- Added isolated tests for backend selection, failed WebGPU initialization, rendering lifecycle and disposal.

## Current boundary

The Babylon runtime can initialize its own engine, scene and camera, but it is not yet connected to the live STRADA application loop. The Three.js renderer is still active. This is intentional: switching the entry point before the world, vehicle, resource-loading and renderer-facing APIs are ported would leave the game unable to render.

## Next implementation slice

Define the application-facing Babylon renderer contract and map every property consumed by `src/main.js`. Then port the first real scene content: the streamed road corridor and a minimal camera-following vehicle proxy. Only after that slice builds and renders should the live entry point begin moving away from Three.js.

## Verification status

The GitHub Actions workflow has been added. A run that completes against the latest branch head is still required before claiming the test suite and build pass. Browser/GPU validation also remains outstanding.
