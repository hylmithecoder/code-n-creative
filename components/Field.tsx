import React, { useId } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Icon, type IconName } from '@/components/Icon'

const styles = stylex.create({
  group: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    minWidth: 0,
  },
  label: {
    fontFamily: fonts.mono,
    fontSize: 12,
    fontWeight: 500,
    color: colors.textDim,
  },
  optional: {
    color: colors.textMuted,
    fontWeight: 400,
  },
  control: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  leading: {
    position: 'absolute',
    left: 12,
    color: colors.textMuted,
    pointerEvents: 'none',
  },
  input: {
    width: '100%',
    height: 42,
    paddingInline: 12,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: {
      default: colors.line,
      ':hover': colors.lineStrong,
      ':focus': colors.brand,
    },
    borderRadius: radii.md,
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 14,
    outline: 'none',
    boxShadow: {
      default: 'none',
      ':focus': `0 0 0 3px ${colors.brandSoft}`,
    },
    transitionProperty: 'border-color, box-shadow',
    transitionDuration: '120ms',
    '::placeholder': {
      color: colors.textMuted,
    },
  },
  withLeading: {
    paddingLeft: 40,
  },
  withTrailing: {
    paddingRight: 44,
  },
  textarea: {
    height: 'auto',
    minHeight: 110,
    paddingBlock: 10,
    lineHeight: 1.5,
    resize: 'vertical',
  },
  trailing: {
    position: 'absolute',
    right: 4,
  },
  hint: {
    fontSize: 12,
    color: colors.textMuted,
  },
})

interface FieldProps {
  label: string
  icon?: IconName
  optional?: boolean
  hint?: string
  trailing?: React.ReactNode
  multiline?: boolean
  inputProps?: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className' | 'style' | 'id'>
  textareaProps?: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'style' | 'id'>
  selectProps?: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'style' | 'id'>
  options?: { label: string; value: string }[]
}

export function Field({
  label,
  icon,
  optional,
  hint,
  trailing,
  multiline,
  inputProps,
  textareaProps,
  selectProps,
  options,
}: FieldProps) {
  const id = useId()
  const inputStyle = [styles.input, icon != null && styles.withLeading, trailing != null && styles.withTrailing]

  let control: React.ReactNode
  if (options) {
    control = (
      <select id={id} {...selectProps} {...stylex.props(inputStyle)}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    )
  } else if (multiline) {
    control = <textarea id={id} {...textareaProps} {...stylex.props(inputStyle, styles.textarea)} />
  } else {
    control = <input id={id} {...inputProps} {...stylex.props(inputStyle)} />
  }

  return (
    <div {...stylex.props(styles.group)}>
      <label htmlFor={id} {...stylex.props(styles.label)}>
        {label}
        {optional && <span {...stylex.props(styles.optional)}> (opsional)</span>}
      </label>
      <div {...stylex.props(styles.control)}>
        {icon && !multiline && <Icon name={icon} size={18} xstyle={styles.leading} />}
        {control}
        {trailing && <div {...stylex.props(styles.trailing)}>{trailing}</div>}
      </div>
      {hint && <span {...stylex.props(styles.hint)}>{hint}</span>}
    </div>
  )
}
