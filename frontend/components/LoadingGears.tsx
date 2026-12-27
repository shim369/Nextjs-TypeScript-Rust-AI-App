import { GearSpec, gearRadii, gearTrain, svgGearPath } from '@/lib/gear'
import styles from '@/styles/LoadingGears.module.css'

const SPECS: GearSpec[] = [
  { teeth: 20, module: 1, arms: 5 },
  { teeth: 12, module: 1, arms: 5 },
]
const PLACED = gearTrain(0, SPECS, [(-20 * Math.PI) / 180])
const SECONDS = 4 // 大きい歯車が 1 周する秒数

/** 回答を作っている間に表示する、噛み合う 2 枚の歯車 */
export default function LoadingGears({ label = '解析中' }: { label?: string }) {
  const r0 = gearRadii(SPECS[0]).tip
  const r1 = gearRadii(SPECS[1]).tip
  const minX = PLACED[0].center[0] - r0 - 2
  const maxX = PLACED[1].center[0] + r1 + 2
  const minY = Math.min(PLACED[0].center[1] - r0, PLACED[1].center[1] - r1) - 2
  const maxY = Math.max(PLACED[0].center[1] + r0, PLACED[1].center[1] + r1) + 2

  return (
    <div className={styles.wrap} role="status" aria-live="polite">
      <svg className={styles.svg} viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} aria-hidden="true">
        <defs>
          <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f3d88f" />
            <stop offset="45%" stopColor="#c69a4c" />
            <stop offset="100%" stopColor="#8a6428" />
          </linearGradient>
        </defs>
        {PLACED.map((p, i) => {
          const ratio = SPECS[0].teeth / SPECS[i].teeth
          const duration = SECONDS / ratio
          return (
            <g key={i} transform={`translate(${p.center[0]} ${p.center[1]})`}>
              <g transform={`rotate(${(p.rotation * 180) / Math.PI})`}>
                <g
                  className={i % 2 === 0 ? styles.spin : styles.spinReverse}
                  style={{ animationDuration: `${duration}s` }}
                >
                  <path d={svgGearPath(SPECS[i])} fill="url(#brass)" fillRule="evenodd" stroke="#6e4f1f" strokeWidth={0.25} />
                </g>
              </g>
            </g>
          )
        })}
      </svg>
      <p className={styles.label}>
        {label}
        <span className={styles.dots} aria-hidden="true" />
      </p>
      <p className={styles.sub}>歯車が噛み合っている間に、解説を組み立てています</p>
    </div>
  )
}
