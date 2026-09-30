import Image from 'next/image'
import * as stylex from '@stylexjs/stylex'

const styles = stylex.create({
  img: {
    display: 'block',
    borderRadius: '50%',
    flexShrink: 0,
  },
})

interface LogoProps {
  size?: number
  priority?: boolean
  xstyle?: stylex.StyleXStyles
}

export function Logo({ size = 36, priority = false, xstyle }: LogoProps) {
  return (
    <Image
      src="/hmpstrpl.webp"
      alt="Logo HMPS Teknologi Rekayasa Perangkat Lunak Politeknik Negeri Medan"
      width={size}
      height={size}
      priority={priority}
      {...stylex.props(styles.img, xstyle)}
    />
  )
}
