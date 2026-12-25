import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js'
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial.js'
import { SubMesh } from '@babylonjs/core/Meshes/subMesh.js'
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js'
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'

const BabylonCore = { MeshBuilder, Mesh, TransformNode, VertexData, StandardMaterial, MultiMaterial, SubMesh, Texture, Color3, Vector3, Quaternion }

export function createVehicleProxy(scene, options = {}) {
  if (!scene) throw new TypeError('A Babylon scene is required')
  const B = options.BABYLON || BabylonCore
  const root = new B.TransformNode('strada-vehicle-proxy', scene)
  root.rotationQuaternion = B.Quaternion.Identity()

  const paint = new B.StandardMaterial('strada-proxy-paint', scene)
  paint.diffuseColor = new B.Color3(0.78, 0.12, 0.055)
  paint.specularColor = new B.Color3(0.55, 0.55, 0.55)
  const glass = new B.StandardMaterial('strada-proxy-glass', scene)
  glass.diffuseColor = new B.Color3(0.075, 0.12, 0.15)
  glass.specularColor = new B.Color3(0.7, 0.7, 0.7)
  const rubber = new B.StandardMaterial('strada-proxy-rubber', scene)
  rubber.diffuseColor = new B.Color3(0.025, 0.027, 0.03)

  const body = B.MeshBuilder.CreateBox('strada-proxy-body', { width: 1.82, height: 0.48, depth: 4.25 }, scene)
  body.position.y = 0.68
  body.material = paint
  body.parent = root

  const cabin = B.MeshBuilder.CreateBox('strada-proxy-cabin', { width: 1.52, height: 0.68, depth: 1.92 }, scene)
  cabin.position.set(0, 1.18, -0.18)
  cabin.material = glass
  cabin.parent = root

  const wheels = []
  for (const x of [-0.94, 0.94]) for (const z of [-1.36, 1.36]) {
    const wheel = B.MeshBuilder.CreateCylinder('strada-proxy-wheel', {
      diameter: 0.76, height: 0.28, tessellation: 16
    }, scene)
    wheel.rotation.z = Math.PI / 2
    wheel.position.set(x, 0.39, z)
    wheel.material = rubber
    wheel.parent = root
    wheels.push(wheel)
  }

  root.metadata = { kind: 'strada-babylon-vehicle-proxy', wheels, materials: [paint, glass, rubber] }
  return root
}

function attributeValues(attribute, size) {
  const values = new Float32Array(attribute.count * size)
  for (let i = 0; i < attribute.count; i++) {
    for (let axis = 0; axis < size; axis++) values[i * size + axis] = attribute[['getX', 'getY', 'getZ', 'getW'][axis]](i)
  }
  return values
}

function copyLocalTransform(target, source, B) {
  const p = source.position
  if (p) target.position.set(p.x, p.y, p.z)
  const q = source.quaternion
  if (q) {
    target.rotationQuaternion ||= B.Quaternion.Identity()
    target.rotationQuaternion.set(q.x, q.y, q.z, q.w)
  } else if (source.rotation) {
    target.rotation.set(source.rotation.x, source.rotation.y, source.rotation.z)
  }
  const scale = source.scale
  if (scale) target.scaling.set(scale.x, scale.y, scale.z)
}

function makeGeometryMesh(scene, source, name, material, B) {
  const geometry = source.geometry
  const position = geometry?.attributes?.position
  if (!position) return null

  const mesh = new B.Mesh(name, scene)
  const data = new B.VertexData()
  data.positions = attributeValues(position, 3)
  if (geometry.attributes.normal) data.normals = attributeValues(geometry.attributes.normal, 3)
  if (geometry.attributes.uv) data.uvs = attributeValues(geometry.attributes.uv, 2)
  data.indices = geometry.index
    ? Array.from(geometry.index.array)
    : Array.from({ length: position.count }, (_, index) => index)
  data.applyToMesh(mesh, false)
  mesh.material = material
  mesh.isPickable = false
  mesh.isVisible = source.visible !== false
  return mesh
}

function captureGeometryVersions(geometry) {
  const versions = {}
  for (const name of ['position', 'normal', 'uv']) {
    const attribute = geometry?.attributes?.[name]
    if (attribute) versions[name] = attribute.version
  }
  return versions
}

function syncDynamicGeometry(part) {
  const geometry = part.source.geometry
  const previous = part.geometryVersions || {}
  let changed = false
  for (const [name, kind] of [['position', 'position'], ['normal', 'normal'], ['uv', 'uv']]) {
    const attribute = geometry?.attributes?.[name]
    if (!attribute || attribute.version === undefined || attribute.version === previous[name]) continue
    const values = attributeValues(attribute, name === 'uv' ? 2 : 3)
    if (kind === 'position' && !part.mesh.getVerticesData('position')) continue
    part.mesh.updateVerticesData(kind, values, false, false)
    previous[name] = attribute.version
    changed = true
  }
  part.geometryVersions = previous
  if (changed) {
    part.mesh.refreshBoundingInfo(true)
    part.mesh.computeWorldMatrix(true)
  }
}

