import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ComplaintInformation from '../../components/ComplaintInformation'
import ComplaintTimeline from '../../components/ComplaintTimeline'
import useComplaint from '../../hooks/useComplaint'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import api from '../../services/api'
import { useTranslation } from 'react-i18next'

function ComplaintDetails() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { complaint, loading, error, reload } = useComplaint('/complaints', id)
  const [verificationNotes, setVerificationNotes] = useState('')
  const [verificationError, setVerificationError] = useState('')
  const [verificationMessage, setVerificationMessage] = useState('')
  const [verificationBusy, setVerificationBusy] = useState(false)
  useRealtimeEvent('complaint:updated', reload)

  const submitVerification = async (action) => {
    if (action === 'confirm' && !window.confirm(t('Confirm that the reported issue is resolved?'))) return
    setVerificationBusy(true)
    setVerificationError('')
    setVerificationMessage('')
    try {
      const { data } = await api.patch(`/complaints/${encodeURIComponent(id)}/verification`, {
        action,
        notes: verificationNotes,
      })
      setVerificationMessage(t(data.message))
      setVerificationNotes('')
      reload()
    } catch (requestError) {
      setVerificationError(
        requestError.response?.data?.errors?.[0]?.message ||
          requestError.response?.data?.message ||
          t('Could not submit resolution feedback.'),
      )
    } finally {
      setVerificationBusy(false)
    }
  }

  if (loading) {
    return <PageMessage message={t('Loading complaint details…')} />
  }
  if (error) {
    return (
      <PageMessage
        message={error}
        action={
          <>
            <button className="font-semibold underline" onClick={reload} type="button">
              {t('Try again')}
            </button>
            <Link className="font-semibold text-emerald-800 underline" to="/complaints">
              {t('My complaints')}
            </Link>
          </>
        }
      />
    )
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <Link className="text-sm font-semibold text-emerald-800 hover:underline" to="/complaints">
        ← {t('Back to my complaints')}
      </Link>
      <div className="mt-5">
        <ComplaintInformation complaint={complaint} />
      </div>
      {complaint.status === 'Awaiting Verification' && (
        <section className="mt-6 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-lg font-semibold text-slate-900">{t('Verify the reported resolution')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('Review the officer’s notes and evidence. Confirm only if the issue has been resolved; otherwise report what remains outstanding for administrator review.')}
          </p>
          {verificationError && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">
              {verificationError}
            </p>
          )}
          {verificationMessage && (
            <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
              {verificationMessage}
            </p>
          )}
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t('Feedback (required when disputing)')}
            <textarea
              className="mt-1.5 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2.5"
              maxLength={500}
              minLength={5}
              onChange={(event) => setVerificationNotes(event.target.value)}
              value={verificationNotes}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              disabled={verificationBusy}
              onClick={() => void submitVerification('confirm')}
              type="button"
            >
              {t('Confirm resolution')}
            </button>
            <button
              className="rounded-lg border border-rose-300 px-4 py-2.5 text-sm font-semibold text-rose-800 disabled:opacity-60"
              disabled={verificationBusy || verificationNotes.trim().length < 5}
              onClick={() => void submitVerification('dispute')}
              type="button"
            >
              {t('Report unresolved issue')}
            </button>
          </div>
        </section>
      )}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t('Complaint timeline')}</h2>
            <p className="mt-1 text-sm text-slate-600">
              {t('Status changes recorded for this complaint.')}
            </p>
          </div>
          <Link
            className="text-sm font-semibold text-emerald-800 hover:underline"
            to={`/complaints/${complaint.complaintId}/track`}
          >
            {t('Open tracking view')}
          </Link>
        </div>
        <div className="mt-6">
          <ComplaintTimeline timeline={complaint.timeline} />
        </div>
      </section>
    </main>
  )
}

function PageMessage({ message, action }) {
  return (
    <main className="mx-auto flex min-h-[55vh] max-w-3xl flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="text-lg text-slate-700" role="status">{message}</p>
      <div className="flex flex-wrap justify-center gap-4">{action}</div>
    </main>
  )
}

export default ComplaintDetails
