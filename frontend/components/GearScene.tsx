import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger'
import { GearSpec, armWindows, gearRadii, gearTrain, polar, toothOutline } from '@/lib/gear'

type Props = {
  /** 回答を作っている間は true。歯車が速く回る */
  busy: boolean
}

const MODULE = 0.07
const SPECS: GearSpec[] = [
  { teeth: 30, module: MODULE, arms: 5 },
  { teeth: 20, module: MODULE, arms: 5 },
  { teeth: 15, module: MODULE, arms: 5 },
]
const ANGLES = [THREE.MathUtils.degToRad(-28), THREE.MathUtils.degToRad(48)]
const THICKNESS = 0.12

/** カメラを置く向き（見る点からカメラへ）。斜め上から見下ろす */
const VIEW_DIR = new THREE.Vector3(0, 4.4, 3.7).normalize()
/** キャンバスの端までの余白。1 より小さいほど余白が広い（マウスで傾けても切れないように） */
const FIT_MARGIN = 0.84
const LIGHT_POS = new THREE.Vector3(-2.5, 5, 2)

/** 歯車と、その影が床に落ちる範囲の点（カメラの画角に収める対象） */
function framingPoints(): THREE.Vector3[] {
  const pts: THREE.Vector3[] = []
  const toLight = LIGHT_POS.clone().normalize()
  for (const p of gearTrain(0, SPECS, ANGLES)) {
    const r = gearRadii(p.spec).tip + 0.02
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2
      const x = p.center[0] + r * Math.cos(a)
      const z = -(p.center[1] + r * Math.sin(a))
      const top = new THREE.Vector3(x, THICKNESS * 2 + 0.02, z)
      pts.push(new THREE.Vector3(x, 0, z), top)
      // 影の先端（上面の点を光と逆向きに床まで伸ばした所）
      pts.push(top.clone().addScaledVector(toLight, -top.y / toLight.y))
    }
  }
  return pts
}

/** どの縦横比でも、歯車と影がキャンバスの中に収まる距離にカメラを置く */
function fitCamera(camera: THREE.PerspectiveCamera, points: THREE.Vector3[]) {
  const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3())
  center.y = 0
  const forward = VIEW_DIR.clone().negate()
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
  const up = new THREE.Vector3().crossVectors(right, forward)
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * FIT_MARGIN
  const tanH = tanV * camera.aspect
  let dist = 0
  for (const p of points) {
    const q = p.clone().sub(center)
    const toward = q.dot(VIEW_DIR) // カメラに近い向きが正
    dist = Math.max(dist, toward + Math.abs(q.dot(right)) / tanH, toward + Math.abs(q.dot(up)) / tanV)
  }
  camera.position.copy(center).addScaledVector(VIEW_DIR, dist)
  camera.lookAt(center)
  camera.near = Math.max(0.05, dist * 0.2)
  camera.far = dist * 4
  camera.updateProjectionMatrix()
}

function buildGearGeometry(spec: GearSpec): THREE.BufferGeometry {
  const outline = toothOutline(spec)
  const shape = new THREE.Shape()
  shape.moveTo(outline[0][0], outline[0][1])
  for (let i = 1; i < outline.length; i++) shape.lineTo(outline[i][0], outline[i][1])
  shape.closePath()

  for (const w of armWindows(spec)) {
    const hole = new THREE.Path()
    const start = polar(w.inner, w.a0In)
    hole.moveTo(start[0], start[1])
    hole.absarc(0, 0, w.inner, w.a0In, w.a1In, false)
    const outerEnd = polar(w.outer, w.a1Out)
    hole.lineTo(outerEnd[0], outerEnd[1])
    hole.absarc(0, 0, w.outer, w.a1Out, w.a0Out, true)
    hole.closePath()
    shape.holes.push(hole)
  }
  const { bore } = gearRadii(spec)
  const boreHole = new THREE.Path()
  boreHole.absarc(0, 0, bore, 0, Math.PI * 2, true)
  shape.holes.push(boreHole)

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: THICKNESS,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 16,
  })
  // 平らに寝かせる（Y が上）
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

