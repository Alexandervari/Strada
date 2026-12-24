# Babylon rendering layer

`runtime.js` is the first production dependency boundary for the renderer migration.

It imports Babylon.js Core from the locked npm dependency and creates a rendering backend in this order:

1. Query Babylon's asynchronous WebGPU support.
2. Initialize `WebGPUEngine` when supported.
3. If WebGPU is unavailable or initialization fails, dispose the failed engine and create Babylon's WebGL `Engine`.
4. Create the Babylon `Scene` and main camera only after a backend has been selected.

The runtime deliberately does not start its own render loop. STRADA's existing application loop owns simulation timing and will call the renderer at the appropriate point. It exposes `render()`, `resize()`, and `dispose()` for that integration.

The runtime is not yet connected to `src/main.js`. The existing Three.js renderer remains the active game renderer until the application-facing contract and the first world/vehicle ports are ready. This is a temporary migration state, not the intended shipped architecture.

## Example

```js
import { createBabylonRuntime } from './babylon/runtime.js'

const runtime = await createBabylonRuntime(canvas)
runtime.render()
runtime.resize()
runtime.dispose()
```

Tests inject a small Babylon-compatible implementation to exercise backend selection and resource lifecycle without requiring a browser or physical GPU.
