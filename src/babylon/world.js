import {
  Mesh, TransformNode, VertexData, StandardMaterial, MultiMaterial, SubMesh, Texture, Color3,
  Matrix, Vector3, Quaternion
} from '@babylonjs/core'

function sourceColor(value, fallback = [0.62, 0.65, 0.68]) {
  if (!value) return fallback
  if (typeof value.getHex === 'function') {
    const hex = value.getHex()
    return [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]
  }
  if ([value.r, value.g, value.b].every(Number.isFinite)) return [value.r, value.g, value.b]
  return fallback
}

function makeTexture(source, scene, cache) {
  if (!source) return null
  if (cache.has(source)) return cache.get(source)
  const image = source.image || source.source?.data
  const url = image?.currentSrc || image?.src || image?.url
  if (!url || typeof url !== 'string') return null
  const texture = new Texture(url, scene, true, source.flipY !== false)
  texture.name = source.name || 'strada-world-texture'
  texture.uScale = source.repeat?.x ?? 1
  texture.vScale = source.repeat?.y ?? 1
  texture.wrapU = source.wrapS === 1000 ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE
  texture.wrapV = source.wrapT === 1000 ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE
  cache.set(source, texture)
  return texture
}

function uniformTexture(source, names) {
  for (const name of names) {
    const value = source.uniforms?.[name]?.value
    if (value && (value.image || value.source?.data || value.isTexture)) return value
  }
  return null
}

function makeMaterial(source, scene, cache, textures) {
  if (!source) return null
  if (cache.has(source)) return cache.get(source)
  const material = new StandardMaterial('strada-world-' + (source.name || 'material'), scene)
  const color = sourceColor(source.color)
  material.diffuseColor = new Color3(...color)
  const emissive = sourceColor(source.emissive, [0, 0, 0])
  material.emissiveColor = new Color3(...emissive)
  material.specularColor = new Color3(...sourceColor(source.specular, [0.12, 0.12, 0.12]))
  const roughness = Number.isFinite(source.roughness) ? source.roughness : 0.68
  material.specularPower = Math.max(2, 2 + (1 - roughness) * 126)
  material.alpha = Number.isFinite(source.opacity) ? source.opacity : 1
  material.backFaceCulling = source.side !== 2
  material.disableDepthWrite = source.depthWrite === false
  const shaderTexture = uniformTexture(source, ['botany', 'treeline', 'bark', 'slate', 'schist', 'fields', 'weather', 'chip', 'groves', 'beads'])
  material.diffuseTexture = makeTexture(source.map || shaderTexture, scene, textures)
  if (shaderTexture && ['botany', 'treeline'].some(name => source.uniforms?.[name]?.value === shaderTexture)) {
    material.useAlphaFromDiffuseTexture = true
    material.transparencyMode = StandardMaterial.MATERIAL_ALPHATEST
    material.alphaCutOff = 0.4
  }
  material.opacityTexture = makeTexture(source.alphaMap, scene, textures)
  material.bumpTexture = makeTexture(source.normalMap, scene, textures)
  material.emissiveTexture = makeTexture(source.emissiveMap, scene, textures)
  if (Number.isFinite(source.metalness) && source.metalness > 0) {
    const strength = 0.12 + source.metalness * 0.58
    material.specularColor.scaleInPlace(1 - source.metalness).addInPlace(material.diffuseColor.scale(strength))
  }
  cache.set(source, material)
  return material
}

function syncMaterialProperties(source, material) {
  if (!source || !material) return
  if (source.color) material.diffuseColor.set(...sourceColor(source.color))
  if (source.emissive) material.emissiveColor.set(...sourceColor(source.emissive, [0, 0, 0]))
  if (source.specular) material.specularColor.set(...sourceColor(source.specular, [0.12, 0.12, 0.12]))
  if (Number.isFinite(source.opacity)) material.alpha = source.opacity
  if (Number.isFinite(source.roughness)) material.specularPower = Math.max(2, 2 + (1 - source.roughness) * 126)
  if (source.depthWrite !== undefined) material.disableDepthWrite = source.depthWrite === false
  if (source.transparent) material.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND
}

function copyTransform(target, source) {
  if (source.matrixAutoUpdate === false && source.matrix?.elements?.length === 16) {
    const matrix = Matrix.FromArray(source.matrix.elements)
    target.rotationQuaternion ||= new Quaternion()
    matrix.decompose(target.scaling, target.rotationQuaternion, target.position)
  } else if (source.position) target.position.set(source.position.x || 0, source.position.y || 0, source.position.z || 0)
  if (source.matrixAutoUpdate !== false && source.quaternion) {
    target.rotationQuaternion ||= new Quaternion()
    target.rotationQuaternion.set(source.quaternion.x, source.quaternion.y, source.quaternion.z, source.quaternion.w)
  } else if (source.matrixAutoUpdate !== false && source.rotation) {
    target.rotation.set(source.rotation.x || 0, source.rotation.y || 0, source.rotation.z || 0)
  }
  if (source.matrixAutoUpdate !== false && source.scale) target.scaling.set(source.scale.x, source.scale.y, source.scale.z)
  target.setEnabled?.(source.visible !== false)
  target.isVisible = source.visible !== false
}

