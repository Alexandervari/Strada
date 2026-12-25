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


test('separates cockpit rear-view polygons from the converted cabin mesh', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const values = [0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 0, 0, 3, 0, 0, 2, 1, 0]
  const position = {
    count: 6,
    getX(i) { return values[i * 3] },
    getY(i) { return values[i * 3 + 1] },
    getZ(i) { return values[i * 3 + 2] }
  }
  const finishValues = [1, 1, 1, 24, 24, 24]
  const finish = { count: 6, itemSize: 3, array: new Float32Array(finishValues.flatMap(v => [v, 0, 0])), getX(i) { return finishValues[i] } }
  const uvValues = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]
  const uv = { count: 6, getX(i) { return uvValues[i * 2] }, getY(i) { return uvValues[i * 2 + 1] } }
  const source = {
    uuid: 'cockpit-root',
    name: 'Verona | driver compartment',
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [{
      uuid: 'cabin-shell',
      name: 'cabin-shell',
      isMesh: true,
      visible: true,
      position: { x: 0, y: 0, z: 0 },
      quaternion: { x: 0, y: 0, z: 0, w: 1 },
      scale: { x: 1, y: 1, z: 1 },
      geometry: { uuid: 'cabin-geo', attributes: { position, finish, uv }, index: { array: new Uint16Array([0, 1, 2, 3, 4, 5]) } },
      material: { name: 'cabin-shader', uniforms: { rearView: { value: {} } } },
      children: []
    }]
  }
  const mirror = createBabylonWorldMirror(scene, source, 'cockpit')
  const meshes = mirror.getChildMeshes()
  assert.equal(meshes.length, 2)
  const mirrorSurface = meshes.find(item => item.metadata?.kind === 'strada-cockpit-mirror-surface')
  assert.ok(mirrorSurface)
  assert.equal(mirrorSurface.metadata.surface, 24)
  const cabinMesh = meshes.find(item => item !== mirrorSurface)
  assert.equal(cabinMesh.getTotalIndices(), 3)
  disposeBabylonWorldMirror(mirror)
  scene.dispose()
  engine.dispose()
})
