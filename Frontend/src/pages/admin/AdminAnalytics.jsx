import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTranslation } from 'react-i18next'
import api from '../../services/api'

const reportTypes = ['complaints', 'departments', 'officers', 'sla', 'resolutions']

function AdminAnalytics() {
  const { t, i18n } = useTranslation()
  const [range, setRange] = useState({ from: '', to: '' })
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState('')
  const [downloadMessage, setDownloadMessage] = useState('')

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/admin/analytics', {
        params: { from: range.from || undefined, to: range.to || undefined },
      })
      setAnalytics(data)
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not load analytics.'))
    } finally {
      setLoading(false)
    }
  }, [range.from, range.to, t])

  useEffect(() => {
    void loadAnalytics()
  }, [loadAnalytics])

  const dateParams = useMemo(
    () => ({ from: range.from || undefined, to: range.to || undefined }),
    [range.from, range.to],
  )

  const downloadReport = async (type, format) => {
    const downloadKey = `${type}-${format}`
    setDownloading(downloadKey)
    setDownloadMessage('')
    setError('')
    try {
      const response = await api.get(`/admin/reports/${type}`, {
        params: { ...dateParams, format },
        responseType: 'blob',
      })
      const url = URL.createObjectURL(response.data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `civicpulse-${type}-report.${format}`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      if (response.headers['x-report-truncated'] === 'true') {
        setDownloadMessage(t('Report contains the first {{count}} records; narrow the date range for a complete export.', { count: 50000 }))
      } else {
        setDownloadMessage(t('Report downloaded.'))
      }
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not download report.'))
    } finally {
      setDownloading('')
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-9 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">{t('Administrator workspace')}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{t('Advanced analytics')}</h1>
          <p className="mt-2 text-slate-600">{t('Complaint, service-level and resolution performance from MongoDB records.')}</p>
        </div>
        <a className="text-sm font-semibold text-emerald-800 hover:underline" href="/admin/dashboard">{t('Back to dashboard')}</a>
      </header>

      <section className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="text-sm font-medium text-slate-700">
          {t('From')}
          <input
            className="mt-1 block rounded-lg border border-slate-300 px-3 py-2"
            onChange={(event) => setRange((value) => ({ ...value, from: event.target.value }))}
            type="date"
            value={range.from}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t('To')}
          <input
            className="mt-1 block rounded-lg border border-slate-300 px-3 py-2"
            onChange={(event) => setRange((value) => ({ ...value, to: event.target.value }))}
            type="date"
            value={range.to}
          />
        </label>
        <button
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          disabled={loading}
          onClick={() => void loadAnalytics()}
          type="button"
        >
          {t('Apply date range')}
        </button>
      </section>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>}
      {downloadMessage && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{downloadMessage}</p>}
      {loading && !analytics ? (
        <p className="py-16 text-center text-slate-600" role="status">{t('Loading analytics…')}</p>
      ) : analytics ? (
        <>
          <section aria-label={t('Analytics summary')} className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label={t('Total complaints')} value={analytics.stats.total} />
            <Metric label={t('Resolved complaints')} value={analytics.stats.resolved} />
            <Metric label={t('Resolution rate')} value={`${analytics.stats.resolutionRate}%`} />
            <Metric label={t('Average resolution time')} value={formatHours(analytics.stats.averageResolutionHours, t)} />
            <Metric label={t('SLA compliance')} value={`${analytics.stats.slaComplianceRate}%`} />
            <Metric label={t('Overdue complaints')} value={analytics.stats.overdue} />
            <Metric label={t('SLA breaches')} value={analytics.stats.breached} />
            <Metric label={t('Disputed resolutions')} value={analytics.stats.disputed} />
          </section>

          <section className="mt-6 grid gap-5 lg:grid-cols-2">
            <ChartPanel title={t('Daily complaint activity')}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.daily}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line dataKey="count" name={t('Complaints')} stroke="#047857" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title={t('Weekly complaint trends')} empty={!analytics.weekly.length}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.weekly}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name={t('Complaints')} fill="#059669" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title={t('Monthly complaint trends')}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.monthly}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name={t('Complaints')} fill="#0f766e" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>
            <DistributionPanel title={t('Complaint categories')} data={analytics.categories} />
            <DistributionPanel title={t('Priority distribution')} data={analytics.priorities} />
            <DistributionPanel title={t('Severity distribution')} data={analytics.severities} />
            <DistributionPanel title={t('SLA status')} data={analytics.sla} />
          </section>

          <section className="mt-6 grid gap-5 lg:grid-cols-2">
            <PerformanceTable title={t('Department performance')} rows={analytics.departments} t={t} />
            <PerformanceTable title={t('Officer performance')} rows={analytics.officers} t={t} />
          </section>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">{t('Citizen verification statistics')}</h2>
            <div className="mt-3 flex flex-wrap gap-3">
              {analytics.verification.map(({ _id, count }) => (
                <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm" key={_id}>
                  {t(_id)}: {count}
                </span>
              ))}
            </div>
          </section>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">{t('Download reports')}</h2>
            <p className="mt-1 text-sm text-slate-600">{t('Reports use the selected date range. Complaint exports omit citizen contact details and precise addresses.')}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {reportTypes.flatMap((type) => (
                ['csv', 'pdf'].map((format) => (
                  <button
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    disabled={Boolean(downloading)}
                    key={`${type}-${format}`}
                    onClick={() => void downloadReport(type, format)}
                    type="button"
                  >
                    {downloading === `${type}-${format}`
                      ? t('Preparing report…')
                      : t('Download {{type}} {{format}}', {
                          type: t(type),
                          format: format.toUpperCase(),
                        })}
                  </button>
                ))
              ))}
            </div>
          </section>
        </>
      ) : (
        <p className="py-10 text-center text-slate-500">{t('No analytics data is available.')}</p>
      )}
      <p className="mt-5 text-xs text-slate-500">
        {t('Weekly activity is grouped by ISO week; daily, weekly and monthly charts are limited to the latest 30 days, 12 weeks and 12 months within the selected range.')}
      </p>
      <p className="mt-2 text-xs text-slate-400">{t('Display language')}: {i18n.resolvedLanguage}</p>
    </main>
  )
}