function readAttribute(attribute, size) {
  if (!attribute) return null
  const values = new Float32Array(attribute.count * size)
  for (let i = 0; i < attribute.count; i++) {
    for (let c = 0; c < size; c++) {
      const getter = c === 0 ? attribute.getX : c === 1 ? attribute.getY : c === 2 ? attribute.getZ : attribute.getW
      values[i * size + c] = getter ? getter.call(attribute, i) : 0
    }
  }
  return values
}

function captureGeometryVersions(geometry) {
  const versions = {}
  for (const name of ['position', 'normal', 'uv', 'uv2', 'color']) {
    const attribute = geometry?.attributes?.[name]
    if (attribute) versions[name] = attribute.version
  }
  return versions
}

function syncDynamicGeometry(source, node) {
  const geometry = source.geometry
  const previous = node.metadata?.geometryVersions || {}
  let positionsChanged = false
  for (const name of ['position', 'normal', 'uv', 'uv2', 'color']) {
    const attribute = geometry?.attributes?.[name]
    if (!attribute || attribute.version === undefined || attribute.version === previous[name]) continue
    const size = name === 'uv' || name === 'uv2' ? 2 : 3
    const kind = name === 'uv' ? 'uv' : name === 'uv2' ? 'uv2' : name
    if (!node.getVerticesData(kind)) continue
    node.updateVerticesData(kind, readAttribute(attribute, size), false, false)
    previous[name] = attribute.version
    if (name === 'position') positionsChanged = true
  }
  node.metadata.geometryVersions = previous
  if (positionsChanged) node.refreshBoundingInfo(true)
}

function materialHasRearView(material) {
  const materials = Array.isArray(material) ? material : [material]
  return materials.some(item => !!item?.uniforms?.rearView)
}

function copyGeometry(source, target, excludeRearMirrors = false) {
  const geometry = source.geometry
  const position = geometry?.attributes?.position
  if (!position) return false
  const data = new VertexData()
  data.positions = readAttribute(position, 3)
  data.normals = readAttribute(geometry.attributes.normal, 3)
  data.uvs = readAttribute(geometry.attributes.uv, 2)
  data.uvs2 = readAttribute(geometry.attributes.uv2, 2)
  data.colors = readAttribute(geometry.attributes.color, 3)
  const index = geometry.index?.array
  const indices = index ? Array.from(index) : Array.from({ length: position.count }, (_, i) => i)
  const finish = geometry.attributes.finish
  if (excludeRearMirrors && finish && index) {
    data.indices = []
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const surface = finish.getX ? finish.getX(indices[i + 2]) : finish.array[indices[i + 2] * finish.itemSize]
      if (surface !== 24 && surface !== 25) data.indices.push(indices[i], indices[i + 1], indices[i + 2])
    }
  } else {
    data.indices = indices
  }
  data.applyToMesh(target, true)
  return true
}

function createRearMirrorSurfaces(source, parent, scene, state) {
  const geometry = source.geometry
  const finish = geometry?.attributes?.finish
  const index = geometry?.index?.array
  const position = geometry?.attributes?.position
  if (!finish || !index || !position || !materialHasRearView(source.material)) return
  const normals = geometry.attributes.normal
  const uv = geometry.attributes.uv
  for (const surface of [24, 25]) {
    const indices = []
    for (let i = 0; i + 2 < index.length; i += 3) {
      const id = finish.getX ? finish.getX(index[i + 2]) : finish.array[index[i + 2] * finish.itemSize]
      if (id === surface) indices.push(index[i], index[i + 1], index[i + 2])
    }
    if (!indices.length) continue
    const mirror = new Mesh('strada-cockpit-rear-mirror-' + surface, scene)
    const data = new VertexData()
    data.positions = readAttribute(position, 3)
    data.normals = readAttribute(normals, 3)
    data.uvs = readAttribute(uv, 2)
    if (data.uvs && position) {
      const local = readAttribute(position, 3)
      for (let i = 0; i < position.count; i++) {
        const pX = data.uvs[i * 2] - 0.5
        const pY = data.uvs[i * 2 + 1] - 0.5
        const left = local[i * 3] < 0
        const wing = surface === 25
        const centerX = wing ? (left ? 0.707 : 0.293) : 0.5
        const centerY = wing ? 0.486 : 0.501
        const scaleX = wing ? 0.44 : 0.853
        const scaleY = wing ? 0.77 : 0.795
        const curvature = 1 + (pX * pX + pY * pY) * (wing ? 0.128 : 0.055)
        data.uvs[i * 2] = centerX - pX * scaleX * curvature
        data.uvs[i * 2 + 1] = centerY + pY * scaleY * curvature
      }
    }
    data.indices = indices
    data.applyToMesh(mirror, false)
    mirror.parent = parent
    mirror.isPickable = false
    mirror.metadata = { kind: 'strada-cockpit-mirror-surface', surface }
    const key = 'rear-mirror-' + surface
    let material = state.materials.get(key)
    if (!material) {
      material = new StandardMaterial('strada-cockpit-rear-mirror-' + surface, scene)
      material.diffuseTexture = scene.metadata?.stradaRearViewTexture || null
      material.emissiveColor = new Color3(0, 0, 0)
      material.disableLighting = true
      material.backFaceCulling = false
      material.specularColor = new Color3(0, 0, 0)
      state.materials.set(key, material)
    }
    mirror.material = material
  }
}

