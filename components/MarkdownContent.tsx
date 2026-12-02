'use client'

import React from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import styles from './learning.module.css'

const REMARK_PLUGINS = [remarkGfm]

const MARKDOWN_COMPONENTS: Components = {
  table({ node: _node, children, ...props }) {
    void _node
    return (
      <div className={styles.tableWrap}>
        <table {...props}>{children}</table>
      </div>
    )
  },
  a({ node: _node, href, children, ...props }) {
    void _node
    const external = typeof href === 'string' && /^https?:\/\//i.test(href)
    return (
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        {...props}
      >
        {children}
      </a>
    )
  },
}

interface MarkdownContentProps {
  children: string
  className?: string
  style?: React.CSSProperties
}

export function MarkdownContent({ children, className, style }: MarkdownContentProps) {
  const classes = className ? `${styles.markdown} ${className}` : styles.markdown
  return (
    <div className={classes} style={style}>
      <Markdown remarkPlugins={REMARK_PLUGINS} components={MARKDOWN_COMPONENTS} skipHtml>
        {children}
      </Markdown>
    </div>
  )
}
