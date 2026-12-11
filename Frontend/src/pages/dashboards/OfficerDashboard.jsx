import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ComplaintStatusBadge from '../../components/ComplaintStatusBadge'
import Pagination from '../../components/Pagination'
import { COMPLAINT_STATUSES } from '../../constants/complaints'
import { useAuth } from '../../context/AuthContext'
import useComplaintList from '../../hooks/useComplaintList'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import api from '../../services/api'
import { useTranslation } from 'react-i18next'

const initialFilters = { search: '', status: '', sort: 'updated' }

function OfficerDashboard() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState('')
  const [statsLoading, setStatsLoading] = useState(true)
  const [filters, setFilters] = useState(initialFilters)
  const [draft, setDraft] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const { complaints, pagination, loading, error, retry } = useComplaintList(
    '/officer/complaints',
    page,
    filters,
  )

  const loadStats = useCallback(async () => {
    setStatsLoading(true)
    setStatsError('')
    try {
      const { data } = await api.get('/officer/dashboard')
      setStats(data.stats)
    } catch (requestError) {
      setStatsError(t(requestError.response?.data?.message || 'Could not load assigned work totals.'))
    } finally {
      setStatsLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadStats()
  }, [loadStats])
  useRealtimeEvent('complaint:updated', loadStats)

  const applyFilters = (event) => {
    event.preventDefault()
    setFilters({ ...draft, search: draft.search.trim() })
    setPage(1)
  }

  const clearFilters = () => {
    setDraft(initialFilters)
    setFilters(initialFilters)
    setPage(1)
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-9 sm:py-12">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
          {t('Officer workspace')}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
          {t('Welcome, {{name}}', { name: user.name })}
        </h1>
        <p className="mt-2 text-slate-600">{t('Your assigned cases, field notes and resolution activity.')}</p>
      </div>

      {statsError && <p className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">{statsError}</p>}
      <section aria-label={t('Assigned complaint totals')} className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <StatCard label={t('Assigned complaints')} value={statsLoading ? '…' : stats?.total} />
        <StatCard label={t('Pending action')} value={statsLoading ? '…' : stats?.pending} tone="amber" />
        <StatCard label={t('In progress')} value={statsLoading ? '…' : stats?.inProgress} tone="blue" />
        <StatCard label={t('Awaiting verification')} value={statsLoading ? '…' : stats?.awaitingVerification} tone="amber" />
        <StatCard label={t('Resolution disputed')} value={statsLoading ? '…' : stats?.disputed} tone="amber" />
        <StatCard label={t('Resolved')} value={statsLoading ? '…' : stats?.resolved} tone="green" />
      </section>

      <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="font-semibold text-slate-900">{t('Assigned complaints')}</h2>
          <p className="mt-1 text-sm text-slate-500">{t('Only reports assigned to your account appear here.')}</p>
        </div>
        <form className="mt-5 grid gap-3 sm:grid-cols-[1fr_13rem_auto_auto]" onSubmit={applyFilters}>
          <label className="text-sm font-medium text-slate-700">
            {t('Search')}
            <input className={inputClass} maxLength={100} onChange={(event) => setDraft({ ...draft, search: event.target.value })} placeholder={t('Complaint ID, title or location')} value={draft.search} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('Status')}
            <select className={inputClass} onChange={(event) => setDraft({ ...draft, status: event.target.value })} value={draft.status}>
              <option value="">{t('All statuses')}</option>
              {COMPLAINT_STATUSES.map((status) => <option key={status} value={status}>{t(status)}</option>)}
            </select>
          </label>
          <button className="self-end rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800" type="submit">{t('Apply')}</button>
          <button className="self-end rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={clearFilters} type="button">{t('Clear')}</button>
        </form>

        {error && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">
            <span>{error}</span>
            <button className="font-semibold underline" onClick={retry} type="button">{t('Try again')}</button>
          </div>
        )}
        {loading ? (
          <p className="py-12 text-center text-slate-600" role="status">{t('Loading assigned complaints…')}</p>
        ) : complaints.length ? (
          <>
            <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{t('Complaint')}</th>
                    <th className="px-4 py-3">{t('Category')}</th>
                    <th className="px-4 py-3">{t('Location')}</th>
                    <th className="px-4 py-3">{t('Status')}</th>
                    <th className="px-4 py-3">{t('Last updated')}</th>
                    <th className="px-4 py-3">{t('Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {complaints.map((complaint) => (
                    <tr key={complaint._id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{complaint.title}</p>
                        <p className="text-xs text-slate-500">{complaint.complaintId}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{t(complaint.category)}</td>
                      <td className="px-4 py-3 text-slate-700">{complaint.area}, {complaint.city}</td>
                      <td className="px-4 py-3"><ComplaintStatusBadge status={complaint.status} /></td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(complaint.updatedAt, i18n.resolvedLanguage)}</td>
                      <td className="px-4 py-3">
                        <Link className="font-semibold text-emerald-800 hover:underline" to={`/officer/complaints/${complaint.complaintId}`}>{t('Open case')}</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalPages={pagination.totalPages} onChange={setPage} />
          </>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
            <h3 className="font-semibold text-slate-900">{t('No assigned complaints')}</h3>
            <p className="mt-2 text-sm text-slate-600">{t('New cases assigned by an administrator will appear here.')}</p>
          </div>
        )}
      </section>
    </main>
  )
}

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100'

function StatCard({ label, value, tone = 'slate' }) {
  const classes = {
    slate: 'border-slate-200 bg-white text-slate-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-950',
    blue: 'border-sky-200 bg-sky-50 text-sky-950',
    green: 'border-green-200 bg-green-50 text-green-950',
  }
  return (
    <article className={`rounded-xl border p-4 shadow-sm ${classes[tone]}`}>
      <p className="text-sm opacity-75">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value ?? 0}</p>
    </article>
  )
}

function formatDate(value, language) {
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default OfficerDashboard
