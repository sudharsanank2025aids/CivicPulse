import { useState } from 'react'
import { MessageCircle, Send, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'

function CivicAssistant() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [complaintId, setComplaintId] = useState('')
  const [tracking, setTracking] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const sendMessage = async (event) => {
    event.preventDefault()
    const content = draft.trim()
    if (!content || loading) return
    const nextMessages = [...messages, { role: 'user', content }]
    setMessages(nextMessages)
    setDraft('')
    setError('')
    setTracking(null)
    setLoading(true)
    try {
      const { data } = await api.post('/ai/chat', {
        language: i18n.resolvedLanguage === 'ta' ? 'ta' : 'en',
        messages: nextMessages,
      })
      setMessages([...nextMessages, { role: 'assistant', content: data.answer }])
    } catch (requestError) {
      setError(
        t(
          requestError.response?.data?.message ||
            'The AI assistant is unavailable. Try again later.',
        ),
      )
    } finally {
      setLoading(false)
    }
  }

  const trackComplaint = async (event) => {
    event.preventDefault()
    const reference = complaintId.trim()
    if (!reference || loading) return
    setError('')
    setTracking(null)
    setLoading(true)
    try {
      const { data } = await api.get(`/ai/track/${encodeURIComponent(reference)}`)
      setTracking(data.complaint)
    } catch (requestError) {
      setError(
        t(requestError.response?.data?.message || 'Could not load this complaint.'),
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-[60]">
      {open && (
        <section
          aria-label={t('CivicPulse assistant')}
          className="mb-3 flex h-[min(36rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <header className="flex items-center justify-between gap-3 bg-emerald-800 px-4 py-3 text-white">
            <div>
              <h2 className="font-semibold">{t('CivicPulse assistant')}</h2>
              <p className="text-xs text-emerald-100">{t('General guidance · AI responses may be incomplete')}</p>
            </div>
            <button
              aria-label={t('Close assistant')}
              className="rounded-lg p-2 hover:bg-emerald-700"
              onClick={() => setOpen(false)}
              type="button"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && (
              <p className="rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">
                {t('Ask about reporting a civic issue, useful complaint details, categories or how tracking works.')}
              </p>
            )}
            {messages.map((message, index) => (
              <p
                className={`whitespace-pre-wrap rounded-xl p-3 text-sm leading-6 ${
                  message.role === 'user'
                    ? 'ml-6 bg-emerald-50 text-emerald-950'
                    : 'mr-6 bg-slate-100 text-slate-800'
                }`}
                key={`${message.role}-${index}`}
              >
                {message.content}
              </p>
            ))}
            {loading && <p className="text-sm text-slate-500" role="status">{t('Loading…')}</p>}
            {error && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="alert">{error}</p>}
            {tracking && (
              <article className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
                <h3 className="font-semibold">{t('Complaint {{id}}', { id: tracking.complaintId })}</h3>
                <p className="mt-1">{t('Status')}: {t(tracking.status)}</p>
                <p>{t('Submitted')}: {new Date(tracking.submittedAt).toLocaleDateString(
                  i18n.resolvedLanguage === 'ta' ? 'ta-IN' : 'en-IN',
                )}</p>
                {tracking.department && <p>{t('Department')}: {tracking.department}</p>}
                {tracking.latestUpdate?.notes && (
                  <p className="mt-2 leading-5">{t('Latest update')}: {tracking.latestUpdate.notes}</p>
                )}
                <p className="mt-2">{t('Verification')}: {t(tracking.resolution.verificationDecision)}</p>
                {tracking.resolution.notes && <p className="mt-1">{tracking.resolution.notes}</p>}
              </article>
            )}
          </div>

          {user?.role === 'citizen' && (
            <form className="border-t border-slate-100 p-3" onSubmit={trackComplaint}>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="assistant-complaint-id">
                {t('Track one of your complaints')}
              </label>
              <div className="flex gap-2">
                <input
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  id="assistant-complaint-id"
                  onChange={(event) => setComplaintId(event.target.value)}
                  placeholder={t('Complaint reference example')}
                  value={complaintId}
                />
                <button
                  aria-label={t('Track complaint')}
                  className="rounded-lg border border-slate-300 px-3 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                  disabled={loading || !complaintId.trim()}
                  type="submit"
                >
                  {t('Track')}
                </button>
              </div>
            </form>
          )}

          <form className="flex items-end gap-2 border-t border-slate-100 p-3" onSubmit={sendMessage}>
            <label className="sr-only" htmlFor="civic-assistant-message">{t('Your message')}</label>
            <textarea
              className="max-h-28 min-h-10 flex-1 resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm"
              id="civic-assistant-message"
              maxLength={2000}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t('Ask a civic service question…')}
              value={draft}
            />
            <button
              aria-label={t('Send message')}
              className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
              disabled={loading || !draft.trim()}
              type="submit"
            >
              <Send aria-hidden="true" className="size-4" />
            </button>
          </form>
        </section>
      )}

      <button
        aria-expanded={open}
        aria-label={open ? t('Close assistant') : t('Open civic assistant')}
        className="ml-auto flex items-center gap-2 rounded-full bg-emerald-800 px-4 py-3 font-semibold text-white shadow-lg hover:bg-emerald-900"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {open ? <X aria-hidden="true" className="size-5" /> : <MessageCircle aria-hidden="true" className="size-5" />}
        <span>{t('Ask CivicPulse')}</span>
      </button>
    </div>
  )
}

export default CivicAssistant
