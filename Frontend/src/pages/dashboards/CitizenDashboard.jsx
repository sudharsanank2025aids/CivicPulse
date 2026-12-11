import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useTranslation } from 'react-i18next'

function CitizenDashboard() {
  const { user } = useAuth()
  const { t } = useTranslation()

  return (
    <main className="mx-auto max-w-6xl px-5 py-12">
      <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
        {t('Citizen dashboard')}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
        {t('Welcome, {{name}}', { name: user.name })}
      </h1>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">{t('Your civic reports')}</h2>
        <p className="mt-2 max-w-2xl leading-7 text-slate-600">
          {t('Submit a public issue or review the status and timeline of reports you have already submitted.')}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            className="inline-flex rounded-lg bg-emerald-700 px-4 py-2.5 font-medium text-white hover:bg-emerald-800"
            to="/complaints/new"
          >
            {t('Submit a complaint')}
          </Link>
          <Link
            className="inline-flex rounded-lg border border-slate-300 px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50"
            to="/complaints"
          >
            {t('My complaints')}
          </Link>
        </div>
      </section>
    </main>
  )
}

export default CitizenDashboard
