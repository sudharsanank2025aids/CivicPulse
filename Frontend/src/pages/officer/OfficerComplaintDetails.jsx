import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ComplaintInformation from '../../components/ComplaintInformation'
import ComplaintTimeline from '../../components/ComplaintTimeline'
import useComplaint from '../../hooks/useComplaint'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import api from '../../services/api'
import { useTranslation } from 'react-i18next'

const nextStatus = {
  Assigned: 'In Progress',
  'In Progress': 'Awaiting Verification',
  Reopened: 'In Progress',
}

function OfficerComplaintDetails() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { complaint, loading, error, reload } = useComplaint('/complaints', id)
  const [statusNote, setStatusNote] = useState('')
  const [progressNote, setProgressNote] = useState('')
  const [files, setFiles] = useState([])
  const [actionError, setActionError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')

  useRealtimeEvent('complaint:updated', reload)

  const changeStatus = async (event) => {
    event.preventDefault()
    const status = nextStatus[complaint.status]
    if (!status) return
    setBusy('status')
    setActionError('')
    setMessage('')
    try {
      const { data } = await api.patch(`/officer/complaints/${encodeURIComponent(id)}/status`, {
        status,
        notes: statusNote,
      })
      setMessage(t(data.message))
      setStatusNote('')
      reload()
    } catch (requestError) {
      setActionError(
        t(requestError.response?.data?.message || 'Could not update this complaint status.'),
      )
    } finally {
      setBusy('')
    }
  }

  const addNote = async (event) => {
    event.preventDefault()
    setBusy('note')
    setActionError('')
    setMessage('')
    try {
      const { data } = await api.post(`/officer/complaints/${encodeURIComponent(id)}/notes`, {
        notes: progressNote,
      })
      setMessage(t(data.message))
      setProgressNote('')
      reload()
    } catch (requestError) {
      setActionError(t(requestError.response?.data?.message || 'Could not save this progress note.'))
    } finally {
      setBusy('')
    }
  }

  const uploadEvidence = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    if (!files.length) {
      setActionError(t('Choose at least one resolution image to upload.'))
      return
    }
    const formData = new FormData()
    for (const file of files) formData.append('images', file)
    setBusy('upload')
    setActionError('')
    setMessage('')
    try {
      const { data } = await api.post(
        `/complaints/${encodeURIComponent(id)}/resolution-images`,
        formData,
      )
      setMessage(t(data.message))
      setFiles([])
      form.reset()
      reload()
    } catch (requestError) {
      setActionError(t(requestError.response?.data?.message || 'Could not upload resolution images.'))
    } finally {
      setBusy('')
    }
  }

  if (loading) return <PageMessage message={t('Loading assigned complaint…')} />
  if (error) {
    return (
      <PageMessage
        message={error}
        action={
          <>
            <button className="font-semibold underline" onClick={reload} type="button">{t('Try again')}</button>
            <Link className="font-semibold text-emerald-800 underline" to="/officer/dashboard">{t('Assigned complaints')}</Link>
          </>
        }
      />
    )
  }

  const statusTarget = nextStatus[complaint.status]
  const remainingImages = Math.max(0, 5 - complaint.resolutionImages.length)

  return (
    <main className="mx-auto max-w-5xl px-5 py-9 sm:py-12">
      <Link className="text-sm font-semibold text-emerald-800 hover:underline" to="/officer/dashboard">
        ← {t('Back to assigned complaints')}
      </Link>
      <div className="mt-5">
        <ComplaintInformation complaint={complaint} showCitizen />
      </div>

      {(message || actionError) && (
        <p className={`mt-5 rounded-lg p-3 text-sm ${actionError ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-900'}`} role={actionError ? 'alert' : 'status'}>
          {actionError || message}
        </p>
      )}

      <section className="mt-6 grid gap-5 lg:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">{t('Update case status')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('Each change is timestamped and attributed to your officer account.')}
          </p>
          {statusTarget ? (
            <form className="mt-4" onSubmit={changeStatus}>
              <label className="block text-sm font-medium text-slate-700">
                {t(statusTarget === 'Awaiting Verification' ? 'Resolution notes (required)' : 'Progress note (optional)')}
                <textarea className={textareaClass} maxLength={500} minLength={statusTarget === 'Awaiting Verification' ? 5 : undefined} onChange={(event) => setStatusNote(event.target.value)} required={statusTarget === 'Awaiting Verification'} value={statusNote} />
              </label>
              <button className="mt-4 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60" disabled={Boolean(busy)} type="submit">
                {busy === 'status' ? t('Updating…') : t('Move to {{status}}', { status: t(statusTarget) })}
              </button>
            </form>
          ) : (
            <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              {t('No further officer status change is available from {{status}}.', { status: t(complaint.status) })}
            </p>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">{t('Add progress note')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{t('Keep the citizen and administrator informed with a dated case update.')}</p>
          <form className="mt-4" onSubmit={addNote}>
            <label className="block text-sm font-medium text-slate-700">
              {t('Note')}
              <textarea className={textareaClass} maxLength={500} minLength={1} onChange={(event) => setProgressNote(event.target.value)} required value={progressNote} />
            </label>
            <button className="mt-4 rounded-lg border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60" disabled={Boolean(busy)} type="submit">
              {busy === 'note' ? t('Saving…') : t('Add note')}
            </button>
          </form>
        </article>
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">{t('Resolution evidence')}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {t('Upload JPEG, PNG or WEBP photos.')}
          {' '}
          {t('{{remaining}} of 5 resolution image slots remain.', { remaining: remainingImages })}
        </p>
        <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={uploadEvidence}>
          <label className="min-w-0 flex-1 text-sm font-medium text-slate-700">
            {t('Select images')}
            <input
              accept="image/jpeg,image/png,image/webp"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              disabled={remainingImages === 0 || Boolean(busy)}
              multiple
              onChange={(event) => setFiles(Array.from(event.target.files || []))}
              type="file"
            />
          </label>
          <button className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50" disabled={!files.length || remainingImages === 0 || Boolean(busy)} type="submit">
            {busy === 'upload' ? t('Uploading…') : t('Upload evidence')}
          </button>
        </form>
        {files.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            {t('{{count}} file(s) selected', { count: files.length })}
          </p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-semibold text-slate-900">{t('Assigned complaint history')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('Status changes and work notes, with responsible user and timestamp.')}</p>
        <div className="mt-6">
          <ComplaintTimeline timeline={complaint.timeline} />
        </div>
      </section>
    </main>
  )
}

const textareaClass = 'mt-1.5 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100'

function PageMessage({ message, action }) {
  return (
    <main className="mx-auto flex min-h-[55vh] flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="text-lg text-slate-700" role="status">{message}</p>
      <div className="flex flex-wrap justify-center gap-4">{action}</div>
    </main>
  )
}

export default OfficerComplaintDetails
