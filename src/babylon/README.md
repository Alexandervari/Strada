# Babylon rendering layer

The Babylon migration is being built as a set of small, independently testable renderer layers.

## Runtime

`runtime.js` imports Babylon.js Core from the locked npm dependency and creates a rendering backend in this order:

1. Query Babylon's asynchronous WebGPU support.
2. Initialize `WebGPUEngine` when supported.
3. If WebGPU is unavailable or initialization fails, dispose the failed engine and create Babylon's WebGL `Engine`.
4. Create the Babylon `Scene` and main camera only after a backend has been selected.

The runtime does not start its own render loop. STRADA's application loop owns simulation timing. The runtime exposes `render()`, `resize()`, and `dispose()`.

## Road corridor conversion

`road.js` converts the CPU-side road packets produced by the existing route generator into Babylon meshes. It preserves the generated positions, normals, UVs, indices, and road metadata such as rail/end-node information. Road materials are created as Babylon `StandardMaterial` instances and can be overridden by the caller.

Example integration boundary:

```js
import { roadData } from '../road.js'
import { createBabylonRoadChunk, createRoadMaterials } from './babylon/road.js'

const materials = createRoadMaterials(scene)
const packets = roadData(chunkStart)
const chunk = createBabylonRoadChunk(scene, packets, {
  start: chunkStart,
  materials
})
```

The road generator is intentionally still the CPU geometry source during this slice. The conversion boundary means the Babylon renderer does not need to inherit Three.js mesh, material, or scene objects. A later cleanup can move the CPU generator off Three.js without changing the Babylon scene API.

## Live application status

Neither the runtime nor the road conversion is connected to `src/main.js` yet. The existing Three.js renderer remains active while the remaining renderer contract, camera-following vehicle proxy, streaming ownership, and world systems are ported. This temporary coexistence is a migration stage only; Three.js is not intended to remain in the shipped renderer.

Tests inject a small Babylon-compatible implementation to verify backend selection, road packet conversion, and resource lifecycle without requiring a browser or physical GPU.
