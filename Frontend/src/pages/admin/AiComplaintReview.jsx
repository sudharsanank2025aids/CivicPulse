import { useEffect, useState } from 'react'
import { COMPLAINT_CATEGORIES } from '../../constants/complaints'
import api from '../../services/api'
import { useTranslation } from 'react-i18next'

const priorities = ['Low', 'Medium', 'High', 'Critical']
const fieldClass = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100'

function AiComplaintReview({ complaint, onUpdated }) {
  const { t, i18n } = useTranslation()
  const analysis = complaint.aiAnalysis
  const [category, setCategory] = useState(complaint.category)
  const [priority, setPriority] = useState(complaint.priority)
  const [department, setDepartment] = useState(complaint.department || '')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    setCategory(analysis?.reviewedCategory || analysis?.suggestedCategory || complaint.category)
    setPriority(analysis?.reviewedPriority || analysis?.priority || complaint.priority)
    setDepartment(analysis?.reviewedDepartment || analysis?.suggestedDepartment || complaint.department || '')
    setNotes(analysis?.reviewNotes || '')
  }, [analysis, complaint.category, complaint.department, complaint.priority])

  const analyze = async () => {
    setBusy('analysis')
    setError('')
    setMessage('')
    try {
      const { data } = await api.post(`/admin/complaints/${encodeURIComponent(complaint.complaintId)}/analyze`)
      setMessage(data.complaint.aiAnalysis.imageAnalysis.status === 'failed'
        ? t('Text analysis completed; image analysis needs attention. Review the image status below.')
        : t('AI analysis completed.'))
      onUpdated()
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not analyze this complaint.'))
      onUpdated()
    } finally {
      setBusy('')
    }
  }

  const saveReview = async (event) => {
    event.preventDefault()
    setBusy('review')
    setError('')
    setMessage('')
    try {
      const { data } = await api.patch(`/admin/complaints/${encodeURIComponent(complaint.complaintId)}/ai-review`, {
        category,
        priority,
        department,
        notes,
      })
      setMessage(t(data.message))
      onUpdated()
    } catch (requestError) {
      setError(
        t(requestError.response?.data?.errors?.[0]?.message ||
          requestError.response?.data?.message ||
          'Could not save this AI review.'),
      )
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">{t('Gemini · human review required')}</p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">{t('AI complaint analysis')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('AI outputs are suggestions, not verified facts. They never automatically reject a complaint.')}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
          analysis?.status === 'completed'
            ? 'bg-emerald-50 text-emerald-800'
            : analysis?.status === 'pending'
              ? 'bg-amber-50 text-amber-800'
              : analysis?.status === 'failed'
                ? 'bg-red-50 text-red-800'
                : 'bg-slate-100 text-slate-700'
        }`}>
          {t(analysis?.status || 'not_requested')}
        </span>
      </div>

      {analysis?.status === 'completed' ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <Info label={t('AI summary')} value={analysis.summary} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Info label={t('Suggested category')} value={t(analysis.suggestedCategory)} />
              <Info label={t('Suggested department')} value={analysis.suggestedDepartment} />
              <Info label={t('Priority / severity')} value={`${t(analysis.priority)} / ${t(analysis.severity)}`} />
              <Info label={t('Estimated urgency')} value={t(analysis.urgency)} />
            </div>
            <Info label={t('Recommended next action')} value={analysis.recommendedAction} />
            {!!analysis.keywords?.length && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Keywords')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {analysis.keywords.map((keyword) => (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700" key={keyword}>{keyword}</span>
                  ))}
                </div>
              </div>
            )}
            {analysis.imageAnalysis?.status === 'completed' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-950">{t('Unverified image observations')}</p>
                <p className="mt-1 text-sm leading-6 text-amber-900">{analysis.imageAnalysis.description}</p>
                {!!analysis.imageAnalysis.observedIssues?.length && (
                  <ul className="mt-2 list-inside list-disc text-sm text-amber-900">
                    {analysis.imageAnalysis.observedIssues.map((issue) => <li key={issue}>{issue}</li>)}
                  </ul>
                )}
                {analysis.imageAnalysis.matchesComplaint === false && (
                  <p className="mt-2 text-sm font-medium text-amber-950">
                    {t('Possible mismatch: {{reason}}', { reason: analysis.imageAnalysis.mismatchReason || t('Review the photos against the citizen description.') })}
                  </p>
                )}
                <p className="mt-2 text-xs text-amber-800">
                  {t('Visual interpretation is not verified evidence. Confidence: {{confidence}}.', { confidence: t(analysis.imageAnalysis.confidence || 'unknown') })}
                </p>
              </div>
            )}
            {analysis.imageAnalysis?.status === 'failed' && (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                {t('Text analysis completed, but image analysis did not: {{error}}.', { error: analysis.imageAnalysis.failureCode || t('unknown error') })}
              </p>
            )}
          </div>

          <form className="rounded-xl border border-slate-200 p-4" onSubmit={saveReview}>
            <h3 className="font-semibold text-slate-900">{t('Review or override suggestions')}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t('Saving applies these reviewed values to the complaint and records your decision in its timeline.')}
            </p>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              {t('Complaint category')}
              <select className={fieldClass} onChange={(event) => setCategory(event.target.value)} required value={category}>
                {COMPLAINT_CATEGORIES.map((item) => <option key={item} value={item}>{t(item)}</option>)}
              </select>
            </label>
            <label className="mt-3 block text-sm font-medium text-slate-700">
              {t('Priority')}
              <select className={fieldClass} onChange={(event) => setPriority(event.target.value)} required value={priority}>
                {priorities.map((item) => <option key={item} value={item}>{t(item)}</option>)}
              </select>
            </label>
            <label className="mt-3 block text-sm font-medium text-slate-700">
              {t('Department')}
              <input className={fieldClass} maxLength={100} minLength={2} onChange={(event) => setDepartment(event.target.value)} required value={department} />
            </label>
            <label className="mt-3 block text-sm font-medium text-slate-700">
              {t('Review note (optional)')}
              <textarea className={`${fieldClass} min-h-20`} maxLength={500} onChange={(event) => setNotes(event.target.value)} value={notes} />
            </label>
            {analysis.reviewedAt && (
              <p className="mt-3 text-xs text-slate-500">
                {t('Last reviewed {{date}}{{reviewer}}.', {
                  date: formatDate(analysis.reviewedAt, i18n.resolvedLanguage),
                  reviewer: analysis.reviewedBy?.name ? ` ${t('by {{name}}', { name: analysis.reviewedBy.name })}` : '',
                })}
              </p>
            )}
            <button className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60" disabled={Boolean(busy)} type="submit">
              {busy === 'review' ? t('Saving review…') : t('Save reviewed classification')}
            </button>
          </form>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-5">
          <p className="text-sm text-slate-700">
            {analysis?.status === 'failed'
              ? t('Analysis failed ({{code}}). You can retry when server credentials and model access are available.', { code: analysis.failureCode || 'AI_ANALYSIS_FAILED' })
              : analysis?.status === 'pending'
                ? t('Analysis is pending. Refresh this complaint to check its status.')
                : t('No analysis is available yet. Run Gemini analysis to generate classification and optional image observations.')}
          </p>
          <button className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60" disabled={Boolean(busy) || analysis?.status === 'pending'} onClick={analyze} type="button">
            {busy === 'analysis' ? t('Analyzing…') : analysis?.status === 'failed' ? t('Retry AI analysis') : t('Analyze complaint')}
          </button>
        </div>
      )}
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {message && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{message}</p>}
      {analysis?.generatedAt && (
        <p className="mt-4 text-xs text-slate-500">{t('Analyzed {{date}}.', { date: formatDate(analysis.generatedAt, i18n.resolvedLanguage) })}</p>
      )}
    </section>
  )
}

function Info({ label, value }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{value || 'Not provided'}</p>
    </div>
  )
}

function formatDate(value, language) {
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default AiComplaintReview
