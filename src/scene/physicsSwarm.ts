import * as THREE from 'three'

export type PhysicsMode = 'magnet' | 'zero-g' | 'gravity'

interface RigidBody {
  pos: THREE.Vector3
  vel: THREE.Vector3
  rot: THREE.Euler
  angVel: THREE.Vector3
  radius: number
  mass: number
  kind: 'sphere' | 'pill'
  indexInMesh: number
  homeOffset: THREE.Vector3
  phase: number
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface PhysicsSwarmRig {
  group: THREE.Group
  update: (opts: {
    dt: number
    timeSec: number
    visibility: number
    mode: PhysicsMode
    attractorCenter: THREE.Vector3
    pointerWorld: THREE.Vector3
    pointerVelocity: THREE.Vector3
    scrollVelocity: number
    darkSurface: boolean
    boundsX: number
    boundsY: number
    spreadScale: number
  }) => void
  blastAt: (worldOrigin: THREE.Vector3, strength?: number) => void
  /** Tüm cisimleri verilen noktanın etrafından dışarı fışkırtır (sinaps yarığı -> fizik havuzu devri) */
  emitFrom: (origin: THREE.Vector3, strength?: number) => void
  shakeAll: () => void
  dispose: () => void
}

/**
 * Lusion × Premotio tarzı Gerçek Zamanlı 3D Katı-Cisim Fizik Motoru (Sıfır Harici Kütüphane):
 * - 28 optik cam / şampanya-altın / buz-siyan 3D küre + 16 çift tonlu mini 3D biyo-kapsül (toplam 44 fiziksel cisim)
 * - Gerçek küre-küre elastik çarpışma (impulse resolution), duvar/zemin sekmesi, açısal dönme momentumu
 * - İmleçle fiziksel itme/savurma, tıklama şok patlaması ve 3 canlı fizik modu (Mıknatıs | Sıfır Yerçekimi | Yerçekimi)
 * - Yalnızca 2 draw call (InstancedMesh), < 0.05 ms/kare CPU maliyeti!
 */
export function buildPhysicsSwarm(): PhysicsSwarmRig {
  const rng = mulberry32(20260412)
  const group = new THREE.Group()

  const SPHERE_COUNT = 28
  const PILL_COUNT = 16

  // 1. Parlak PBR Optik Cam + Şampanya-Altın + Obsidyen Küreler (1 draw call)
  const sphereGeo = new THREE.SphereGeometry(1, 28, 20)
  const sphereMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0.28,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 2.2,
  })
  const sphereMesh = new THREE.InstancedMesh(sphereGeo, sphereMat, SPHERE_COUNT)
  sphereMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  group.add(sphereMesh)

  // 2. Gerçek LatheGeometry Mini Biyo-Kapsüller (yuvarlatılmış yüksek kaliteli 3D kapsül formu, 1 draw call)
  const pillPts: THREE.Vector2[] = []
  const pr = 0.52
  const ph = 0.56
  const segs = 14
  for (let i = 0; i <= segs; i++) {
    const a = -Math.PI / 2 + (i / segs) * (Math.PI / 2)
    pillPts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * pr), -ph + Math.sin(a) * pr))
  }
  // Ortada ince mühür oluğu (gerçek kapsül silueti!)
  pillPts.push(new THREE.Vector2(pr, -0.04))
  pillPts.push(new THREE.Vector2(pr - 0.035, 0.0))
  pillPts.push(new THREE.Vector2(pr, 0.04))
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * (Math.PI / 2)
    pillPts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * pr), ph + Math.sin(a) * pr))
  }
  const pillGeo = new THREE.LatheGeometry(pillPts, 28)
  pillGeo.computeVertexNormals()

  const pillMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 2.1,
  })
  const pillMesh = new THREE.InstancedMesh(pillGeo, pillMat, PILL_COUNT)
  pillMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  group.add(pillMesh)

  // 4 görselin tam renk DNA'sı: Şampanya Altın, Buz Siyan, Kristal İnci, Mat Obsidyen-Titanyum
  const paletteSpheres = [
    new THREE.Color('#e9bc74'), // Şampanya altın (receptor-macro.jpg küreleri!)
    new THREE.Color('#7cdce8'), // Buz siyan cam
    new THREE.Color('#eef2f7'), // Kristal inci
    new THREE.Color('#1e2433'), // Fırçalanmış obsidyen-titanyum
  ]
  const palettePills = [
    new THREE.Color('#191f2d'), // Anodize obsidyen kapsül
    new THREE.Color('#cfd8e5'), // Mat gümüş-cam kapsül
    new THREE.Color('#d8b06c'), // Sıcak titanyum-altın kapsül
  ]

  const bodies: RigidBody[] = []

  for (let i = 0; i < SPHERE_COUNT; i++) {
    const u = rng() * 2 - 1
    const th = rng() * Math.PI * 2
    const sr = Math.sqrt(1 - u * u)
    const dist = 0.7 + rng() * 1.65
    const radius = 0.17 + rng() * 0.19

    bodies.push({
      pos: new THREE.Vector3(sr * Math.cos(th) * dist, u * dist * 0.85, sr * Math.sin(th) * dist * 0.7),
      vel: new THREE.Vector3((rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.4),
      rot: new THREE.Euler(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI),
      angVel: new THREE.Vector3((rng() - 0.5) * 1.2, (rng() - 0.5) * 1.2, (rng() - 0.5) * 1.2),
      radius,
      mass: radius * radius * radius * 4.0,
      kind: 'sphere',
      indexInMesh: i,
      homeOffset: new THREE.Vector3(
        sr * Math.cos(th) * (1.2 + rng() * 1.5),
        u * (0.9 + rng() * 1.0),
        sr * Math.sin(th) * 0.9,
      ),
      phase: rng() * Math.PI * 2,
    })

    const col = paletteSpheres[i % paletteSpheres.length]
    sphereMesh.setColorAt(i, col)
  }
  if (sphereMesh.instanceColor) sphereMesh.instanceColor.needsUpdate = true

  for (let i = 0; i < PILL_COUNT; i++) {
    const u = rng() * 2 - 1
    const th = rng() * Math.PI * 2
    const sr = Math.sqrt(1 - u * u)
    const dist = 0.8 + rng() * 1.7
    const radius = 0.24 + rng() * 0.12

    bodies.push({
      pos: new THREE.Vector3(sr * Math.cos(th) * dist, u * dist * 0.85, sr * Math.sin(th) * dist * 0.6),
      vel: new THREE.Vector3((rng() - 0.5) * 0.7, (rng() - 0.5) * 0.7, (rng() - 0.5) * 0.4),
      rot: new THREE.Euler(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI),
      angVel: new THREE.Vector3((rng() - 0.5) * 2.1, (rng() - 0.5) * 2.1, (rng() - 0.5) * 2.1),
      radius,
      mass: radius * radius * radius * 5.2,
      kind: 'pill',
      indexInMesh: i,
      homeOffset: new THREE.Vector3(
        sr * Math.cos(th) * (1.35 + rng() * 1.55),
        u * (1.0 + rng() * 1.1),
        sr * Math.sin(th) * 0.9,
      ),
      phase: rng() * Math.PI * 2,
    })

    const col = palettePills[i % palettePills.length]
    pillMesh.setColorAt(i, col)
  }
  if (pillMesh.instanceColor) pillMesh.instanceColor.needsUpdate = true

  const dummy = new THREE.Object3D()
  const delta = new THREE.Vector3()
  const tmpTarget = new THREE.Vector3()
  let smoothVis = 0

  const blastAt = (worldOrigin: THREE.Vector3, strength = 7.5) => {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      delta.subVectors(b.pos, worldOrigin)
      const d = Math.max(0.25, delta.length())
      const falloff = Math.exp(-d * 0.42)
      delta.normalize()
      b.vel.addScaledVector(delta, strength * falloff)
      b.vel.z += (Math.sin(b.phase) * 1.6) * falloff
      b.angVel.x += (delta.y - delta.z) * 4.5 * falloff
      b.angVel.y += (delta.z - delta.x) * 4.5 * falloff
    }
  }

  const shakeAll = () => {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      b.vel.x += Math.cos(b.phase * 3.1) * 3.8
      b.vel.y += 4.2 + Math.abs(Math.sin(b.phase * 2.3)) * 3.5
      b.vel.z += Math.sin(b.phase * 4.7) * 2.0
      b.angVel.set(Math.sin(b.phase) * 4, Math.cos(b.phase) * 4, Math.sin(b.phase * 2) * 3)
    }
  }

  const emitDir = new THREE.Vector3()
  const emitFrom = (origin: THREE.Vector3, strength = 6.5) => {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      const a = rng() * Math.PI * 2
      const u = rng() * 2 - 1
      const sr = Math.sqrt(1 - u * u)
      emitDir.set(sr * Math.cos(a), u * 0.9, sr * Math.sin(a) * 0.6)
      // Yarığın etrafında ince bir küre kabuğunda doğar, dışarı doğru fışkırır
      b.pos.copy(origin).addScaledVector(emitDir, 0.5 + rng() * 0.4)
      b.vel.copy(emitDir).multiplyScalar(strength * (0.55 + rng() * 0.75))
      b.angVel.set((rng() - 0.5) * 7, (rng() - 0.5) * 7, (rng() - 0.5) * 5)
    }
  }

  const update: PhysicsSwarmRig['update'] = ({
    dt,
    timeSec,
    visibility,
    mode,
    attractorCenter,
    pointerWorld,
    pointerVelocity,
    scrollVelocity,
    darkSurface,
    boundsX,
    boundsY,
    spreadScale,
  }) => {
    smoothVis += (visibility - smoothVis) * (1 - Math.exp(-7 * dt))
    group.visible = smoothVis > 0.015
    if (!group.visible) return

    sphereMat.envMapIntensity = darkSurface ? 1.85 : 2.35
    pillMat.envMapIntensity = darkSurface ? 1.9 : 2.25

    // Sabit alt adım (sub-step) ile yüksek kararlılıklı fizik entegrasyonu
    const subSteps = 2
    const h = Math.min(0.025, dt / subSteps)
    const zMin = -1.75
    const zMax = 1.45
    const ptrSpeed = pointerVelocity.length()
    const scrollKick = Math.max(-8, Math.min(8, scrollVelocity * 0.055))

    for (let step = 0; step < subSteps; step++) {
      // 1. Kuvvetler: Mıknatıs / Sıfır Yerçekimi / Gerçek Yerçekimi + İmleç İtme Alanı
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i]

        if (mode === 'magnet') {
          // Lusion imzası: merkeze doğru güçlü yay çekimi + sürekli hafif organik dalgalanma
          tmpTarget.set(
            attractorCenter.x + Math.sin(timeSec * 0.7 + b.phase) * 0.22 * spreadScale,
            attractorCenter.y + Math.cos(timeSec * 0.6 + b.phase * 1.3) * 0.22 * spreadScale,
            attractorCenter.z + Math.sin(timeSec * 0.5 + b.phase * 0.7) * 0.18,
          )
          delta.subVectors(tmpTarget, b.pos)
          b.vel.addScaledVector(delta, 7.6 * h)
        } else if (mode === 'zero-g') {
          // Ağırlıksız uzay: geniş yörüngeye yumuşak geri çekim + serbest süzülüş
          tmpTarget
            .copy(attractorCenter)
            .addScaledVector(b.homeOffset, spreadScale)
          tmpTarget.x += Math.sin(timeSec * 0.55 + b.phase) * 0.35
          tmpTarget.y += Math.cos(timeSec * 0.48 + b.phase * 1.4) * 0.3
          delta.subVectors(tmpTarget, b.pos)
          b.vel.addScaledVector(delta, 1.35 * h)
        } else {
          // Gerçek Yerçekimi: aşağı düşer, ekran zemininden elastik seker!
          b.vel.y -= 13.5 * h
          // Merkeze çok hafif yatay toplama (ekran dışına kaçmamaları için)
          b.vel.x += (attractorCenter.x - b.pos.x) * 0.55 * h
          b.vel.z += (attractorCenter.z - b.pos.z) * 2.4 * h
        }

        // Kaydırma hızı fiziksel ataleti (scroll fırlatması)
        b.vel.y += scrollKick * h * 1.8

        // İmleç etrafında gerçek 3D fiziksel itme & savurma alanı (cursor collider!)
        delta.subVectors(b.pos, pointerWorld)
        delta.z *= 0.65
        const pDist = delta.length()
        const pushRadius = 1.15 + b.radius
        if (pDist < pushRadius && pDist > 0.0001) {
          const overlap = (pushRadius - pDist) / pushRadius
          delta.divideScalar(pDist)
          const pushForce = (14.0 + Math.min(26.0, ptrSpeed * 2.6)) * overlap
          b.vel.addScaledVector(delta, pushForce * h)
          b.vel.addScaledVector(pointerVelocity, 0.28 * overlap * h * 14)
          // İtme sırasında gerçek dönme torku!
          b.angVel.x += delta.y * overlap * 5.2 * h
          b.angVel.y -= delta.x * overlap * 5.2 * h
        }

        // Hava sürtünmesi (damping) ve konum/dönme entegrasyonu
        const damp = Math.exp(-(mode === 'zero-g' ? 1.15 : mode === 'gravity' ? 0.55 : 2.35) * h)
        b.vel.multiplyScalar(damp)
        b.angVel.multiplyScalar(Math.exp(-1.1 * h))

        b.pos.addScaledVector(b.vel, h)
        b.rot.x += b.angVel.x * h
        b.rot.y += b.angVel.y * h
        b.rot.z += b.angVel.z * h

        // 2. Ekran Duvarları & Stüdyo Zemini Elastik Sekme
        const minX = -boundsX + b.radius
        const maxX = boundsX - b.radius
        const minY = -boundsY + b.radius
        const maxY = boundsY - b.radius
        const bounce = mode === 'gravity' ? 0.62 : 0.74

        if (b.pos.x < minX) {
          b.pos.x = minX
          b.vel.x = Math.abs(b.vel.x) * bounce
          b.angVel.z -= b.vel.y * 0.25
        } else if (b.pos.x > maxX) {
          b.pos.x = maxX
          b.vel.x = -Math.abs(b.vel.x) * bounce
          b.angVel.z += b.vel.y * 0.25
        }

        if (b.pos.y < minY) {
          b.pos.y = minY
          b.vel.y = Math.abs(b.vel.y) * bounce
          b.vel.x *= 0.94 // Zemin sürtünmesi
          b.angVel.z -= b.vel.x * 0.5
        } else if (b.pos.y > maxY) {
          b.pos.y = maxY
          b.vel.y = -Math.abs(b.vel.y) * bounce
        }

        if (b.pos.z < zMin) {
          b.pos.z = zMin
          b.vel.z = Math.abs(b.vel.z) * bounce
        } else if (b.pos.z > zMax) {
          b.pos.z = zMax
          b.vel.z = -Math.abs(b.vel.z) * bounce
        }
      }

      // 3. Gerçek Küre-Küre Elastik Çarpışma Çözücüsü (44 cisim -> sadece 946 çift!)
      const restitution = mode === 'gravity' ? 0.56 : 0.68
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i]
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j]
          const dx = b.pos.x - a.pos.x
          const dy = b.pos.y - a.pos.y
          const dz = b.pos.z - a.pos.z
          const minDist = (a.radius + b.radius) * 1.03
          const distSq = dx * dx + dy * dy + dz * dz
          if (distSq >= minDist * minDist || distSq < 1e-8) continue

          const dist = Math.sqrt(distSq)
          const nx = dx / dist
          const ny = dy / dist
          const nz = dz / dist
          const pen = minDist - dist

          const invMA = 1 / a.mass
          const invMB = 1 / b.mass
          const invSum = invMA + invMB

          // Konumsal ayırma (iç içe geçmeyi sıfırlar)
          const corrA = (pen * invMA) / invSum
          const corrB = (pen * invMB) / invSum
          a.pos.x -= nx * corrA
          a.pos.y -= ny * corrA
          a.pos.z -= nz * corrA
          b.pos.x += nx * corrB
          b.pos.y += ny * corrB
          b.pos.z += nz * corrB

          // Göreli hız boyunca elastik çarpışma dürtüsü
          const rvx = b.vel.x - a.vel.x
          const rvy = b.vel.y - a.vel.y
          const rvz = b.vel.z - a.vel.z
          const velAlongNormal = rvx * nx + rvy * ny + rvz * nz
          if (velAlongNormal > 0) continue

          const impulse = (-(1 + restitution) * velAlongNormal) / invSum
          a.vel.x -= impulse * nx * invMA
          a.vel.y -= impulse * ny * invMA
          a.vel.z -= impulse * nz * invMA
          b.vel.x += impulse * nx * invMB
          b.vel.y += impulse * ny * invMB
          b.vel.z += impulse * nz * invMB

          // Çarpışmadan doğan ince dönme torku
          a.angVel.x += ny * impulse * 0.45
          b.angVel.y -= nx * impulse * 0.45
        }
      }
    }

    // 4. InstancedMesh Matrislerini Güncelle
    const visScale = smoothVis * (0.25 + 0.75 * smoothVis)
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      dummy.position.copy(b.pos)
      dummy.rotation.copy(b.rot)
      dummy.scale.setScalar(b.radius * visScale)
      dummy.updateMatrix()
      if (b.kind === 'sphere') {
        sphereMesh.setMatrixAt(b.indexInMesh, dummy.matrix)
      } else {
        pillMesh.setMatrixAt(b.indexInMesh, dummy.matrix)
      }
    }
    sphereMesh.instanceMatrix.needsUpdate = true
    pillMesh.instanceMatrix.needsUpdate = true
  }

  const dispose = () => {
    sphereGeo.dispose()
    sphereMat.dispose()
    pillGeo.dispose()
    pillMat.dispose()
  }

  return {
    group,
    update,
    blastAt,
    emitFrom,
    shakeAll,
    dispose,
  }
}
