// 歯車の形を作るための共通計算（three.js と SVG の両方で使う）

export type GearSpec = {
  teeth: number
  module: number // 歯の大きさ。ピッチ半径 = module * teeth / 2
  arms?: number
}

export type Point = [number, number]

const TAU = Math.PI * 2

export function pitchRadius(spec: GearSpec): number {
  return (spec.module * spec.teeth) / 2
}

export function gearRadii(spec: GearSpec) {
  const R = pitchRadius(spec)
  const tip = R + spec.module
  const root = R - 1.2 * spec.module
  const rimInner = root - 0.12 * R
  const hub = 0.2 * R
  const bore = Math.max(0.04, 0.05 * R)
  return { R, tip, root, rimInner, hub, bore }
}

/** 外形（歯）の点列。台形の歯を teeth 個並べる。 */
export function toothOutline(spec: GearSpec): Point[] {
  const { R, tip, root } = gearRadii(spec)
  const pa = TAU / spec.teeth
  const arc = R * pa
  const wRoot = (arc * 0.3) / root // 根元の半角
  const wTip = (arc * 0.15) / tip // 歯先の半角
  const pts: Point[] = []
  for (let i = 0; i < spec.teeth; i++) {
    const a = i * pa
    pts.push(polar(root, a - wRoot))
    pts.push(polar(tip, a - wTip))
    pts.push(polar(tip, a + wTip))
    pts.push(polar(root, a + wRoot))
  }
  return pts
}

/** スポークの間の窓（穴）。各窓は内側の円弧と外側の円弧で囲まれる。 */
export function armWindows(spec: GearSpec) {
  const { rimInner, hub, R } = gearRadii(spec)
  const arms = spec.arms ?? 5
  const armHalf = 0.07 * R
  const inner = hub + 0.04 * R
  const dIn = Math.asin(Math.min(0.99, (armHalf * 1.6) / inner))
  const dOut = Math.asin(Math.min(0.99, armHalf / rimInner))
  const windows: { inner: number; outer: number; a0In: number; a1In: number; a0Out: number; a1Out: number }[] = []
  for (let k = 0; k < arms; k++) {
    const t0 = (k * TAU) / arms
    const t1 = ((k + 1) * TAU) / arms
    windows.push({ inner, outer: rimInner, a0In: t0 + dIn, a1In: t1 - dIn, a0Out: t0 + dOut, a1Out: t1 - dOut })
  }
  return windows
}

export function polar(r: number, a: number): Point {
  return [r * Math.cos(a), r * Math.sin(a)]
}

/** SVG の path 文字列（fill-rule="evenodd" で使う） */
export function svgGearPath(spec: GearSpec): string {
  const f = (n: number) => n.toFixed(3)
  const out = toothOutline(spec)
  let d = `M${f(out[0][0])},${f(out[0][1])}`
  for (let i = 1; i < out.length; i++) d += `L${f(out[i][0])},${f(out[i][1])}`
  d += 'Z'
  for (const w of armWindows(spec)) {
    const p0 = polar(w.inner, w.a0In)
    const p1 = polar(w.inner, w.a1In)
    const p2 = polar(w.outer, w.a1Out)
    const p3 = polar(w.outer, w.a0Out)
    d += `M${f(p0[0])},${f(p0[1])}A${f(w.inner)},${f(w.inner)} 0 0 1 ${f(p1[0])},${f(p1[1])}`
    d += `L${f(p2[0])},${f(p2[1])}A${f(w.outer)},${f(w.outer)} 0 0 0 ${f(p3[0])},${f(p3[1])}Z`
  }
  const { bore } = gearRadii(spec)
  d += `M${f(bore)},0A${f(bore)},${f(bore)} 0 1 0 ${f(-bore)},0A${f(bore)},${f(bore)} 0 1 0 ${f(bore)},0Z`
  return d
}

/**
 * 噛み合う歯車列の配置と回転角。
 * 1枚目が theta だけ回ったとき、2枚目・3枚目が歯をかみ合わせたまま回る角度を返す。
 */
export function gearTrain(theta: number, specs: GearSpec[], angles: number[], origin: Point = [0, 0]) {
  const placed: { center: Point; rotation: number; spec: GearSpec }[] = []
  let center = origin
  let rotation = theta
  placed.push({ center, rotation, spec: specs[0] })
  for (let i = 1; i < specs.length; i++) {
    const prev = specs[i - 1]
    const cur = specs[i]
    const phi = angles[i - 1]
    const dist = pitchRadius(prev) + pitchRadius(cur)
    center = [center[0] + dist * Math.cos(phi), center[1] + dist * Math.sin(phi)]
    const ratio = prev.teeth / cur.teeth
    rotation = phi + Math.PI + ratio * (phi - rotation) - Math.PI / cur.teeth
    placed.push({ center, rotation, spec: cur })
  }
  return placed
}
