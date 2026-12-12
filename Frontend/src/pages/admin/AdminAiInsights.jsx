import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import api from '../../services/api'
import { useTranslation } from 'react-i18next'

function AdminAiInsights() {
  const { t } = useTranslation()
  const [insights, setInsights] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadInsights = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/admin/ai/insights')
      setInsights(data)
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not load AI insights.'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadInsights()
  }, [loadInsights])
  useRealtimeEvent('complaint:updated', loadInsights)

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" id="ai-insights">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{t('Gemini · administrator review')}</p>
          <h2 className="mt-1 text-xl font-semibold text-slate-900">{t('AI civic insights')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('Model-generated suggestions from submitted complaint records. Image observations are unverified and require human review.')}
          </p>
        </div>
        <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={loadInsights} type="button">
          {t('Refresh insights')}
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">
          <p>{error}</p>
          <p className="mt-1 text-xs">{t('AI analysis status and these insights require configured server-side Gemini credentials.')}</p>
        </div>
      )}
      {loading && !insights ? (
        <p className="py-10 text-center text-sm text-slate-500" role="status">{t('Loading AI insights…')}</p>
      ) : insights ? (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <InsightStat label={t('AI analyzed')} value={insights.stats.analyzed} />
            <InsightStat label={t('High / critical')} value={insights.stats.highPriority} tone="amber" />
            <InsightStat label={t('Critical cases')} value={insights.stats.critical} tone="red" />
            <InsightStat label={t('Image mismatches to review')} value={insights.stats.imageMismatches} tone="blue" />
            <InsightStat label={t('Analysis pending / failed')} value={`${insights.stats.pending} / ${insights.stats.failed}`} />
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold text-slate-900">{t('AI category distribution')}</h3>
              {insights.categories.length ? (
                <ul className="mt-3 space-y-3">
                  {insights.categories.map((item) => (
                    <li className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-3" key={item.category}>
                      <div>
                        <div className="mb-1 flex justify-between gap-2 text-sm">
                          <span className="truncate text-slate-700">{t(item.category)}</span>
                          <span className="tabular-nums text-slate-500">{item.count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-emerald-700" style={{ width: `${Math.max(4, (item.count / insights.categories[0].count) * 100)}%` }} />
                        </div>
                      </div>
                      <span className="sr-only">{item.category}: {item.count}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState text={t('No completed AI classifications yet.')} />}
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold text-slate-900">{t('Suggested municipal departments')}</h3>
              {insights.departments.length ? (
                <ul className="mt-3 divide-y divide-slate-100">
                  {insights.departments.map((item) => (
                    <li className="flex items-center justify-between gap-3 py-2.5 text-sm" key={item.department}>
                      <span className="text-slate-700">{item.department}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-700">{item.count}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState text={t('No suggested departments yet.')} />}
            </div>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <InsightList
              items={insights.critical}
              title={t('High-priority & critical complaints')}
              emptyText={t('No AI-flagged high-priority cases.')}
              render={(item) => (
                <>
                  <p className="text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {t(item.aiAnalysis.severity || item.priority)} · {item.aiAnalysis.suggestedDepartment || t('Department not suggested')}
                  </p>
                  <p className="mt-1 text-sm leading-5 text-slate-600">{item.aiAnalysis.summary}</p>
                </>
              )}
            />
            <InsightList
              items={insights.mismatches}
              title={t('Possible image / description mismatches')}
              emptyText={t('No potential mismatches flagged.')}
              render={(item) => (
                <>
                  <p className="text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="mt-1 text-sm leading-5 text-slate-600">{item.aiAnalysis.imageAnalysis.description}</p>
                  <p className="mt-1 text-xs text-amber-800">{t('Unverified AI observation · review the uploaded evidence')}</p>
                </>
              )}
            />
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-900">{t('Recently AI-analyzed complaints')}</h3>
            {insights.recentlyAnalyzed.length ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">{t('Complaint')}</th>
                      <th className="py-2 pr-4">{t('Suggested category')}</th>
                      <th className="py-2 pr-4">{t('Department')}</th>
                      <th className="py-2 pr-4">{t('Severity')}</th>
                      <th className="py-2 pr-4">{t('Review')}</th>
                      <th className="py-2">{t('Case')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {insights.recentlyAnalyzed.map((item) => (
                      <tr key={item._id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-900">{item.title}</p>
                          <p className="text-xs text-slate-500">{item.complaintId}</p>
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{t(item.aiAnalysis.suggestedCategory)}</td>
                        <td className="py-3 pr-4 text-slate-700">{item.aiAnalysis.suggestedDepartment}</td>
                        <td className="py-3 pr-4">
                          <span className={item.aiAnalysis.severity === 'Critical' || item.aiAnalysis.severity === 'High' ? 'font-semibold text-red-800' : 'text-slate-700'}>
                            {t(item.aiAnalysis.severity)}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{t(item.aiAnalysis.reviewedAt ? 'Reviewed' : 'Needs review')}</td>
                        <td className="py-3">
                          <Link className="font-semibold text-emerald-800 hover:underline" to={`/admin/complaints/${item.complaintId}`}>{t('Open')}</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState text={t('No completed AI complaint analyses yet.')} />}
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-900">{t('Recommended review actions')}</h3>
            {insights.recommendations.length ? (
              <ul className="mt-3 divide-y divide-slate-100">
                {insights.recommendations.map((item) => (
                  <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between" key={item._id}>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{item.aiAnalysis.recommendedAction}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.complaintId} · {t(item.aiAnalysis.suggestedCategory)} · {item.aiAnalysis.suggestedDepartment}
                      </p>
                    </div>
                    <Link className="shrink-0 text-sm font-semibold text-emerald-800 hover:underline" to={`/admin/complaints/${item.complaintId}`}>
                      {t('Review case')}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState text={t('No AI recommendations yet.')} />}
          </div>
        </>
      ) : (
        !error && <EmptyState text={t('AI insights are not available.')} />
      )}
    </section>
  )
}

function InsightStat({ label, value, tone = 'slate' }) {
  const classes = {
    slate: 'border-slate-200 bg-slate-50 text-slate-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-950',
    red: 'border-red-200 bg-red-50 text-red-950',
    blue: 'border-sky-200 bg-sky-50 text-sky-950',
  }
  return (
    <article className={`rounded-xl border p-3 ${classes[tone]}`}>
      <p className="text-xs leading-5 opacity-75">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </article>
  )
}

function InsightList({ items, title, emptyText, render }) {
  const { t } = useTranslation()
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <h3 className="font-semibold text-slate-900">{title}</h3>
      {items.length ? (
        <ul className="mt-3 divide-y divide-slate-100">
          {items.map((item) => (
            <li className="py-3" key={item._id}>
              {render(item)}
              <Link className="mt-2 inline-flex text-xs font-semibold text-emerald-800 hover:underline" to={`/admin/complaints/${item.complaintId}`}>
                {item.complaintId} · {t('Review')}
              </Link>
            </li>
          ))}
        </ul>
      ) : <EmptyState text={emptyText} />}
    </div>
  )
}

function EmptyState({ text }) {
  return <p className="py-6 text-center text-sm text-slate-500">{text}</p>
}

export default AdminAiInsights
