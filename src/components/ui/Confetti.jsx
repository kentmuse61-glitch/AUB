import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

const COLORS = ['#D4AF37', '#0B2A4A', '#16A34A', '#2C5C92', '#f2df96', '#DC2626']

/**
 * Lightweight confetti burst.
 *
 * Renders `count` absolutely-positioned fragments with a single mount
 * animation. Purely presentational — no timers and no internal state — so the
 * caller owns `active` and decides how long the burst lasts. Honours
 * `prefers-reduced-motion` by rendering nothing.
 *
 * Use <Celebration /> when you want the burst to clear itself.
 */
export function Confetti({ active = false, count = 90, duration = 2600, className }) {

  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const seed = (i * 9301 + 49297) % 233280
        const rand = seed / 233280
        return {
          id: i,
          x: (i / count) * 100 + (rand - 0.5) * 6,
          delay: rand * 0.35,
          drift: (rand - 0.5) * 260,
          rotate: 360 + rand * 900,
          color: COLORS[i % COLORS.length],
          size: 6 + rand * 7,
          round: rand > 0.72,
          travel: duration / 1000 + rand * 0.5,
        }
      }),
    [count, duration],
  )

  const reduceMotion =
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

  if (!active || reduceMotion) return null

  return (
    <div className={className || 'pointer-events-none fixed inset-0 z-[200] overflow-hidden'} aria-hidden>
      <AnimatePresence>
        {pieces.map((p) => (
          <motion.span
            key={p.id}
            initial={{ opacity: 1, x: `${p.x}vw`, y: '-8vh', rotate: 0, scale: 1 }}
            animate={{ opacity: [1, 1, 0], y: '108vh', x: `calc(${p.x}vw + ${p.drift}px)`, rotate: p.rotate, scale: 0.85 }}
            exit={{ opacity: 0 }}
            transition={{ duration: p.travel, delay: p.delay, ease: [0.16, 0.8, 0.4, 1] }}
            className="absolute block"
            style={{
              width: p.size,
              height: p.round ? p.size : p.size * 0.42,
              background: p.color,
              borderRadius: p.round ? '50%' : '2px',
            }}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}

export default Confetti

/**
 * Confetti with a built-in fuse: fires once, then unmounts itself.
 * The timer callback is asynchronous, so this stays lint-clean.
 */
export function Celebration({ duration = 2600, count = 90, className }) {
  const [show, setShow] = useState(true)

  useEffect(() => {
    const id = setTimeout(() => setShow(false), duration)
    return () => clearTimeout(id)
  }, [duration])

  if (!show) return null
  return <Confetti active count={count} className={className} />
}