function makeWaterMaterial(source, scene, state) {
  const key = 'strada-native-lake-water'
  let material = state.materials.get(key)
  if (material) return material
  material = new StandardMaterial(key, scene)
  material.diffuseColor = new Color3(0.035, 0.19, 0.23)
  material.emissiveColor = new Color3(0.002, 0.009, 0.012)
  material.specularColor = new Color3(0.78, 0.86, 0.9)
  material.specularPower = 112
  material.backFaceCulling = false
  material.disableDepthWrite = false
  const waves = uniformTexture(source, ['onda'])
  material.bumpTexture = makeTexture(waves, scene, state.textures)
  if (material.bumpTexture) material.bumpTexture.level = 0.34
  state.materials.set(key, material)
  return material
}

function makeMeshMaterial(source, scene, state) {
  if (!Array.isArray(source)) return makeMaterial(source, scene, state.materials, state.textures)
  if (state.materials.has(source)) return state.materials.get(source)
  const multi = new MultiMaterial('strada-world-multi-material', scene)
  multi.subMaterials = source.map(material => makeMaterial(material, scene, state.materials, state.textures))
  state.materials.set(source, multi)
  return multi
}

function applyMaterialGroups(source, mesh) {
  const groups = source.geometry?.groups || []
  const materials = Array.isArray(source.material) ? source.material : null
  if (!materials || !groups.length) return
  mesh.subMeshes = []
  for (const group of groups) {
    const materialIndex = Math.min(Math.max(0, group.materialIndex || 0), materials.length - 1)
    new SubMesh(materialIndex, 0, source.geometry.attributes.position.count, group.start, group.count, mesh)
  }
}

function instanceCapacity(source) {
  const attribute = source.instanceMatrix
  return Math.max(0, attribute?.count ?? Math.floor((attribute?.array?.length || 0) / 16) ?? source.count ?? 0)
}

function syncInstanceBuffers(source, node) {
  const capacity = instanceCapacity(source)
  const sourceMatrices = source.instanceMatrix?.array
  if (!capacity || !sourceMatrices || sourceMatrices.length < capacity * 16) return
  const metadata = node.metadata || (node.metadata = {})
  let matrices = metadata.instanceMatrices
  if (!matrices || matrices.length !== capacity * 16) {
    matrices = new Float32Array(capacity * 16)
    metadata.instanceMatrices = matrices
    metadata.instanceCapacity = capacity
    metadata.instanceMatrixVersion = undefined
    node.thinInstanceSetBuffer('matrix', matrices, 16, true)
  }
  const matrixVersion = source.instanceMatrix?.version
  if (matrixVersion === undefined || matrixVersion !== metadata.instanceMatrixVersion) {
    const activeCount = Math.min(source.count || 0, capacity)
    matrices.fill(0)
    matrices.set(sourceMatrices.subarray(0, activeCount * 16), 0)
    if (metadata.instanceMatrixVersion !== undefined) node.thinInstanceBufferUpdated('matrix')
    metadata.instanceMatrixVersion = matrixVersion
  }
  const activeCount = Math.min(source.count || 0, capacity)
  if (metadata.instanceCount !== activeCount) {
    node.thinInstanceCount = activeCount
    metadata.instanceCount = activeCount
  }

  const instanceColor = source.instanceColor
  if (instanceColor?.array) {
    const colorCapacity = Math.min(capacity, Math.floor(instanceColor.array.length / 3))
    let colors = metadata.instanceColors
    if (!colors || colors.length !== colorCapacity * 4) {
      colors = new Float32Array(colorCapacity * 4)
      metadata.instanceColors = colors
      metadata.instanceColorVersion = undefined
      node.thinInstanceSetBuffer('color', colors, 4, true)
    }
    const colorVersion = instanceColor.version
    if (colorVersion === undefined || colorVersion !== metadata.instanceColorVersion) {
      for (let i = 0; i < colorCapacity; i++) {
        colors[i * 4] = instanceColor.array[i * 3]
        colors[i * 4 + 1] = instanceColor.array[i * 3 + 1]
        colors[i * 4 + 2] = instanceColor.array[i * 3 + 2]
        colors[i * 4 + 3] = 1
      }
      if (metadata.instanceColorVersion !== undefined) node.thinInstanceBufferUpdated('color')
      metadata.instanceColorVersion = colorVersion
    }
  }
}

