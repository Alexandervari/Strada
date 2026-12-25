import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import {
  createBabylonTerrainChunk,
  createBabylonTerrainMaterial,
  disposeBabylonTerrainChunk
} from '../src/babylon/terrain.js'

test('builds native Babylon terrain chunks from STRADA route height data', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const material = createBabylonTerrainMaterial(scene)
  const high = createBabylonTerrainChunk(scene, 0, { quality: 'high', material })
  const low = createBabylonTerrainChunk(scene, 0, { quality: 'low', material })
  const highMesh = high.getChildMeshes()[0]
  const lowMesh = low.getChildMeshes()[0]

  assert.equal(high.metadata.kind, 'strada-native-terrain-chunk')
  assert.equal(high.metadata.quality, 'high')
  assert.equal(low.metadata.quality, 'low')
  assert.ok(highMesh.getTotalVertices() > lowMesh.getTotalVertices())
  assert.ok(highMesh.getTotalIndices() > lowMesh.getTotalIndices())
  assert.ok(highMesh.getVerticesData('position').every(Number.isFinite))
  assert.ok(highMesh.getVerticesData('normal').every(Number.isFinite))
  assert.equal(highMesh.material, material)
  assert.equal(highMesh.isPickable, false)
  assert.equal(highMesh.receiveShadows, true)

  disposeBabylonTerrainChunk(high)
  disposeBabylonTerrainChunk(low)
  assert.equal(high.isDisposed(), true)
  assert.equal(low.isDisposed(), true)
  material.dispose()
  scene.dispose()
  engine.dispose()
})