function sourceTextureToBabylon(source, scene, cache, B) {
  if (!source) return null
  if (cache.has(source)) return cache.get(source)
  const image = source.image || source.source?.data
  const url = image?.currentSrc || image?.src || image?.url
  if (!url || typeof url !== 'string') return null
  const texture = new B.Texture(url, scene, true, source.flipY !== false)
  texture.name = source.name || 'strada-vehicle-texture'
  texture.uScale = source.repeat?.x ?? 1
  texture.vScale = source.repeat?.y ?? 1
  texture.wrapU = source.wrapS === 1000 ? B.Texture.WRAP_ADDRESSMODE : B.Texture.CLAMP_ADDRESSMODE
  texture.wrapV = source.wrapT === 1000 ? B.Texture.WRAP_ADDRESSMODE : B.Texture.CLAMP_ADDRESSMODE
  cache.set(source, texture)
  return texture
}

function sourceMaterialToBabylon(sourceMaterial, scene, cache, textures, B) {
  if (!sourceMaterial || typeof sourceMaterial !== 'object') return null
  if (cache.has(sourceMaterial)) return cache.get(sourceMaterial)
  const material = new B.StandardMaterial('strada-vehicle-' + (sourceMaterial.name || 'part'), scene)
  const color = sourceMaterial.color
  if (color) material.diffuseColor.set(color.r ?? 0.7, color.g ?? 0.7, color.b ?? 0.7)
  const emissive = sourceMaterial.emissive
  if (emissive) material.emissiveColor.set(emissive.r ?? 0, emissive.g ?? 0, emissive.b ?? 0)
  if (Number.isFinite(sourceMaterial.roughness)) material.specularPower = 128 * (1 - sourceMaterial.roughness) + 4
  if (Number.isFinite(sourceMaterial.opacity)) material.alpha = sourceMaterial.opacity
  material.backFaceCulling = sourceMaterial.side !== 2
  material.wireframe = !!sourceMaterial.wireframe
  material.diffuseTexture = sourceTextureToBabylon(sourceMaterial.map, scene, textures, B)
  material.bumpTexture = sourceTextureToBabylon(sourceMaterial.normalMap, scene, textures, B)
  material.emissiveTexture = sourceTextureToBabylon(sourceMaterial.emissiveMap, scene, textures, B)
  material.opacityTexture = sourceTextureToBabylon(sourceMaterial.alphaMap, scene, textures, B)
  cache.set(sourceMaterial, material)
  return material
}

function sourceMaterialsToBabylon(sourceMaterials, scene, state, B) {
  if (!Array.isArray(sourceMaterials)) {
    return sourceMaterialToBabylon(sourceMaterials, scene, state.materials, state.textures, B)
  }
  if (state.materials.has(sourceMaterials)) return state.materials.get(sourceMaterials)
  const multi = new B.MultiMaterial('strada-vehicle-multi-material', scene)
  multi.subMaterials = sourceMaterials.map(material =>
    sourceMaterialToBabylon(material, scene, state.materials, state.textures, B)
  )
  state.materials.set(sourceMaterials, multi)
  return multi
}

function applyVehicleMaterialGroups(source, mesh, B) {
  if (!Array.isArray(source.material) || !source.geometry?.groups?.length) return
  mesh.subMeshes = []
  const count = source.geometry.attributes.position.count
  for (const group of source.geometry.groups) {
    const index = Math.min(Math.max(0, group.materialIndex || 0), source.material.length - 1)
    new B.SubMesh(index, 0, count, group.start, group.count, mesh)
  }
}

// Convert the complete visible Object3D hierarchy, not only the outer shell
// and rims. Three.js remains the temporary source of geometry and transforms.
export function createBabylonVehicleMirror(scene, source, BABYLON = BabylonCore) {
  if (!scene || !source) throw new TypeError('A STRADA vehicle Object3D is required')
  const B = BABYLON
  const root = new B.TransformNode('strada-live-vehicle', scene)
  root.rotationQuaternion = B.Quaternion.Identity()
  const materialCache = new Map()
  const textureCache = new Map()
  const fallbackPaint = new B.StandardMaterial('strada-live-vehicle-default-paint', scene)
  fallbackPaint.diffuseColor = new B.Color3(0.39, 0.41, 0.45)
  fallbackPaint.specularColor = new B.Color3(0.42, 0.42, 0.42)
  const parts = []
  const nodes = [{ source, node: root }]
  copyLocalTransform(root, source, B)

  const buildNode = (sourceNode, parent) => {
    const node = new B.TransformNode('strada-vehicle-node-' + nodes.length, scene)
    node.parent = parent
    copyLocalTransform(node, sourceNode, B)
    node.setEnabled?.(sourceNode.visible !== false)
    nodes.push({ source: sourceNode, node })

    if (sourceNode.geometry?.attributes?.position) {
      const material = sourceMaterialsToBabylon(sourceNode.material, scene, { materials: materialCache, textures: textureCache }, B) || fallbackPaint
      const mesh = makeGeometryMesh(scene, sourceNode, 'strada-vehicle-part-' + parts.length, material, B)
      if (mesh) {
        mesh.parent = node
        applyVehicleMaterialGroups(sourceNode, mesh, B)
        parts.push({ source: sourceNode, mesh, geometryVersions: captureGeometryVersions(sourceNode.geometry) })
      }
    }
    for (const child of sourceNode.children || []) buildNode(child, node)
    return node
  }

  const roots = source.children?.length ? source.children : [source.shell, ...(source.rims || [])].filter(Boolean)
  for (const child of roots) buildNode(child, root)
  root.metadata = { kind: 'strada-live-vehicle-mirror', source, parts, nodes, materials: [fallbackPaint, ...new Set(materialCache.values())], textures: [...textureCache.values()], paintMaterial: parts.find(part => part.source === source.shell)?.mesh.material || fallbackPaint }
  syncVehicleMirror(root, source, B)
  return root
}