function buildNode(source, scene, parent, state) {
  const node = source.isMesh || source.isSkinnedMesh || source.isInstancedMesh
    ? new Mesh(source.name || 'strada-world-mesh', scene)
    : new TransformNode(source.name || 'strada-world-node', scene)
  node.parent = parent
  copyTransform(node, source)
  if (source.isMesh || source.isSkinnedMesh || source.isInstancedMesh) {
    const hasRearMirror = materialHasRearView(source.material)
    if (copyGeometry(source, node, hasRearMirror)) {
      const waterSurface = (source.name || '').startsWith('Lago /')
      node.material = waterSurface
        ? makeWaterMaterial(source.material, scene, state)
        : makeMeshMaterial(source.material, scene, state)
      applyMaterialGroups(source, node)
      if (node.material && (source.instanceColor || source.geometry?.attributes?.color)) {
        for (const material of (node.material.subMaterials || [node.material])) {
          if (material) material.useVertexColors = true
        }
      }
      node.isPickable = false
      node.receiveShadows = true
      node.metadata = { sourceName: source.name || '', sourceType: source.type || 'Mesh', waterSurface, geometryVersions: captureGeometryVersions(source.geometry) }
      if (hasRearMirror) createRearMirrorSurfaces(source, node, scene, state)
      if (source.isInstancedMesh) syncInstanceBuffers(source, node)
    }
  }
  state.nodes.set(source, node)
  for (const child of source.children || []) buildNode(child, scene, node, state)
  return node
}

function topology(source, out = []) {
  out.push(source.uuid || source.id || source.name || source.type || 'node', source.children?.length || 0, source.geometry?.uuid || '', source.geometry?.attributes?.position?.count || 0, source.instanceMatrix?.count || 0)
  for (const child of source.children || []) topology(child, out)
  return out.join('|')
}

export function createBabylonWorldMirror(scene, source, name = 'world') {
  if (!scene || !source) throw new TypeError('A Babylon scene and source root are required')
  const root = new TransformNode('strada-world-' + name, scene)
  const state = { nodes: new Map(), materials: new Map(), textures: new Map(), signature: '', frame: 0 }
  const signature = topology(source)
  if (source.isMesh || source.isSkinnedMesh || source.isInstancedMesh) buildNode(source, scene, root, state)
  else for (const child of source.children || []) buildNode(child, scene, root, state)
  if (!(source.isMesh || source.isSkinnedMesh || source.isInstancedMesh)) copyTransform(root, source)
  state.signature = signature
  root.metadata = { kind: 'strada-world-mirror', source, state }
  return root
}

export function syncBabylonWorldMirror(root, source) {
  if (!root || !source || root.isDisposed()) return false
  const state = root.metadata.state
  state.frame = (state.frame || 0) + 1
  const signature = state.frame % 30 === 0 ? topology(source) : state.signature
  const topologyChanged = signature !== state.signature
  if (topologyChanged) {
    const scene = root.getScene()
    for (const child of [...root.getChildren()]) child.dispose(false, false)
    state.nodes.clear()
    if (source.isMesh || source.isSkinnedMesh || source.isInstancedMesh) buildNode(source, scene, root, state)
    else for (const child of source.children || []) buildNode(child, scene, root, state)
    state.signature = signature
  }
  if (!(source.isMesh || source.isSkinnedMesh || source.isInstancedMesh)) copyTransform(root, source)
  for (const [object, node] of state.nodes) {
    copyTransform(node, object)
    if (object.geometry?.attributes?.position && node.metadata?.geometryVersions) syncDynamicGeometry(object, node)
    if (object.material) {
      const sources = Array.isArray(object.material) ? object.material : [object.material]
      const targets = Array.isArray(node.material?.subMaterials) ? node.material.subMaterials : [node.material]
      for (let i = 0; i < sources.length; i++) syncMaterialProperties(sources[i], targets[i])
    }
    if (object.isInstancedMesh) syncInstanceBuffers(object, node)
  }
  return topologyChanged
}

export function disposeBabylonWorldMirror(root) {
  if (!root || root.isDisposed()) return
  const state = root.metadata?.state
  for (const material of state?.materials?.values?.() || []) material.dispose(false, false)
  for (const texture of state?.textures?.values?.() || []) texture.dispose()
  root.dispose(false, false)
}
