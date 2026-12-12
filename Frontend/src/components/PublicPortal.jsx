import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../services/api'

function PublicPortal() {
  const { t, i18n } = useTranslation()
  const [data, setData] = useState(null)
  const [announcements, setAnnouncements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const currentLanguage = i18n.resolvedLanguage === 'ta' ? 'ta' : 'en'
  const visibleAnnouncements = announcements.filter(
    (announcement) => announcement.language === currentLanguage,
  )

  useEffect(() => {
    let active = true
    Promise.all([api.get('/public/summary'), api.get('/public/announcements')])
      .then(([summaryResponse, announcementsResponse]) => {
        if (!active) return
        setData(summaryResponse.data)
        setAnnouncements(announcementsResponse.data.announcements)
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              t('Public civic information is temporarily unavailable.'),
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [t])

  return (
    <section className="mx-auto max-w-6xl px-5 py-14" aria-labelledby="public-portal-title">
      <div className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
          {t('Public civic portal')}
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900" id="public-portal-title">
          {t('Civic issues, shared transparently')}
        </h2>
        <p className="mt-3 leading-7 text-slate-600">
          {t('These totals are aggregated from submitted reports. Personal details, precise addresses and private complaint records are not shown.')}
        </p>
      </div>

      {error && <p className="mt-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-900" role="alert">{error}</p>}
      {loading ? (
        <p className="mt-6 text-sm text-slate-600" role="status">{t('Loading public information…')}</p>
      ) : data ? (
        <>
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            <PublicStat label={t('Total complaints')} value={data.stats.total} />
            <PublicStat label={t('Resolved complaints')} value={data.stats.resolved} />
            <PublicStat label={t('Resolution rate')} value={`${data.stats.resolutionRate}%`} />
          </div>

          <div className="mt-7 grid gap-5 lg:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-slate-900">{t('Public issue categories')}</h3>
              {data.categories.length ? (
                <ul className="mt-4 space-y-3">
                  {data.categories.map(({ category, count }) => {
                    const maxCount = data.categories[0].count || 1
                    return (
                      <li key={category}>
                        <div className="mb-1 flex justify-between gap-3 text-sm">
                          <span>{t(category)}</span>
                          <span className="tabular-nums text-slate-500">{count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-700"
                            style={{ width: `${Math.max(3, (count / maxCount) * 100)}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-slate-500">{t('No public issue data yet.')}</p>
              )}
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-slate-900">{t('Recent monthly activity')}</h3>
              {data.monthly.length ? (
                <ul className="mt-4 space-y-3">
                  {data.monthly.map(({ month, count }) => (
                    <li className="flex items-center justify-between gap-4 text-sm" key={month}>
                      <time dateTime={`${month}-01`}>{month}</time>
                      <span className="font-medium tabular-nums">{t('{{count}} complaints', { count })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-slate-500">{t('No public issue data yet.')}</p>
              )}
            </article>
          </div>
        </>
      ) : null}

      <div className="mt-7 grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <article className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
          <h3 className="font-semibold text-emerald-950">{t('Civic awareness')}</h3>
          <ul className="mt-3 list-inside list-disc space-y-2 text-sm leading-6 text-emerald-950">
            <li>{t('Describe the issue clearly and include when and where you observed it.')}</li>
            <li>{t('Share only information relevant to the public issue; avoid including passwords or sensitive personal details.')}</li>
            <li>{t('Use the complaint reference in your account to follow updates and verify a reported resolution.')}</li>
          </ul>
          <p className="mt-3 text-xs leading-5 text-emerald-900">
            {t('General platform guidance only; this portal is not an official emergency or government information service.')}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-semibold text-slate-900">{t('Public announcements')}</h3>
          {visibleAnnouncements.length ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {visibleAnnouncements.map((announcement) => (
                <li className="py-3" key={announcement._id}>
                  <h4 className="font-medium text-slate-900">{announcement.title}</h4>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{announcement.message}</p>
                  <time className="mt-2 block text-xs text-slate-500" dateTime={announcement.publishedAt}>
                    {new Date(announcement.publishedAt).toLocaleDateString(
                      i18n.resolvedLanguage === 'ta' ? 'ta-IN' : 'en-IN',
                    )}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">{t('No public announcements yet.')}</p>
          )}
        </article>
      </div>
    </section>
  )
}

function PublicStat({ label, value }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
    </article>
  )
}

export default PublicPortal