export function syncVehicleMirror(root, source = root?.metadata?.source, BABYLON = BabylonCore) {
  if (!root || !source) return
  for (const item of root.metadata?.nodes || []) {
    copyLocalTransform(item.node, item.source, BABYLON)
    item.node.setEnabled?.(item.source.visible !== false)
  }
  for (const part of root.metadata?.parts || []) {
    part.mesh.isVisible = part.source.visible !== false
    syncDynamicGeometry(part)
  }
  const tint = source.params?.paintRGB?.value
  const paint = root.metadata?.paintMaterial || root.metadata?.materials?.[0]
  if (tint && paint?.diffuseColor) paint.diffuseColor.set(tint.r, tint.g, tint.b)
}

export function syncVehicleProxy(proxy, source, BABYLON = BabylonCore) {
  if (!proxy || !source) return
  const p = source.position
  if (p) proxy.position.set(p.x, p.y, p.z)

  const q = source.quaternion
  if (q && proxy.rotationQuaternion) {
    proxy.rotationQuaternion.set(q.x, q.y, q.z, q.w)
  } else if (source.rotation) {
    proxy.rotation.set(source.rotation.x, source.rotation.y, source.rotation.z)
  }

  const wheels = proxy.metadata?.wheels || []
  const spin = source.userData?.wheelRotation ?? source.wheelRotation ?? 0
  for (const wheel of wheels) wheel.rotation.x = spin
}

export function syncBabylonCamera(camera, source, BABYLON = BabylonCore) {
  if (!camera || !source) return
  const p = source.position
  if (p) camera.position.set(p.x, p.y, p.z)
  const q = source.quaternion
  if (q) {
    camera.rotationQuaternion ||= BABYLON.Quaternion.Identity()
    camera.rotationQuaternion.set(q.x, q.y, q.z, q.w)
  } else if (source.rotation) {
    camera.rotation.set(source.rotation.x, source.rotation.y, source.rotation.z)
  }
  if (Number.isFinite(source.fov)) camera.fov = source.fov * Math.PI / 180
  if (Number.isFinite(source.near)) camera.minZ = source.near
  if (Number.isFinite(source.far)) camera.maxZ = source.far
}

export function updateFollowCamera(camera, vehicle, deltaSeconds, options = {}, BABYLON = BabylonCore) {
  if (!camera || !vehicle) return
  const B = BABYLON
  const distance = options.distance ?? 8.2
  const height = options.height ?? 3.25
  const lookAhead = options.lookAhead ?? 5.5
  const smoothing = options.smoothing ?? 8
  const dt = Math.max(0, Math.min(deltaSeconds || 0, 0.1))
  const alpha = 1 - Math.exp(-smoothing * dt)

  const forward = new B.Vector3(0, 0, 1)
  if (vehicle.rotationQuaternion) {
    forward.rotateByQuaternionToRef(vehicle.rotationQuaternion, forward)
  } else if (vehicle.rotation) {
    const yaw = vehicle.rotation.y
    forward.set(Math.sin(yaw), 0, Math.cos(yaw))
  }

  const target = vehicle.position.add(new B.Vector3(0, height * 0.55, 0))
  const desired = vehicle.position.subtract(forward.scale(distance))
  desired.y += height
  if (!camera.metadata?.followReady) {
    camera.position.copyFrom(desired)
    camera.metadata = { ...(camera.metadata || {}), followReady: true }
  } else {
    camera.position = B.Vector3.Lerp(camera.position, desired, alpha)
  }
  camera.setTarget(target.add(forward.scale(lookAhead)))
}


export function disposeBabylonVehicleMirror(root) {
  if (!root || root.isDisposed?.()) return
  const metadata = root.metadata || {}
  for (const material of metadata.materials || []) material.dispose?.(false, false)
  for (const texture of metadata.textures || []) texture.dispose?.()
  root.dispose(false, false)
}
