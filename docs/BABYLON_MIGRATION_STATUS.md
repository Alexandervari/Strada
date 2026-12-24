# STRADA renderer migration status

Branch: `babylon-webgpu-migration`

## Completed in this branch

- Added a CI workflow for the existing test suite, production build, route verification and portable-build verification.
- Added the pinned `@babylonjs/core@9.40.0` dependency.
- Added a WebGPU-first Babylon runtime with a Babylon WebGL fallback.
- Added a Babylon road-corridor conversion layer that consumes the existing CPU route packets.
- Added a camera-following vehicle proxy and an optional renderer bridge. The existing renderer loop can feed the bridge when it is explicitly enabled.
- Added an initial Babylon lighting, shadow, reflection and weather/crash-effects layer.
- Added isolated tests for runtime selection, road conversion, vehicle synchronization, lighting, shadow-caster lifecycle, reflection-probe synchronization and effects.

## Current visual-parity slice

The shadow pass now uses a bounded directional-light frustum sized for the driving corridor, a 2K default shadow map, exponential blur, and the live STRADA sun/key/bounce/mist values. The source RGB energy is preserved rather than multiplied by a second average-intensity factor.

The reflection probe now follows the vehicle at the same approximate height as STRADA's source cube probe. Its reflection strength is configured once on the shared cube texture, avoiding accidental per-material changes to one shared texture. The vehicle itself is not included in its own environment capture.

These are deliberate improvements to the Babylon preview path, not a claim of pixel parity. STRADA's original renderer still has a custom snapped shadow atlas with temporal history, a scheduled six-face environment capture, a separate planar road mirror, and custom material/shader integration. Those systems remain untouched and are the visual reference for later parity work.

## Post-processing migration plan

Do not port the full `Optics` shader as one unit. It combines temporal reprojection, depth-aware reconstruction, aerial perspective, glare extraction, radial scattering, motion blur, depth of field, film response and history buffers. The next post-processing work must split these into independently testable passes, beginning with a neutral output/colour-management pass and then adding one effect at a time. The original Three.js passes remain active until a Babylon pass has visual and performance evidence.

## Technology boundary

This work is additive. The existing Three.js renderer, route generation, vehicle physics, vehicle assets, world streaming, shaders, and gameplay remain intact. Babylon.js/WebGPU is developed alongside them behind the optional bridge. No renderer or gameplay technology is removed or silently replaced.

## Verification

The previous CI run `51675384674` completed successfully: dependency installation, all tests, production build, route verification, portable build and portable verification passed. Browser/GPU visual comparison is still required; automated tests cannot establish shadow softness, reflection quality or frame-time parity.
