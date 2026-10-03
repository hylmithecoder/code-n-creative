'use client'
import { useEffect, useRef } from 'react'
import { EditorView } from '@codemirror/view'
import { EditorState } from '@codemirror/state'
import { basicSetup } from 'codemirror'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
import { php } from '@codemirror/lang-php'
import { sql, MySQL } from '@codemirror/lang-sql'
import type { CodeLanguage } from '@/lib/learning'
import styles from './learning.module.css'

export default function CodeEditor({ value, language, onChange, readOnly = false }: { value:string; language:CodeLanguage; onChange:(value:string)=>void; readOnly?:boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const callback = useRef(onChange)
  useEffect(() => { callback.current = onChange }, [onChange])
  useEffect(() => {
    if (!host.current) return
    const editor = new EditorView({ parent:host.current, state:EditorState.create({ doc:value, extensions:[basicSetup, language==='html'?html():language==='css'?css():language==='php'?php():language==='sql'?sql({dialect:MySQL}):javascript(), EditorState.readOnly.of(readOnly), EditorView.theme({ '&':{color:'#edebf7',backgroundColor:'#0e0d18'}, '.cm-gutters':{backgroundColor:'#15132a',color:'#716c90',border:'none'}, '.cm-activeLine':{backgroundColor:'#1c1936'}, '.cm-cursor':{borderLeftColor:'#7cc7ee'} },{dark:true}), EditorView.updateListener.of(u=>{ if(u.docChanged) callback.current(u.state.doc.toString()) })] }) })
    view.current=editor
    return ()=>{ editor.destroy(); view.current=null }
    // The document is synchronized separately; editing does not recreate the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[language,readOnly])
  useEffect(()=>{ const editor=view.current; if(editor&&editor.state.doc.toString()!==value) editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:value}}) },[value])
  return <div ref={host} className={styles.editor} aria-label={`Editor ${language.toUpperCase()}`} />
}
