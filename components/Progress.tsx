import * as stylex from '@stylexjs/stylex'
import { colors } from '@/lib/stylex/tokens.stylex'

const styles = stylex.create({
  track: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: (pct: number) => ({
    width: `${pct}%`,
    height: '100%',
    borderRadius: 999,
  }),
  brand: { backgroundColor: colors.brand },
  done: { backgroundColor: colors.success },
})

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      {...stylex.props(styles.track)}
    >
      <div {...stylex.props(styles.fill(pct), pct >= 100 ? styles.done : styles.brand)} />
    </div>
  )
}
