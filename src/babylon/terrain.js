import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { roadPoint, terrainHeight } from '../route.js'

const HIGH_OFFSETS = [4.54, 5.57, 7.19, 9.43, 13.43, 20.64, 32, 41, 53, 66, 79.7, 97, 121, 150.5, 182, 220, 265, 315, 370, 420, 468]
const LOW_OFFSETS = [4.54, 7.19, 13.43, 25.9, 46.6, 79.7, 121, 182, 265, 370, 468]
const HIGH_STEP = 2
const LOW_STEP = 8
const scratch = {
  x: 0, y: 0, z: 0,
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this }
}

export function createBabylonTerrainMaterial(scene) {
  const material = new StandardMaterial('strada-native-terrain', scene)
  material.diffuseColor = new Color3(1, 1, 1)
  material.specularColor = new Color3(0.045, 0.05, 0.04)
  material.specularPower = 18
  material.useVertexColors = true
  material.backFaceCulling = false
  return material
}

function buildTerrainData(index, quality) {
  const start = index * 80
  const step = quality === 'high' ? HIGH_STEP : LOW_STEP
  const offsets = quality === 'high' ? HIGH_OFFSETS : LOW_OFFSETS
  const rows = Math.ceil(80 / step) + 1
  const columns = offsets.length
  const sideVertices = rows * columns
  const positions = new Float32Array(sideVertices * 2 * 3)
  const uvs = new Float32Array(sideVertices * 2 * 2)
  const indices = []
  let vertex = 0

  for (const sign of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const d = Math.min(start + row * step, start + 80)
      for (let column = 0; column < columns; column++) {
        const lateral = sign * offsets[column]
        roadPoint(d, lateral, 0, scratch)
        scratch.y = terrainHeight(d, lateral, scratch)
        const p = vertex * 3
        positions[p] = scratch.x
        positions[p + 1] = scratch.y
        positions[p + 2] = scratch.z
        const uv = vertex * 2
        uvs[uv] = d * 0.018
        uvs[uv + 1] = lateral * 0.018
        vertex++
      }
    }

    const base = sign === -1 ? 0 : sideVertices
    for (let row = 0; row < rows - 1; row++) {
      for (let column = 0; column < columns - 1; column++) {
        const a = base + row * columns + column
        const b = a + 1
        const c = a + columns
        const d = c + 1
        if (sign > 0) indices.push(a, b, c, b, d, c)
        else indices.push(a, c, b, b, c, d)
      }
    }
  }

  const typedIndices = new Uint32Array(indices)
  const normals = new Float32Array(positions.length)
  VertexData.ComputeNormals(positions, typedIndices, normals)
  const colors = new Float32Array(vertex * 4)
  for (let i = 0; i < vertex; i++) {
    const y = positions[i * 3 + 1]
    const up = Math.max(0, Math.min(1, normals[i * 3 + 1]))
    const rock = Math.max(0, Math.min(0.72, (y - 112) / 270 + (0.86 - up) * 1.2))
    const snow = Math.max(0, Math.min(0.72, (y - 300) / 115))
    const green = [0.43, 0.51, 0.34]
    const stone = [0.48, 0.46, 0.40]
    const t = Math.max(rock, snow)
    const c = i * 4
    colors[c] = green[0] * (1 - t) + stone[0] * rock * (1 - snow) + 0.82 * snow
    colors[c + 1] = green[1] * (1 - t) + stone[1] * rock * (1 - snow) + 0.85 * snow
    colors[c + 2] = green[2] * (1 - t) + stone[2] * rock * (1 - snow) + 0.9 * snow
    colors[c + 3] = 1
  }

  return { positions, indices: typedIndices, normals, uvs, colors, rows, columns, vertices: vertex }
}

export function createBabylonTerrainChunk(scene, index, options = {}) {
  if (!scene) throw new TypeError('A Babylon scene is required')
  const quality = options.quality === 'high' ? 'high' : 'low'
  const data = buildTerrainData(index, quality)
  const root = new TransformNode('strada-native-terrain-' + index, scene)
  root.metadata = { kind: 'strada-native-terrain-chunk', index, quality, rows: data.rows, columns: data.columns }
  const mesh = new Mesh('strada-native-terrain-surface-' + index, scene)
  const vertexData = new VertexData()
  vertexData.positions = data.positions
  vertexData.indices = data.indices
  vertexData.normals = data.normals
  vertexData.uvs = data.uvs
  vertexData.colors = data.colors
  vertexData.applyToMesh(mesh, false)
  mesh.material = options.material || createBabylonTerrainMaterial(scene)
  mesh.parent = root
  mesh.isPickable = false
  mesh.receiveShadows = true
  mesh.metadata = { kind: 'strada-native-terrain-surface', index, quality, vertexCount: data.vertices }
  root.metadata.mesh = mesh
  return root
}

export function disposeBabylonTerrainChunk(root) {
  if (!root) return
  for (const mesh of root.getChildMeshes?.() || []) {
    mesh.geometry?.dispose?.()
    mesh.dispose?.(false, false)
  }
  root.dispose?.(false, false)
}
