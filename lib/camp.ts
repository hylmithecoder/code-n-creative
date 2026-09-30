import type { Exercise } from '@/lib/supabase/scheme'

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function isPastDue(exercise: Pick<Exercise, 'due_at'>) {
  return exercise.due_at !== null && new Date(exercise.due_at).getTime() < Date.now()
}
