import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import api from '../../services/api'
import AdminAiInsights from '../admin/AdminAiInsights'
import AdminPublicAnnouncements from '../../components/AdminPublicAnnouncements'

const initialForm = { name: '', email: '', password: '' }
const AdminDashboardCharts = lazy(() => import('./AdminDashboardCharts'))

function AdminDashboard() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [officerForm, setOfficerForm] = useState(initialForm)
  const [editingOfficer, setEditingOfficer] = useState('')
  const [accountBusy, setAccountBusy] = useState(false)
  const [accountError, setAccountError] = useState('')
  const [accountMessage, setAccountMessage] = useState('')
  const [citizens, setCitizens] = useState([])
  const [citizenPage, setCitizenPage] = useState(1)
  const [citizenPagination, setCitizenPagination] = useState(null)
  const [citizenSearch, setCitizenSearch] = useState('')
  const [citizenQuery, setCitizenQuery] = useState('')
  const [citizenLoading, setCitizenLoading] = useState(true)
  const [citizenError, setCitizenError] = useState('')

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/admin/dashboard')
      setDashboard(data)
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not load the admin dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [t])

  const loadCitizens = useCallback(async () => {
    setCitizenLoading(true)
    setCitizenError('')
    try {
      const { data } = await api.get('/admin/citizens', {
        params: { page: citizenPage, limit: 10, search: citizenQuery || undefined },
      })
      setCitizens(data.accounts)
      setCitizenPagination(data.pagination)
    } catch (requestError) {
      setCitizenError(t(requestError.response?.data?.message || 'Could not load citizen accounts.'))
    } finally {
      setCitizenLoading(false)
    }
  }, [citizenPage, citizenQuery, t])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])
  useEffect(() => {
    loadCitizens()
  }, [loadCitizens])
  useRealtimeEvent('complaint:updated', loadDashboard)

  const statusChart = useMemo(
    () =>
      dashboard
        ? Object.entries(dashboard.stats.byStatus)
            .filter(([, value]) => value > 0)
            .map(([name, value]) => ({ name: t(name), value }))
        : [],
    [dashboard, t],
  )

  const submitOfficer = async (event) => {
    event.preventDefault()
    setAccountBusy(true)
    setAccountError('')
    setAccountMessage('')
    try {
      const payload = { ...officerForm }
      if (editingOfficer && !payload.password) delete payload.password
      const response = editingOfficer
        ? await api.patch(`/admin/officers/${editingOfficer}`, payload)
        : await api.post('/admin/officers', payload)
      setAccountMessage(t(response.data.message))
      setOfficerForm(initialForm)
      setEditingOfficer('')
      await loadDashboard()
    } catch (requestError) {
      setAccountError(t(
        requestError.response?.data?.errors?.[0]?.message ||
          requestError.response?.data?.message ||
          'Could not save this officer account.',
      ))
    } finally {
      setAccountBusy(false)
    }
  }

  const editOfficer = (officer) => {
    setEditingOfficer(officer._id)
    setOfficerForm({ name: officer.name, email: officer.email, password: '' })
    setAccountError('')
    setAccountMessage('')
  }

  const toggleOfficer = async (officer) => {
    setAccountBusy(true)
    setAccountError('')
    setAccountMessage('')
    try {
      const { data } = await api.patch(`/admin/officers/${officer._id}`, {
        isActive: !officer.isActive,
      })
      setAccountMessage(t(data.message))
      await loadDashboard()
    } catch (requestError) {
      setAccountError(t(requestError.response?.data?.message || 'Could not update this officer.'))
    } finally {
      setAccountBusy(false)
    }
  }

  const searchCitizens = (event) => {
    event.preventDefault()
    setCitizenPage(1)
    setCitizenQuery(citizenSearch.trim())
  }

  const toggleCitizen = async (citizen) => {
    setCitizenError('')
    try {
      await api.patch(`/admin/citizens/${citizen._id}/status`, {
        isActive: !citizen.isActive,
      })
      await loadCitizens()
    } catch (requestError) {
      setCitizenError(t(requestError.response?.data?.message || 'Could not update this citizen.'))
    }
  }

  const stats = dashboard?.stats

  return (
    <main className="mx-auto max-w-7xl px-5 py-9 sm:py-12">
      <div className="grid items-start gap-7 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <nav aria-label={t('Administrator dashboard')} className="sticky top-6 rounded-2xl bg-slate-900 p-3 text-sm text-white shadow-sm">
          <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-emerald-300">{t('Workspace')}</p>
          <DashboardNavLink href="#admin-overview">{t('Overview')}</DashboardNavLink>
          <DashboardNavLink href="#complaint-activity">{t('Complaint activity')}</DashboardNavLink>
          <DashboardNavLink href="/admin/complaints">{t('Complaint queue')}</DashboardNavLink>
          <DashboardNavLink href="/admin/sla">{t('SLA monitoring')}</DashboardNavLink>
          <DashboardNavLink href="/admin/analytics">{t('Analytics & reports')}</DashboardNavLink>
          <DashboardNavLink href="#officer-management">{t('Officer management')}</DashboardNavLink>
          <DashboardNavLink href="#citizen-management">{t('Citizen accounts')}</DashboardNavLink>
          <DashboardNavLink href="#public-announcements">{t('Public announcements')}</DashboardNavLink>
        </nav>
      </aside>
      <div className="min-w-0">
      <nav aria-label={t('Administrator dashboard')} className="mb-5 flex gap-2 overflow-x-auto rounded-xl bg-slate-900 p-2 lg:hidden">
        <DashboardNavLink href="#admin-overview">{t('Overview')}</DashboardNavLink>
        <DashboardNavLink href="/admin/complaints">{t('Queue')}</DashboardNavLink>
        <DashboardNavLink href="/admin/sla">{t('SLA')}</DashboardNavLink>
        <DashboardNavLink href="/admin/analytics">{t('Analytics')}</DashboardNavLink>
        <DashboardNavLink href="#officer-management">{t('Officers')}</DashboardNavLink>
        <DashboardNavLink href="#citizen-management">{t('Citizens')}</DashboardNavLink>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
            {t('CivicPulse · Administration')}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {t('Welcome, {{name}}', { name: user.name })}
          </h1>
          <p className="mt-2 text-slate-600">{t('Live service activity and account management.')}</p>
        </div>
        <Link
          className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          to="/admin/complaints"
        >
          {t('Open complaint queue')}
        </Link>
      </div>

      {error && <ErrorBanner error={error} onRetry={loadDashboard} />}
      {loading && !dashboard ? (
        <p className="py-16 text-center text-slate-600" role="status">{t('Loading dashboard data…')}</p>
      ) : stats ? (
        <>
          <section aria-label={t('CivicPulse overview')} className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" id="admin-overview">
            <StatCard label={t('Registered citizens')} value={stats.citizens} tone="emerald" />
            <StatCard label={t('Total complaints')} value={stats.complaints} />
            <StatCard label={t('Pending review')} value={stats.pending} tone="amber" />
            <StatCard label={t('In progress')} value={stats.inProgress} tone="blue" />
            <StatCard label={t('Awaiting verification')} value={stats.awaitingVerification} tone="amber" />
            <StatCard label={t('Resolution disputed')} value={stats.disputed} tone="red" />
            <StatCard label={t('Resolved')} value={stats.resolved} tone="green" />
            <StatCard label={t('Rejected')} value={stats.rejected} tone="red" />
          </section>

          <Suspense fallback={<ChartLoading />}>
            <AdminDashboardCharts monthly={dashboard.monthly} statusChart={statusChart} />
          </Suspense>
          <AdminAiInsights />
          <AdminPublicAnnouncements />

          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" id="complaint-activity">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">{t('Recent complaint activity')}</h2>
                <p className="mt-1 text-sm text-slate-500">{t('Most recently submitted or updated reports')}</p>
              </div>
              <Link className="text-sm font-semibold text-emerald-800 hover:underline" to="/admin/complaints">
                {t('View all complaints')}
              </Link>
            </div>
            {dashboard.recent.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-3 pr-4">{t('Complaint')}</th>
                      <th className="py-3 pr-4">{t('Citizen')}</th>
                      <th className="py-3 pr-4">{t('Status')}</th>
                      <th className="py-3 pr-4">{t('Officer')}</th>
                      <th className="py-3">{t('Updated')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dashboard.recent.map((item) => (
                      <tr key={item._id}>
                        <td className="py-3 pr-4">
                          <Link className="font-medium text-slate-900 hover:text-emerald-800" to={`/admin/complaints/${item.complaintId}`}>
                            {item.title}
                          </Link>
                          <p className="text-xs text-slate-500">{item.complaintId} · {t(item.category)}</p>
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{item.citizen?.name || t('Unavailable')}</td>
                        <td className="py-3 pr-4"><StatusPill status={item.status} /></td>
                        <td className="py-3 pr-4 text-slate-700">{item.assignedOfficer?.name || t('Unassigned')}</td>
                        <td className="py-3 whitespace-nowrap text-slate-600">{formatDate(item.updatedAt, i18n.resolvedLanguage)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyMessage text="No complaint activity yet." />
            )}
          </section>

          <section className="mt-6 grid gap-6 xl:grid-cols-[0.8fr_1.2fr]" id="officer-management">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="font-semibold text-slate-900">
              {t(editingOfficer ? 'Edit officer account' : 'Create officer account')}
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {t('Provision staff access or update an existing officer. Password changes require the officer to sign in again.')}
              </p>
              <form className="mt-5 grid gap-4" onSubmit={submitOfficer}>
                <label className="text-sm font-medium text-slate-700">
                  {t('Full name')}
                  <input autoComplete="name" className={inputClass} maxLength={80} minLength={2} onChange={(event) => setOfficerForm({ ...officerForm, name: event.target.value })} required value={officerForm.name} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  {t('Email address')}
                  <input autoComplete="email" className={inputClass} onChange={(event) => setOfficerForm({ ...officerForm, email: event.target.value })} required type="email" value={officerForm.email} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  {t(editingOfficer ? 'New password (optional)' : 'Initial password')}
                  <input autoComplete="new-password" className={inputClass} minLength={8} onChange={(event) => setOfficerForm({ ...officerForm, password: event.target.value })} required={!editingOfficer} type="password" value={officerForm.password} />
                </label>
                {accountError && <p className="text-sm text-red-700" role="alert">{accountError}</p>}
                {accountMessage && <p className="text-sm text-emerald-800" role="status">{accountMessage}</p>}
                <div className="flex flex-wrap gap-2">
                  <button className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60" disabled={accountBusy} type="submit">
                    {t(accountBusy ? 'Saving…' : editingOfficer ? 'Save changes' : 'Create officer')}
                  </button>
                  {editingOfficer && (
                    <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700" onClick={() => { setEditingOfficer(''); setOfficerForm(initialForm) }} type="button">
                      {t('Cancel edit')}
                    </button>
                  )}
                </div>
              </form>
            </article>

            <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">{t('Officer workload & performance')}</h2>
                  <p className="mt-1 text-sm text-slate-500">{t('Assigned volume, active cases and resolutions')}</p>
                </div>
              </div>
              {dashboard.officers.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="py-3 pr-4">{t('Officer')}</th>
                        <th className="py-3 pr-4">{t('Assigned')}</th>
                        <th className="py-3 pr-4">{t('Active')}</th>
                        <th className="py-3 pr-4">{t('Resolved')}</th>
                        <th className="py-3">{t('Account')}</th>
                        <th className="py-3">{t('Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dashboard.officers.map((officer) => (
                        <tr key={officer._id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-slate-900">{officer.name}</p>
                            <p className="text-xs text-slate-500">{officer.email}</p>
                          </td>
                          <td className="py-3 pr-4 tabular-nums">{officer.workload.total}</td>
                          <td className="py-3 pr-4 tabular-nums">{officer.workload.active}</td>
                          <td className="py-3 pr-4 tabular-nums">{officer.workload.resolved}</td>
                          <td className="py-3 pr-4"><StatusPill status={officer.isActive ? 'Active' : 'Inactive'} /></td>
                          <td className="py-3">
                            <div className="flex gap-3 whitespace-nowrap">
                              <button className="font-medium text-emerald-800 hover:underline" onClick={() => editOfficer(officer)} type="button">{t('Edit')}</button>
                              <button className="font-medium text-slate-700 hover:underline disabled:opacity-50" disabled={accountBusy} onClick={() => toggleOfficer(officer)} type="button">
                                {t(officer.isActive ? 'Deactivate' : 'Activate')}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyMessage text={t('No officer accounts have been created.')} />
              )}
            </article>
          </section>

          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" id="citizen-management">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">{t('Citizen accounts')}</h2>
                <p className="mt-1 text-sm text-slate-500">{t('Find accounts and revoke access when necessary.')}</p>
              </div>
              <form className="flex w-full gap-2 sm:w-auto" onSubmit={searchCitizens}>
                <input aria-label={t('Search citizen accounts')} className={`${inputClass} min-w-0 sm:w-72`} maxLength={100} onChange={(event) => setCitizenSearch(event.target.value)} placeholder={t('Search name or email')} value={citizenSearch} />
                <button className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" type="submit">{t('Search')}</button>
              </form>
            </div>
            {citizenError && <p className="mt-4 text-sm text-red-700" role="alert">{citizenError}</p>}
            {citizenLoading ? (
              <p className="py-8 text-center text-sm text-slate-500" role="status">{t('Loading citizen accounts…')}</p>
            ) : citizens.length ? (
              <>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr><th className="py-3 pr-4">{t('Citizen')}</th><th className="py-3 pr-4">{t('Registered')}</th><th className="py-3 pr-4">{t('Account')}</th><th className="py-3">{t('Action')}</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {citizens.map((citizen) => (
                        <tr key={citizen._id}>
                          <td className="py-3 pr-4"><p className="font-medium text-slate-900">{citizen.name}</p><p className="text-xs text-slate-500">{citizen.email}</p></td>
                          <td className="py-3 pr-4 text-slate-600">{formatDate(citizen.createdAt, i18n.resolvedLanguage)}</td>
                          <td className="py-3 pr-4"><StatusPill status={citizen.isActive ? 'Active' : 'Inactive'} /></td>
                          <td className="py-3"><button className="font-medium text-slate-700 hover:underline" onClick={() => toggleCitizen(citizen)} type="button">{t(citizen.isActive ? 'Deactivate' : 'Activate')}</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {citizenPagination?.totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-end gap-3 text-sm">
                    <button className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-50" disabled={citizenPage <= 1} onClick={() => setCitizenPage((page) => page - 1)} type="button">{t('Previous')}</button>
                    <span className="text-slate-600">{t('Page {{page}} of {{total}}', { page: citizenPage, total: citizenPagination.totalPages })}</span>
                    <button className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-50" disabled={citizenPage >= citizenPagination.totalPages} onClick={() => setCitizenPage((page) => page + 1)} type="button">{t('Next')}</button>
                  </div>
                )}
              </>
            ) : (
              <EmptyMessage text={t(citizenQuery ? 'No citizens match this search.' : 'No citizen accounts yet.')} />
            )}
          </section>
        </>
      ) : (
        !error && <EmptyMessage text={t('Dashboard data is not available.')} />
      )}
      </div>
      </div>
    </main>
  )
}

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100'

function StatCard({ label, value, tone = 'slate' }) {
  const tones = {
    slate: 'border-slate-200 bg-white text-slate-900',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    amber: 'border-amber-200 bg-amber-50 text-amber-950',
    blue: 'border-sky-200 bg-sky-50 text-sky-950',
    green: 'border-green-200 bg-green-50 text-green-950',
    red: 'border-red-200 bg-red-50 text-red-950',
  }
  return (
    <article className={`rounded-xl border p-4 shadow-sm ${tones[tone]}`}>
      <p className="text-xs font-medium leading-5 opacity-75">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value ?? '—'}</p>
    </article>
  )
}

function StatusPill({ status }) {
  const { t } = useTranslation()
  const active = status === 'Active' || status === 'Resolved'
  const inactive = status === 'Inactive' || status === 'Rejected'
  const classes = active
    ? 'bg-emerald-50 text-emerald-800'
    : inactive
      ? 'bg-slate-100 text-slate-700'
      : 'bg-amber-50 text-amber-800'
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${classes}`}>{t(status)}</span>
}

function ChartLoading() {
  const { t } = useTranslation()
  return <div className="mt-6 grid min-h-80 place-items-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500" role="status">{t('Loading charts…')}</div>
}

function EmptyMessage({ text }) {
  return <p className="py-8 text-center text-sm text-slate-500">{text}</p>
}

function DashboardNavLink({ href, children }) {
  const { t } = useTranslation()
  const externalRoute = href.startsWith('/')
  const className = 'block whitespace-nowrap rounded-lg px-3 py-2 font-medium text-slate-100 hover:bg-white/10 hover:text-white'
  return externalRoute
    ? <Link className={className} to={href}>{typeof children === 'string' ? t(children) : children}</Link>
    : <a className={className} href={href}>{typeof children === 'string' ? t(children) : children}</a>
}

function ErrorBanner({ error, onRetry }) {
  const { t } = useTranslation()
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">
      <span>{t(error)}</span>
      <button className="font-semibold underline" onClick={onRetry} type="button">{t('Try again')}</button>
    </div>
  )
}

function formatDate(value, language) {
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default AdminDashboard
