import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { createBabylonWorldMirror, syncBabylonWorldMirror, disposeBabylonWorldMirror } from '../src/babylon/world.js'

function mesh(name, x = 0) {
  const values = [0, 0, 0, 1, 0, 0, 0, 1, 0]
  const attribute = {
    count: 3,
    getX(i) { return values[i * 3] },
    getY(i) { return values[i * 3 + 1] },
    getZ(i) { return values[i * 3 + 2] }
  }
  return {
    uuid: name,
    name,
    type: 'Mesh',
    isMesh: true,
    visible: true,
    position: { x, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    geometry: { uuid: name + '-geometry', attributes: { position: attribute }, index: { array: new Uint16Array([0, 1, 2]) } },
    material: { name: name + '-material', color: { r: 0.3, g: 0.4, b: 0.5 }, roughness: 0.6 },
    children: []
  }
}

test('converts a nested environment hierarchy and synchronizes transforms and visibility', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const body = mesh('building', 2)
  const window = mesh('window', 0.5)
  body.children.push(window)
  const source = {
    uuid: 'village-root',
    name: 'village',
    position: { x: 10, y: 0, z: -4 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [body]
  }

  const mirror = createBabylonWorldMirror(scene, source, 'village')
  assert.equal(mirror.getChildMeshes().length, 2)
  assert.equal(mirror.metadata.kind, 'strada-world-mirror')
  assert.equal(mirror.position.x, 10)

  body.position.x = 3
  window.visible = false
  syncBabylonWorldMirror(mirror, source)
  assert.equal(mirror.metadata.state.nodes.get(body).position.x, 3)
  assert.equal(mirror.metadata.state.nodes.get(window).isVisible, false)

  const tree = mesh('new-tree', 7)
  source.children.push(tree)
  syncBabylonWorldMirror(mirror, source)
  assert.equal(mirror.getChildMeshes().length, 3)

  disposeBabylonWorldMirror(mirror)
  assert.equal(mirror.isDisposed(), true)
  scene.dispose()
  engine.dispose()
})
