import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'

const styles = stylex.create({
  scroll: {
    width: '100%',
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: 14,
  },
  th: {
    textAlign: 'left',
    paddingInline: 16,
    paddingBlock: 10,
    fontFamily: fonts.mono,
    fontSize: 12,
    fontWeight: 500,
    color: colors.textMuted,
    whiteSpace: 'nowrap',
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  td: {
    paddingInline: 16,
    paddingBlock: 12,
    color: colors.textDim,
    verticalAlign: 'top',
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  strong: {
    color: colors.text,
    fontWeight: 500,
  },
  mono: {
    fontFamily: fonts.mono,
    fontSize: 13,
  },
})

export function Table({ head, children }: { head: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <div {...stylex.props(styles.scroll)}>
      <table {...stylex.props(styles.table)}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} {...stylex.props(styles.th)}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Td({
  strong,
  mono,
  colSpan,
  children,
}: {
  strong?: boolean
  mono?: boolean
  colSpan?: number
  children?: React.ReactNode
}) {
  return (
    <td colSpan={colSpan} {...stylex.props(styles.td, strong && styles.strong, mono && styles.mono)}>
      {children}
    </td>
  )
}
