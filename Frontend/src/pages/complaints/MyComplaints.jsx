import { useState } from 'react'
import { Link } from 'react-router-dom'
import ComplaintFilters from '../../components/ComplaintFilters'
import ComplaintStatusBadge from '../../components/ComplaintStatusBadge'
import Pagination from '../../components/Pagination'
import useComplaintList from '../../hooks/useComplaintList'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import { useTranslation } from 'react-i18next'

const initialFilters = { search: '', category: '', status: '', from: '', to: '' }

function formatDate(value, language) {
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : undefined, { dateStyle: 'medium' }).format(
    new Date(value),
  )
}

function MyComplaints() {
  const { t, i18n } = useTranslation()
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const { complaints, pagination, loading, error, retry } = useComplaintList(
    '/complaints/my',
    page,
    filters,
  )
  useRealtimeEvent('complaint:updated', retry)

  const applyFilters = (nextFilters) => {
    setFilters(nextFilters)
    setPage(1)
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
            {t('Citizen services')}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {t('My complaints')}
          </h1>
          <p className="mt-2 text-slate-600">
            {t('Search and track the public issues you have submitted.')}
          </p>
        </div>
        <Link
          className="inline-flex justify-center rounded-lg bg-emerald-700 px-4 py-2.5 font-medium text-white hover:bg-emerald-800"
          to="/complaints/new"
        >
          {t('Submit a complaint')}
        </Link>
      </div>

      <div className="mt-7">
        <ComplaintFilters filters={filters} onApply={applyFilters} />
      </div>

      {error && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">
          <span>{error}</span>
          <button className="font-semibold underline" onClick={retry} type="button">
            {t('Try again')}
          </button>
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-slate-600" role="status">
          {t('Loading your complaints…')}
        </p>
      ) : complaints.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <h2 className="text-lg font-semibold text-slate-900">{t('No complaints found')}</h2>
          <p className="mt-2 text-sm text-slate-600">
            {t('Change your filters or submit a new public issue.')}
          </p>
        </section>
      ) : (
        <>
          <p className="mt-6 text-sm text-slate-600">
            {pagination.total} {t(pagination.total === 1 ? 'complaint' : 'complaints')}
          </p>
          <div className="mt-3 space-y-3">
            {complaints.map((complaint) => (
              <article
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                key={complaint._id}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-slate-500">
                      {complaint.complaintId}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900">
                      {complaint.title}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {t(complaint.category)} · {complaint.area}, {complaint.city}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      {t('Submitted')} {formatDate(complaint.submittedAt || complaint.createdAt, i18n.resolvedLanguage)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-3">
                    <ComplaintStatusBadge status={complaint.status} />
                    <Link
                      className="text-sm font-semibold text-emerald-800 hover:underline"
                      to={`/complaints/${complaint.complaintId}`}
                    >
                      {t('Details')}
                    </Link>
                    <Link
                      className="text-sm font-semibold text-emerald-800 hover:underline"
                      to={`/complaints/${complaint.complaintId}/track`}
                    >
                      {t('Track')}
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={pagination.totalPages}
            onChange={setPage}
          />
        </>
      )}
    </main>
  )
}

export default MyComplaints
