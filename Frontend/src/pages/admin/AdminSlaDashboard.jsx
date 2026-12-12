import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ComplaintStatusBadge from '../../components/ComplaintStatusBadge'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import api from '../../services/api'
import { useTranslation } from 'react-i18next'

const statCards = [
  ['active', 'Active SLAs', 'text-blue-700'],
  ['approaching', 'Approaching deadline', 'text-amber-700'],
  ['overdue', 'Overdue', 'text-rose-700'],
  ['resolvedWithinSla', 'Resolved within SLA', 'text-emerald-700'],
  ['breached', 'SLA breaches', 'text-red-700'],
]

function AdminSlaDashboard() {
  const { t, i18n } = useTranslation()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/admin/sla')
      setData(response.data)
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not load SLA monitoring.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])
  useRealtimeEvent('complaint:updated', load)

  return (
    <main className="mx-auto max-w-7xl px-5 py-9 sm:py-12">
      <Link className="text-sm font-semibold text-emerald-800 hover:underline" to="/admin/dashboard">
        ← {t('Administrator dashboard')}
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
            {t('CivicPulse · Administration')}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {t('SLA monitoring')}
          </h1>
          <p className="mt-2 text-slate-600">
            {t('Deadlines and remaining time are calculated by the server.')}
          </p>
        </div>
        <button
          className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => void load()}
          type="button"
        >
          {t('Refresh')}
        </button>
      </div>

      {error && (
        <div className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">
          {error}
          <button className="ml-3 font-semibold underline" onClick={() => void load()} type="button">
            {t('Try again')}
          </button>
        </div>
      )}
      {loading && !data ? (
        <p className="mt-8 text-slate-600" role="status">{t('Loading SLA data…')}</p>
      ) : data ? (
        <>
          <section aria-label={t('SLA statistics')} className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {statCards.map(([key, label, tone]) => (
              <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" key={key}>
                <p className="text-sm text-slate-600">{label}</p>
                <p className={`mt-2 text-3xl font-semibold ${tone}`}>{data.stats[key]}</p>
              </article>
            ))}
          </section>

          <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-slate-900">{t('Active and at-risk complaints')}</h2>
            </div>
            {data.activeComplaints.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">{t('No active SLA complaints.')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">{t('Complaint')}</th>
                      <th className="px-5 py-3">{t('Status')}</th>
                      <th className="px-5 py-3">{t('Department / officer')}</th>
                      <th className="px-5 py-3">{t('Deadline')}</th>
                      <th className="px-5 py-3">{t('Time remaining')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.activeComplaints.map((complaint) => (
                      <tr key={complaint._id}>
                        <td className="px-5 py-4">
                          <Link
                            className="font-semibold text-emerald-800 hover:underline"
                            to={`/admin/complaints/${complaint.complaintId}`}
                          >
                            {complaint.complaintId}
                          </Link>
                          <p className="mt-1 max-w-xs truncate text-slate-600">{complaint.title}</p>
                        </td>
                        <td className="px-5 py-4"><ComplaintStatusBadge status={complaint.status} /></td>
                        <td className="px-5 py-4 text-slate-700">
                          {complaint.department || t('Unassigned')}
                          <p className="mt-1 text-xs text-slate-500">
                            {complaint.assignedOfficer?.name || t('No officer assigned')}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          {new Date(complaint.resolutionDeadline).toLocaleString(i18n.resolvedLanguage === 'ta' ? 'ta-IN' : undefined)}
                        </td>
                        <td className={`px-5 py-4 font-medium ${complaint.timeRemainingMs <= 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                          {formatRemaining(complaint.timeRemainingMs, t)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="mt-7 grid gap-5 lg:grid-cols-2">
            <PerformanceTable title={t('Department SLA performance')} rows={data.byDepartment} nameKey="_id" />
            <PerformanceTable title={t('Officer SLA performance')} rows={data.byOfficer} nameKey="officer" />
          </div>
          <p className="mt-4 text-xs text-slate-500">
            {t('Data refreshed {{date}}.', { date: new Date(data.generatedAt).toLocaleString(i18n.resolvedLanguage === 'ta' ? 'ta-IN' : undefined) })}
          </p>
        </>
      ) : null}
    </main>
  )
}

function PerformanceTable({ title, rows, nameKey }) {
  const { t } = useTranslation()
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <h2 className="border-b border-slate-100 px-5 py-4 font-semibold text-slate-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">{t('No completed SLA records yet.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">{t('Name')}</th>
                <th className="px-5 py-3">{t('Completed')}</th>
                <th className="px-5 py-3">{t('Within SLA')}</th>
                <th className="px-5 py-3">{t('Breached')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row._id}>
                  <td className="px-5 py-3 font-medium text-slate-800">{row[nameKey] || t('Unassigned')}</td>
                  <td className="px-5 py-3">{row.completed}</td>
                  <td className="px-5 py-3 text-emerald-800">{row.withinSla}</td>
                  <td className="px-5 py-3 text-rose-800">{row.breached}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function formatRemaining(value, t) {
  if (value <= 0) return t('Overdue')
  const hours = Math.floor(value / (60 * 60 * 1000))
  const days = Math.floor(hours / 24)
  return days
    ? t('{{days}}d {{hours}}h', { days, hours: hours % 24 })
    : t('{{hours}}h', { hours })
}

export default AdminSlaDashboard
