import React from 'react'
import Link from 'next/link'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Icon, type IconName } from '@/components/Icon'

const styles = stylex.create({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'transparent',
    fontFamily: fonts.mono,
    fontWeight: 600,
    letterSpacing: '-0.01em',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    textDecoration: 'none',
    transitionProperty: 'background-color, border-color, color',
    transitionDuration: '120ms',
    outlineOffset: 2,
    ':focus-visible': {
      outline: `2px solid ${colors.sky}`,
    },
    ':disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
  md: {
    height: 40,
    paddingInline: 16,
    fontSize: 13,
  },
  sm: {
    height: 32,
    paddingInline: 12,
    fontSize: 12,
    gap: 6,
  },
  block: {
    width: '100%',
  },
  primary: {
    backgroundColor: {
      default: colors.brand,
      ':hover': colors.brandHover,
    },
    color: '#FFFFFF',
  },
  secondary: {
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.surfaceRaised,
    },
    borderColor: colors.lineStrong,
    color: colors.text,
  },
  ghost: {
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.surfaceRaised,
    },
    color: {
      default: colors.textDim,
      ':hover': colors.text,
    },
  },
  success: {
    backgroundColor: {
      default: colors.successSoft,
      ':hover': 'rgba(98, 210, 162, 0.2)',
    },
    borderColor: 'rgba(98, 210, 162, 0.35)',
    color: colors.success,
  },
  danger: {
    backgroundColor: {
      default: colors.dangerSoft,
      ':hover': 'rgba(240, 124, 124, 0.2)',
    },
    borderColor: 'rgba(240, 124, 124, 0.35)',
    color: colors.danger,
  },
})

type Variant = 'primary' | 'secondary' | 'ghost' | 'success' | 'danger'

interface CommonProps {
  variant?: Variant
  size?: 'sm' | 'md'
  icon?: IconName
  trailingIcon?: IconName
  block?: boolean
  xstyle?: stylex.StyleXStyles
  children?: React.ReactNode
}

type ButtonProps = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'> & { href?: undefined }
type LinkProps = CommonProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'style'> & { href: string }

export function Button(props: ButtonProps | LinkProps) {
  const { variant = 'primary', size = 'md', icon, trailingIcon, block, xstyle, children, ...rest } = props
  const iconSize = size === 'sm' ? 16 : 18
  const sx = stylex.props(styles.base, styles[size], styles[variant], block && styles.block, xstyle)
  const content = (
    <>
      {icon && <Icon name={icon} size={iconSize} />}
      {children}
      {trailingIcon && <Icon name={trailingIcon} size={iconSize} />}
    </>
  )

  if (rest.href !== undefined && rest.href.startsWith('/')) {
    const { href, ...linkRest } = rest as React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }
    return (
      <Link href={href} {...linkRest} {...sx}>
        {content}
      </Link>
    )
  }

  if (rest.href !== undefined) {
    return (
      <a {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)} {...sx}>
        {content}
      </a>
    )
  }

  const { type = 'button', ...buttonRest } = rest as React.ButtonHTMLAttributes<HTMLButtonElement>
  return (
    <button type={type} {...buttonRest} {...sx}>
      {content}
    </button>
  )
}
