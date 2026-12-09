import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { stem } from '../lib/format'

// The sky is drawn from the workspace itself: one galaxy per collection, one
// star per document, sized by how many passages that document was cut into.
// Background dust is atmosphere only and carries no data.

const PALETTE = ['#648BFF', '#9B7BFF', '#5CE1E6', '#D6B98C']

function seeded(seed) {
  let s = seed * 9301 + 49297
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

const vertex = /* glsl */ `
  attribute float size;
  attribute vec3 tint;
  attribute float phase;
  uniform float uTime;
  uniform float uPixel;
  varying vec3 vTint;
  varying float vTwinkle;
  void main() {
    vTint = tint;
    vTwinkle = 0.75 + 0.25 * sin(uTime * 1.3 + phase * 6.2831);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * uPixel * (300.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`

const fragment = /* glsl */ `
  varying vec3 vTint;
  varying float vTwinkle;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float core = smoothstep(0.5, 0.0, d);
    float glow = pow(core, 2.6);
    gl_FragColor = vec4(vTint * (0.55 + glow * 1.2), glow * vTwinkle);
  }
`

function pointsMaterial(pixel) {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { uTime: { value: 0 }, uPixel: { value: pixel } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

export default function Universe({ sources, documents, onHover, warp }) {
  const host = useRef(null)
  const labels = useRef(null)
  const warpRef = useRef(warp)
  const [ready, setReady] = useState(false)
  useEffect(() => { warpRef.current = warp }, [warp])

  useEffect(() => {
    const el = host.current
    if (!el) return undefined
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pixel = Math.min(window.devicePixelRatio || 1, 2)

    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(pixel)
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400)
    camera.position.set(0, 8, 40)
    camera.lookAt(0, 0, 0)

    const world = new THREE.Group()
    world.rotation.x = 0.42
    scene.add(world)

    // Atmosphere
    const DUST = window.innerWidth < 700 ? 1800 : 4200
    const dustGeo = new THREE.BufferGeometry()
    const dp = new Float32Array(DUST * 3)
    const ds = new Float32Array(DUST)
    const dc = new Float32Array(DUST * 3)
    const dph = new Float32Array(DUST)
    const rand = seeded(7)
    const cool = new THREE.Color('#9299A8')
    for (let i = 0; i < DUST; i += 1) {
      const r = 18 + rand() * 120
      const t = rand() * Math.PI * 2
      const y = (rand() - 0.5) * 70 * (1 - Math.min(r / 140, 0.7))
      dp.set([Math.cos(t) * r, y, Math.sin(t) * r], i * 3)
      ds[i] = 0.25 + rand() * 0.6
      const c = cool.clone().lerp(new THREE.Color(PALETTE[i % 3]), rand() * 0.35)
      dc.set([c.r * 0.6, c.g * 0.6, c.b * 0.6], i * 3)
      dph[i] = rand()
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3))
    dustGeo.setAttribute('size', new THREE.BufferAttribute(ds, 1))
    dustGeo.setAttribute('tint', new THREE.BufferAttribute(dc, 3))
    dustGeo.setAttribute('phase', new THREE.BufferAttribute(dph, 1))
    const dustMat = pointsMaterial(pixel)
    const dust = new THREE.Points(dustGeo, dustMat)
    scene.add(dust)

    // Data: collections and documents
    const galaxies = sources.map((source, index) => {
      const angle = (index / Math.max(sources.length, 1)) * Math.PI * 2 + 0.6
      const radius = sources.length === 1 ? 0 : 12 + (index % 2) * 2.5
      return {
        source,
        color: new THREE.Color(PALETTE[index % PALETTE.length]),
        center: new THREE.Vector3(Math.cos(angle) * radius, (index % 2 ? 1.5 : -1.5), Math.sin(angle) * radius),
      }
    })

    const stars = []
    galaxies.forEach((g) => {
      const docs = documents.filter((d) => d.source_id === g.source.id)
      const r = seeded(g.source.id * 13 + 3)
      docs.forEach((doc, j) => {
        const arm = j % 2
        const dist = 2.4 + j * 1.15 + r() * 0.8
        const theta = arm * Math.PI + dist * 0.55 + r() * 0.3
        stars.push({
          doc,
          galaxy: g,
          position: new THREE.Vector3(
            g.center.x + Math.cos(theta) * dist,
            g.center.y + (r() - 0.5) * 1.2,
            g.center.z + Math.sin(theta) * dist,
          ),
          size: 2.2 + Math.sqrt(Math.max(doc.chunks || 0, 0)) * 0.55,
        })
      })
    })

    const coreCount = galaxies.length
    const starGeo = new THREE.BufferGeometry()
    const total = stars.length + coreCount
    const sp = new Float32Array(total * 3)
    const ss = new Float32Array(total)
    const sc = new Float32Array(total * 3)
    const sph = new Float32Array(total)
    galaxies.forEach((g, i) => {
      sp.set(g.center.toArray(), i * 3)
      ss[i] = g.source.connected ? 7 : 4
      const c = g.color.clone().multiplyScalar(g.source.connected ? 1 : 0.35)
      sc.set([c.r, c.g, c.b], i * 3)
      sph[i] = i / 7
    })
    stars.forEach((s, k) => {
      const i = k + coreCount
      sp.set(s.position.toArray(), i * 3)
      ss[i] = s.size
      const c = s.doc.status === 'ready' ? new THREE.Color('#F4F3EF').lerp(s.galaxy.color, 0.45) : s.galaxy.color.clone().multiplyScalar(0.5)
      sc.set([c.r, c.g, c.b], i * 3)
      sph[i] = (k * 0.37) % 1
    })
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3))
    starGeo.setAttribute('size', new THREE.BufferAttribute(ss, 1))
    starGeo.setAttribute('tint', new THREE.BufferAttribute(sc, 3))
    starGeo.setAttribute('phase', new THREE.BufferAttribute(sph, 1))
    const starMat = pointsMaterial(pixel)
    const starPoints = new THREE.Points(starGeo, starMat)
    world.add(starPoints)

    // One mote per real passage, orbiting its document.
    const motes = []
    stars.forEach((s, k) => {
      const r = seeded(s.doc.id * 31 + 5)
      const n = Math.min(s.doc.status === 'ready' ? s.doc.chunks || 0 : 0, 600)
      const spread = 0.7 + Math.sqrt(n) * 0.16
      for (let i = 0; i < n; i += 1) {
        const a = r() * Math.PI * 2
        const b = (r() - 0.5) * Math.PI
        const d = spread * (0.35 + r() * 0.65)
        motes.push({ k, x: Math.cos(a) * Math.cos(b) * d, y: Math.sin(b) * d * 0.5, z: Math.sin(a) * Math.cos(b) * d, p: r() })
      }
    })
    const moteGeo = new THREE.BufferGeometry()
    const mp = new Float32Array(motes.length * 3)
    const ms = new Float32Array(motes.length)
    const mc = new Float32Array(motes.length * 3)
    const mph = new Float32Array(motes.length)
    motes.forEach((m, i) => {
      const s = stars[m.k]
      mp.set([s.position.x + m.x, s.position.y + m.y, s.position.z + m.z], i * 3)
      ms[i] = 0.55 + m.p * 0.5
      const c = s.galaxy.color.clone().lerp(new THREE.Color('#F4F3EF'), m.p * 0.4)
      mc.set([c.r * 0.8, c.g * 0.8, c.b * 0.8], i * 3)
      mph[i] = m.p
    })
    moteGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3))
    moteGeo.setAttribute('size', new THREE.BufferAttribute(ms, 1))
    moteGeo.setAttribute('tint', new THREE.BufferAttribute(mc, 3))
    moteGeo.setAttribute('phase', new THREE.BufferAttribute(mph, 1))
    const moteMat = pointsMaterial(pixel)
    const moteGroup = new THREE.Group()
    moteGroup.add(new THREE.Points(moteGeo, moteMat))
    world.add(moteGroup)

    // Threads from each document to its collection
    const linePos = []
    stars.forEach((s) => linePos.push(...s.galaxy.center.toArray(), ...s.position.toArray()))
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3))
    const lineMat = new THREE.LineBasicMaterial({ color: '#648BFF', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false })
    world.add(new THREE.LineSegments(lineGeo, lineMat))

    // Orbit rings around each collection
    const ringMat = new THREE.LineBasicMaterial({ color: '#F4F3EF', transparent: true, opacity: 0.06 })
    const rings = galaxies.map((g) => {
      const n = documents.filter((d) => d.source_id === g.source.id).length
      const radius = 2.6 + Math.max(n, 1) * 1.15
      const pts = []
      for (let a = 0; a <= 96; a += 1) pts.push(new THREE.Vector3(Math.cos((a / 96) * Math.PI * 2) * radius, 0, Math.sin((a / 96) * Math.PI * 2) * radius))
      const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), ringMat)
      ring.position.copy(g.center)
      world.add(ring)
      return ring
    })

    // Labels (DOM, projected each frame)
    const labelHost = labels.current
    const labelEls = galaxies.map((g) => {
      const node = document.createElement('div')
      node.className = 'u-label'
      node.innerHTML = `<strong></strong><span></span>`
      node.firstChild.textContent = g.source.name
      const docs = documents.filter((d) => d.source_id === g.source.id).length
      node.lastChild.textContent = g.source.connected ? `${docs} ${docs === 1 ? 'document' : 'documents'}` : 'disconnected'
      labelHost?.appendChild(node)
      return node
    })

    // Interaction
    const raycaster = new THREE.Raycaster()
    raycaster.params.Points.threshold = 0.9
    const pointer = new THREE.Vector2(9, 9)
    const target = { x: 0, y: 0 }
    let hovered = -1
    const onMove = (event) => {
      const rect = el.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      target.x = pointer.x
      target.y = pointer.y
    }
    const onLeave = () => {
      pointer.set(9, 9)
      target.x = 0
      target.y = 0
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    el.addEventListener('pointerleave', onLeave)

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.fov = w < 700 ? 72 : 55
      camera.updateProjectionMatrix()
      world.position.x = w > 1000 ? 9 : 0
      world.position.y = w > 1000 ? 2 : 15
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)

    let visible = true
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting })
    io.observe(el)

    let last = performance.now()
    let elapsed = 0
    let spin = 0
    let warpT = 0
    let frame = 0
    const tmp = new THREE.Vector3()

    const tick = () => {
      frame = requestAnimationFrame(tick)
      if (!visible || document.hidden) return
      const stamp = performance.now()
      const dt = Math.min((stamp - last) / 1000, 0.05)
      last = stamp
      elapsed += dt
      const t = elapsed
      starMat.uniforms.uTime.value = t
      dustMat.uniforms.uTime.value = t
      moteMat.uniforms.uTime.value = t

      if (!reduce) spin += dt * 0.035
      world.rotation.y = spin + target.x * 0.25
      world.rotation.x = 0.42 - target.y * 0.12
      dust.rotation.y = spin * 0.4

      if (warpRef.current) warpT = Math.min(warpT + dt * 1.6, 1)
      const ease = warpT * warpT * (3 - 2 * warpT)
      camera.position.z = 40 - ease * 34
      camera.position.y = 8 - ease * 7
      camera.fov = (el.clientWidth < 700 ? 72 : 55) + ease * 40
      camera.updateProjectionMatrix()
      camera.lookAt(0, 0, 0)

      rings.forEach((ring) => { ring.rotation.y = t * 0.05 })

      // hover
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObject(starPoints)[0]
      const index = hit ? hit.index - coreCount : -1
      if (index !== hovered) {
        hovered = index
        el.style.cursor = index >= 0 ? 'pointer' : ''
        onHover?.(index >= 0 ? { name: stem(stars[index].doc.name), collection: stars[index].galaxy.source.name, chunks: stars[index].doc.chunks, status: stars[index].doc.status } : null)
      }

      const w = el.clientWidth
      const h = el.clientHeight
      galaxies.forEach((g, i) => {
        tmp.copy(g.center).applyMatrix4(world.matrixWorld).project(camera)
        const node = labelEls[i]
        const show = tmp.z < 1 && warpT === 0
        node.style.opacity = show ? '1' : '0'
        node.style.transform = `translate(${Math.min((tmp.x * 0.5 + 0.5) * w, w - 170)}px, ${(-tmp.y * 0.5 + 0.5) * h}px)`
      })

      renderer.render(scene, camera)
    }
    tick()
    setReady(true)

    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      labelEls.forEach((n) => n.remove())
      ;[dustGeo, starGeo, lineGeo, moteGeo].forEach((g) => g.dispose())
      rings.forEach((r) => r.geometry.dispose())
      ;[dustMat, starMat, lineMat, ringMat, moteMat].forEach((m) => m.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [sources, documents, onHover])

  return (
    <div className={`universe ${ready ? 'is-ready' : ''}`} aria-hidden="true">
      <div ref={host} className="universe-canvas" />
      <div ref={labels} className="universe-labels" />
    </div>
  )
}
