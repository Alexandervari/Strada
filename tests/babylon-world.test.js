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


test('mirrors a standalone dynamic mesh supplied as a world root', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const source = mesh('standalone-foliage', 3)
  const mirror = createBabylonWorldMirror(scene, source, 'foliage')
  assert.equal(mirror.getChildMeshes().length, 1)
  assert.equal(mirror.position.x, 0)
  const converted = mirror.getChildMeshes()[0]
  assert.equal(converted.position.x, 3)
  source.position.x = 9
  syncBabylonWorldMirror(mirror, source)
  assert.equal(converted.position.x, 9)
  disposeBabylonWorldMirror(mirror)
  scene.dispose()
  engine.dispose()
})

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
  let rebuilt = false
  for (let i = 0; i < 30; i++) rebuilt = syncBabylonWorldMirror(mirror, source) || rebuilt
  assert.equal(rebuilt, true)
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


test('uses a dedicated reflective Babylon material for lake tiles', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const lakeTile = mesh('Lago / 512')
  lakeTile.material = { name: 'lake-shader', uniforms: { onda: { value: { isTexture: true } } } }
  const source = {
    uuid: 'lake-root',
    name: 'Shores of Lago di Sera',
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [lakeTile]
  }
  const mirror = createBabylonWorldMirror(scene, source, 'lake')
  const converted = mirror.getChildMeshes()[0]
  assert.equal(converted.metadata.waterSurface, true)
  assert.equal(converted.material.name, 'strada-native-lake-water')
  assert.ok(converted.material.specularPower > 100)
  assert.ok(converted.material.specularColor.b > converted.material.diffuseColor.b)
  disposeBabylonWorldMirror(mirror)
  scene.dispose()
  engine.dispose()
})

test('preserves material groups for buildings and other multi-material world meshes', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const sourceMesh = mesh('station-building')
  sourceMesh.geometry.groups = [
    { start: 0, count: 3, materialIndex: 0 },
    { start: 0, count: 3, materialIndex: 1 }
  ]
  sourceMesh.material = [
    { name: 'stone', color: { r: 0.4, g: 0.4, b: 0.4 }, roughness: 0.9 },
    { name: 'glass', color: { r: 0.2, g: 0.3, b: 0.4 }, opacity: 0.55, roughness: 0.2 }
  ]
  const source = {
    uuid: 'station-root',
    name: 'station',
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [sourceMesh]
  }
  const mirror = createBabylonWorldMirror(scene, source, 'station')
  const converted = mirror.getChildMeshes()[0]
  assert.equal(converted.material.subMaterials.length, 2)
  assert.equal(converted.subMeshes.length, 2)
  assert.equal(converted.subMeshes[0].materialIndex, 0)
  assert.equal(converted.subMeshes[1].materialIndex, 1)
  disposeBabylonWorldMirror(mirror)
  scene.dispose()
  engine.dispose()
})


test('synchronizes live world material colour, opacity and roughness', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const sourceMesh = mesh('weathered-building')
  const sourceMaterial = sourceMesh.material
  const source = {
    uuid: 'weather-root',
    name: 'weather-root',
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [sourceMesh]
  }
  const mirror = createBabylonWorldMirror(scene, source, 'weather')
  const converted = mirror.getChildMeshes()[0].material
  sourceMaterial.color.r = 0.85
  sourceMaterial.color.g = 0.25
  sourceMaterial.opacity = 0.42
  sourceMaterial.roughness = 0.15
  syncBabylonWorldMirror(mirror, source)
  assert.equal(converted.diffuseColor.r, 0.85)
  assert.equal(converted.diffuseColor.g, 0.25)
  assert.equal(converted.alpha, 0.42)
  assert.ok(converted.specularPower > 100)
  disposeBabylonWorldMirror(mirror)
  scene.dispose()
  engine.dispose()
})



test('preserves inactive vegetation instance capacity and synchronizes active counts', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const sourceMesh = mesh('instanced-forest')
  const matrices = new Float32Array(4 * 16)
  const instanceMatrix = { count: 4, version: 0, array: matrices }
  const source = {
    uuid: 'forest-root',
    name: 'forest-root',
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [{
      ...sourceMesh,
      isInstancedMesh: true,
      count: 0,
      instanceMatrix,
      instanceColor: { array: new Float32Array([1, 0.8, 0.6, 0.7, 1, 0.5, 0.4, 0.6, 0.8, 0.5, 0.3, 0.4]), version: 0 },
      getMatrixAt(index, target) {
        target.elements = Array.from(matrices.slice(index * 16, index * 16 + 16))
      }
    }]
  }
  const mirror = createBabylonWorldMirror(scene, source, 'forest')
  const converted = mirror.getChildMeshes()[0]
  assert.equal(converted.thinInstanceCount, 0)
  assert.equal(converted.metadata.instanceMatrices.length, 64)

  matrices[0] = matrices[5] = matrices[10] = matrices[15] = 1
  matrices[12] = 12
  matrices[16] = matrices[21] = matrices[26] = matrices[31] = 1
  matrices[28] = 24
  source.children[0].count = 2
  instanceMatrix.version++
  source.children[0].instanceColor.version++
  syncBabylonWorldMirror(mirror, source)

  assert.equal(converted.thinInstanceCount, 2)
  assert.equal(converted.metadata.instanceMatrices[12], 12)
  assert.equal(converted.metadata.instanceMatrices[28], 24)
  assert.equal(converted.metadata.instanceColors.length, 16)

  disposeBabylonWorldMirror(mirror)
  scene.dispose()
  engine.dispose()
})

test('updates live environment vertex buffers when source geometry changes', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const values = [0, 0, 0, 1, 0, 0, 0, 1, 0]
  const position = {
    count: 3,
    version: 0,
    getX(i) { return values[i * 3] },
    getY(i) { return values[i * 3 + 1] },
    getZ(i) { return values[i * 3 + 2] }
  }
  const sourceMesh = mesh('deforming-terrain')
  sourceMesh.geometry.attributes.position = position
  const source = {
    uuid: 'dynamic-world-root',
    name: 'dynamic-world',
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [sourceMesh]
  }
  const mirror = createBabylonWorldMirror(scene, source, 'dynamic-world')
  const converted = mirror.getChildMeshes()[0]
  assert.equal(converted.getVerticesData('position')[3], 1)
  values[3] = 2.25
  position.version++
  syncBabylonWorldMirror(mirror, source)
  assert.equal(converted.getVerticesData('position')[3], 2.25)
  disposeBabylonWorldMirror(mirror)
  scene.dispose()
  engine.dispose()
})
