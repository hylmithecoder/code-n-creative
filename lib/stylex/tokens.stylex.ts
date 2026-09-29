import * as stylex from '@stylexjs/stylex'

export const colors = stylex.defineVars({
  bgPrimary: '#070F2B',
  bgSurface: '#0B192C',
  bgSurfaceElevated: '#1E3E62',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderActive: 'rgba(0, 141, 218, 0.4)',
  accentPrimary: '#008DDA',
  accentHover: '#0077BA',
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  badgeSuccess: '#10B981',
  badgeWarning: '#F59E0B',
  badgeDanger: '#EF4444',
})

export const spacing = stylex.defineVars({
  xs: '4px',
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  xxl: '48px',
})
