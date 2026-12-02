import ScheduleDetailClient from './ScheduleDetailClient'

export function generateStaticParams() {
  return [{ slug: 'detail' }]
}

export default function ScheduleDetailPage() {
  return <ScheduleDetailClient />
}
