'use client'
import { useState } from 'react'
import { Button } from './Button'
import { Alert } from './Alert'
import { realtime } from '@/lib/realtime/client'
import { warmupLessons } from '@/lib/warmup'

export function WarmupButton({sessionId}:{sessionId:string}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  async function create(){
    setBusy(true);setError('')
    try{
      for(const [i,lesson] of warmupLessons.entries()){
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`warmup-v1:${sessionId}:${i}`))
        const h=Array.from(new Uint8Array(digest)).map(v=>v.toString(16).padStart(2,'0')).join('')
        const requestId=`${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`
        await realtime.request('content.mutate',{entity:'exercise',action:'create',requestId,data:{...lesson,exercise_type:'coding',session_id:sessionId,counts_for_certificate:false}})
      }
      setMessage('Empat draft pemanasan siap. Buka Edit untuk menentukan waktu akses dan menerbitkan.')
    }catch(e){setError(e instanceof Error?e.message:'Gagal membuat paket. Coba lagi untuk melanjutkan.')}
    finally{setBusy(false)}
  }
  return <><Button variant="secondary" size="sm" disabled={busy} onClick={()=>void create()}>{busy?'Menyiapkan…':'Siapkan paket pemanasan'}</Button>{message&&<Alert type="success">{message}</Alert>}{error&&<Alert type="error">{error}</Alert>}</>
}