function buildGear(spec: GearSpec, material: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const body = new THREE.Mesh(buildGearGeometry(spec), material)
  body.position.y = 0.06
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)

  const { hub, bore } = gearRadii(spec)
  const hubGeometry = new THREE.CylinderGeometry(hub, hub, THICKNESS * 2, 48, 1, true)
  const hubMesh = new THREE.Mesh(hubGeometry, material)
  hubMesh.position.y = THICKNESS
  hubMesh.castShadow = true
  group.add(hubMesh)
  const cap = new THREE.Mesh(new THREE.RingGeometry(bore, hub, 48), material)
  cap.rotation.x = -Math.PI / 2
  cap.position.y = THICKNESS * 2
  group.add(cap)
  return group
}

export default function GearScene({ busy }: Props) {
  const mountRef = useRef<HTMLDivElement>(null)
  const busyRef = useRef(busy)

  useEffect(() => {
    busyRef.current = busy
  }, [busy])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    gsap.registerPlugin(ScrollTrigger)

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    // 大きさは CSS だけで決める（canvas に px の大きさを付けると、外側の箱が縮めなくなる）
    renderer.setSize(mount.clientWidth, mount.clientHeight, false)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTexture

    const camera = new THREE.PerspectiveCamera(32, mount.clientWidth / mount.clientHeight, 0.1, 50)
    const points = framingPoints()
    fitCamera(camera, points)

    // 紙の上に落ちる影だけを描く床
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.26 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)

    const key = new THREE.DirectionalLight(0xfff4e0, 2.2)
    key.position.copy(LIGHT_POS)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.radius = 6
    key.shadow.camera.left = -4
    key.shadow.camera.right = 4
    key.shadow.camera.top = 4
    key.shadow.camera.bottom = -4
    scene.add(key)
    scene.add(new THREE.HemisphereLight(0xfff8ec, 0xb89c74, 0.35))

    const brass = new THREE.MeshStandardMaterial({ color: 0xd8b46a, metalness: 1, roughness: 0.3 })

    // マウスで傾けるときは、歯車全体の真ん中を軸にする
    const pivot = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3())
    pivot.y = 0
    const root = new THREE.Group()
    root.position.copy(pivot)
    scene.add(root)
    const gears = SPECS.map((spec) => {
      const g = buildGear(spec, brass)
      root.add(g)
      return g
    })

    // マウスで少し傾ける
    const pointer = { x: 0, y: 0 }
    const onPointer = (e: PointerEvent) => {
      pointer.x = e.clientX / window.innerWidth - 0.5
      pointer.y = e.clientY / window.innerHeight - 0.5
    }
    window.addEventListener('pointermove', onPointer)

    // スクロール量で歯車を回す
    let scrollProgress = 0
    const trigger = ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self: { progress: number }) => {
        scrollProgress = self.progress
      },
    })

    const onResize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      if (w === 0 || h === 0) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      fitCamera(camera, points)
    }
    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(mount)

    let theta = 0
    let speed = 0.25
    let frame = 0
    const timer = new THREE.Timer()
    const tick = (now?: number) => {
      timer.update(now)
      const dt = Math.min(timer.getDelta(), 0.05)
      const wanted = reduceMotion ? 0 : busyRef.current ? 2.4 : 0.25
      speed += (wanted - speed) * Math.min(1, dt * 3)
      theta += speed * dt
      const angle = theta + scrollProgress * Math.PI * 2

      const placed = gearTrain(angle, SPECS, ANGLES)
      placed.forEach((p, i) => {
        // 歯車は XZ 平面に寝ているので、平面上の (x, y) を (x, -z) に対応させる
        gears[i].position.set(p.center[0] - pivot.x, 0, -p.center[1] - pivot.z)
        gears[i].rotation.y = p.rotation
      })

      root.rotation.x += (pointer.y * 0.08 - root.rotation.x) * 0.05
      root.rotation.z += (-pointer.x * 0.06 - root.rotation.z) * 0.05

      renderer.render(scene, camera)
      frame = requestAnimationFrame(tick)
    }
    tick()

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onPointer)
      resizeObserver.disconnect()
      trigger.kill()
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose()
      })
      brass.dispose()
      envTexture.dispose()
      pmrem.dispose()
      renderer.dispose()
      mount.removeChild(renderer.domElement)
    }
  }, [])

  return <div
      ref={mountRef}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
      aria-hidden="true"
    />
}
