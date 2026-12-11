import { useCallback, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import useRealtimeEvent from '../hooks/useRealtimeEvent'
import { useTranslation } from 'react-i18next'

function RealtimeNotice() {
  const { status } = useAuth()
  const { t } = useTranslation()
  const [notice, setNotice] = useState(null)
  const onAssignment = useCallback((event) => {
    setNotice({
      id: event.complaintId,
      text: t('Complaint {{id}} was assigned or reassigned.', { id: event.complaintId }),
    })
  }, [t])
  const onUpdate = useCallback((event) => {
    if (event.type === 'assigned') return
    setNotice({
      id: event.complaintId,
      text: t('Complaint {{id}} was updated ({{status}}).', {
        id: event.complaintId,
        status: t(event.status),
      }),
    })
  }, [t])

  useRealtimeEvent('complaint:assigned', onAssignment, status === 'authenticated')
  useRealtimeEvent('complaint:updated', onUpdate, status === 'authenticated')

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])

  if (!notice) return null
  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] items-start gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl sm:right-6"
      role="status"
    >
      <p className="leading-6">{notice.text}</p>
      <button
        aria-label={t('Dismiss update notification')}
        className="mt-0.5 rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
        onClick={() => setNotice(null)}
        type="button"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

export default RealtimeNotice
