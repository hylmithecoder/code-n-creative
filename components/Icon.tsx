import * as stylex from '@stylexjs/stylex'

// Only these glyphs are downloaded from Google Fonts (icon_names subsetting),
// so add a name here before using it.
export const ICON_NAMES = [
  'add',
  'arrow_back',
  'arrow_forward',
  'assignment',
  'badge',
  'calendar_month',
  'chat',
  'check',
  'chevron_left',
  'chevron_right',
  'close',
  'code',
  'content_copy',
  'delete',
  'download',
  'edit',
  'edit_note',
  'error',
  'group_add',
  'groups',
  'how_to_reg',
  'image',
  'info',
  'key',
  'link',
  'location_on',
  'lock',
  'lock_open',
  'lock_reset',
  'login',
  'logout',
  'open_in_new',
  'person',
  'person_add',
  'person_remove',
  'photo_camera',
  'print',
  'qr_code_2',
  'quiz',
  'rate_review',
  'refresh',
  'route',
  'schedule',
  'search',
  'shuffle',
  'send',
  'space_dashboard',
  'star',
  'task_alt',
  'terminal',
  'upload',
  'verified',
  'visibility',
  'visibility_off',
  'workspace_premium',
] as const

export type IconName = (typeof ICON_NAMES)[number]

export const ICON_FONT_URL =
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..24,300..500,0..1,0' +
  `&icon_names=${[...ICON_NAMES].sort().join(',')}&display=block`

const styles = stylex.create({
  base: {
    fontFamily: "'Material Symbols Rounded'",
    fontWeight: 'normal',
    fontStyle: 'normal',
    lineHeight: 1,
    letterSpacing: 'normal',
    textTransform: 'none',
    whiteSpace: 'nowrap',
    direction: 'ltr',
    display: 'inline-block',
    flexShrink: 0,
    userSelect: 'none',
    overflow: 'hidden',
    WebkitFontSmoothing: 'antialiased',
  },
  size: (px: number) => ({
    fontSize: px,
    width: px,
    height: px,
  }),
  outlined: {
    fontVariationSettings: "'FILL' 0, 'wght' 400, 'opsz' 20",
  },
  filled: {
    fontVariationSettings: "'FILL' 1, 'wght' 400, 'opsz' 20",
  },
})

interface IconProps {
  name: IconName
  size?: number
  filled?: boolean
  xstyle?: stylex.StyleXStyles
}

export function Icon({ name, size = 20, filled = false, xstyle }: IconProps) {
  return (
    <span
      aria-hidden="true"
      {...stylex.props(styles.base, styles.size(size), filled ? styles.filled : styles.outlined, xstyle)}
    >
      {name}
    </span>
  )
}
