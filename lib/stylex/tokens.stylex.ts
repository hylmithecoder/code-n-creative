import * as stylex from '@stylexjs/stylex'

const LIGHT = '@media (prefers-color-scheme: light)' as const

// Palette derived from the HMPS TRPL logo: violet disc + sky-blue mark.
// Follows the OS color scheme automatically.
export const colors = stylex.defineVars({
  bg: { default: '#0E0D18', [LIGHT]: '#F7F6FB' },
  surface: { default: '#15132A', [LIGHT]: '#FFFFFF' },
  surfaceRaised: { default: '#1C1936', [LIGHT]: '#EFEDF8' },
  line: { default: '#26223F', [LIGHT]: '#E2DFF0' },
  lineStrong: { default: '#383359', [LIGHT]: '#C7C1DE' },
  text: { default: '#EDEBF7', [LIGHT]: '#17152B' },
  textDim: { default: '#A7A2C2', [LIGHT]: '#4C476B' },
  textMuted: { default: '#716C90', [LIGHT]: '#666185' },
  brand: { default: '#7563C2', [LIGHT]: '#624FB3' },
  brandHover: { default: '#8674D4', [LIGHT]: '#5240A1' },
  brandSoft: { default: 'rgba(117, 99, 194, 0.14)', [LIGHT]: 'rgba(98, 79, 179, 0.12)' },
  sky: { default: '#7CC7EE', [LIGHT]: '#0E74A8' },
  skySoft: { default: 'rgba(124, 199, 238, 0.12)', [LIGHT]: 'rgba(14, 116, 168, 0.10)' },
  success: { default: '#62D2A2', [LIGHT]: '#158052' },
  successSoft: { default: 'rgba(98, 210, 162, 0.12)', [LIGHT]: 'rgba(21, 128, 82, 0.11)' },
  warning: { default: '#E9B44C', [LIGHT]: '#A16207' },
  warningSoft: { default: 'rgba(233, 180, 76, 0.12)', [LIGHT]: 'rgba(161, 98, 7, 0.11)' },
  danger: { default: '#F07C7C', [LIGHT]: '#C83333' },
  dangerSoft: { default: 'rgba(240, 124, 124, 0.12)', [LIGHT]: 'rgba(200, 51, 51, 0.11)' },
  scrim: { default: 'rgba(7, 6, 14, 0.72)', [LIGHT]: 'rgba(23, 21, 43, 0.42)' },
  shadow: {
    default: '0 24px 64px rgba(0, 0, 0, 0.5)',
    [LIGHT]: '0 20px 50px rgba(23, 21, 43, 0.16)',
  },
})

export const fonts = stylex.defineVars({
  sans: 'var(--font-geist-sans), system-ui, sans-serif',
  mono: 'var(--font-jetbrains-mono), ui-monospace, monospace',
})

export const radii = stylex.defineVars({
  sm: '6px',
  md: '10px',
  lg: '14px',
})
