import { useState } from 'react'
import { Link } from 'react-router-dom'
import ComplaintFilters from '../../components/ComplaintFilters'
import ComplaintStatusBadge from '../../components/ComplaintStatusBadge'
import Pagination from '../../components/Pagination'
import useComplaintList from '../../hooks/useComplaintList'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import { useTranslation } from 'react-i18next'

const initialFilters = { search: '', category: '', status: '', from: '', to: '', sort: 'newest' }
const summaryStatuses = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Awaiting Verification',
  'Resolution Disputed',
  'Resolved',
  'Rejected',
]

function formatDate(value, language) {
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function AdminComplaints() {
  const { t, i18n } = useTranslation()
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const { complaints, pagination, stats, loading, error, retry } = useComplaintList(
    '/admin/complaints',
    page,
    filters,
  )
  useRealtimeEvent('complaint:updated', retry)

  const applyFilters = (nextFilters) => {
    setFilters(nextFilters)
    setPage(1)
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-10 sm:py-14">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
          {t('Administrator workspace')}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
          {t('Complaint review')}
        </h1>
        <p className="mt-2 text-slate-600">
          {t('Search, filter, assign and track citizen reports across their full lifecycle.')}
        </p>
      </div>

      {stats && (
        <section aria-label={t('Complaint statistics')} className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label={t('Total complaints')} value={stats.total} />
          {summaryStatuses.map((status) => (
            <StatCard key={status} label={t(status)} value={stats.byStatus[status] || 0} />
          ))}
        </section>
      )}

      <div className="mt-7">
        <ComplaintFilters filters={filters} includeSort onApply={applyFilters} />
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
          {t('Loading complaints…')}
        </p>
      ) : complaints.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <h2 className="text-lg font-semibold text-slate-900">{t('No complaints found')}</h2>
          <p className="mt-2 text-sm text-slate-600">
            {t('No database records match the current search and filters.')}
          </p>
        </section>
      ) : (
        <>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-[850px] w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">{t('Complaint')}</th>
                  <th className="px-5 py-4 font-semibold">{t('Citizen')}</th>
                  <th className="px-5 py-4 font-semibold">{t('Category')}</th>
                  <th className="px-5 py-4 font-semibold">{t('Status')}</th>
                  <th className="px-5 py-4 font-semibold">{t('Assigned officer')}</th>
                  <th className="px-5 py-4 font-semibold">{t('Submitted')}</th>
                  <th className="px-5 py-4 font-semibold">{t('Details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints.map((complaint) => (
                  <tr className="align-top" key={complaint._id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{complaint.title}</p>
                      <p className="mt-1 text-xs text-slate-500">{complaint.complaintId}</p>
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      <p>{complaint.citizen?.name || t('Citizen account unavailable')}</p>
                      {complaint.citizen?.email && (
                        <p className="mt-1 text-xs text-slate-500">{complaint.citizen.email}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-slate-700">{t(complaint.category)}</td>
                    <td className="px-5 py-4">
                      <ComplaintStatusBadge status={complaint.status} />
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      {complaint.assignedOfficer?.name || t('Unassigned')}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-slate-600">
                      {formatDate(complaint.submittedAt || complaint.createdAt, i18n.resolvedLanguage)}
                    </td>
                    <td className="px-5 py-4">
                      <Link
                        className="font-semibold text-emerald-800 hover:underline"
                        to={`/admin/complaints/${complaint.complaintId}`}
                      >
                        {t('Review')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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

function StatCard({ label, value }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
    </article>
  )
}

export default AdminComplaints