function Metric({ label, value }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
    </article>
  )
}

function ChartPanel({ title, children, empty = false }) {
  const { t } = useTranslation()
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <div className="mt-4 h-64">
        {empty ? (
          <p className="flex h-full items-center justify-center text-sm text-slate-500">
            {t('No records for this period.')}
          </p>
        ) : children}
      </div>
    </article>
  )
}

function DistributionPanel({ title, data }) {
  const { t } = useTranslation()
  const max = data.reduce((largest, item) => Math.max(largest, item.count), 1)
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {data.length ? (
        <ul className="mt-4 space-y-3">
          {data.map(({ _id, count }) => (
            <li key={_id || 'unspecified'}>
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span>{t(_id || 'Unspecified')}</span>
                <span className="tabular-nums text-slate-500">{count}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-700" style={{ width: `${Math.max(3, (count / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-slate-500">{t('No records for this period.')}</p>}
    </article>
  )
}

function PerformanceTable({ title, rows, t }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <h2 className="p-5 font-semibold text-slate-900">{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{t('Name')}</th>
              <th className="px-4 py-3">{t('Total complaints')}</th>
              <th className="px-4 py-3">{t('Resolved')}</th>
              <th className="px-4 py-3">{t('SLA met')}</th>
              <th className="px-4 py-3">{t('Average resolution time')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.officerId || row.name}>
                <td className="px-4 py-3 font-medium text-slate-800">{row.name || t('Unspecified')}</td>
                <td className="px-4 py-3 tabular-nums">{row.total}</td>
                <td className="px-4 py-3 tabular-nums">{row.resolved}</td>
                <td className="px-4 py-3 tabular-nums">{row.slaMet}</td>
                <td className="px-4 py-3">{formatHours(row.averageResolutionHours, t)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td className="px-4 py-6 text-center text-slate-500" colSpan="5">{t('No records for this period.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </article>
  )
}

function formatHours(value, t) {
  return value == null ? t('Not available') : t('{{count}} hours', { count: Number(value.toFixed(1)) })
}

export default AdminAnalytics
