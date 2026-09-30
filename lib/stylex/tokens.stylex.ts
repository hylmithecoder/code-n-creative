import * as stylex from '@stylexjs/stylex'

// Palette derived from the HMPS TRPL logo: violet disc + sky-blue mark.
export const colors = stylex.defineVars({
  bg: '#0E0D18',
  surface: '#15132A',
  surfaceRaised: '#1C1936',
  line: '#26223F',
  lineStrong: '#383359',
  text: '#EDEBF7',
  textDim: '#A7A2C2',
  textMuted: '#716C90',
  brand: '#7563C2',
  brandHover: '#8674D4',
  brandSoft: 'rgba(117, 99, 194, 0.14)',
  sky: '#7CC7EE',
  skySoft: 'rgba(124, 199, 238, 0.12)',
  success: '#62D2A2',
  successSoft: 'rgba(98, 210, 162, 0.12)',
  warning: '#E9B44C',
  warningSoft: 'rgba(233, 180, 76, 0.12)',
  danger: '#F07C7C',
  dangerSoft: 'rgba(240, 124, 124, 0.12)',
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
