import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'

const BabylonCore = { MeshBuilder, TransformNode, StandardMaterial, Color3, Vector3, Quaternion }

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
