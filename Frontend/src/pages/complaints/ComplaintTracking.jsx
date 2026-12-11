import { Link, useParams } from 'react-router-dom'
import ComplaintInformation from '../../components/ComplaintInformation'
import ComplaintTimeline from '../../components/ComplaintTimeline'
import useComplaint from '../../hooks/useComplaint'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import { useTranslation } from 'react-i18next'

function ComplaintTracking() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { complaint, loading, error, reload } = useComplaint('/complaints', id)
  useRealtimeEvent('complaint:updated', reload)

  if (loading) {
    return <PageMessage message={t('Loading complaint tracking…')} />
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
      <Link
        className="text-sm font-semibold text-emerald-800 hover:underline"
        to={`/complaints/${complaint.complaintId}`}
      >
        ← {t('Complaint details')}
      </Link>
      <div className="mt-5">
        <ComplaintInformation complaint={complaint} />
      </div>
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-semibold text-slate-900">{t('Track progress')}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {t('Every recorded status update appears here in order.')}
        </p>
        <div className="mt-6">
          <ComplaintTimeline timeline={complaint.timeline} />
        </div>
      </section>
    </main>
  )
}

function PageMessage({ message, action }) {
  return (
    <main className="mx-auto flex min-h-[55vh] flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="text-lg text-slate-700" role="status">{message}</p>
      <div className="flex flex-wrap justify-center gap-4">{action}</div>
    </main>
  )
}

export default ComplaintTracking
