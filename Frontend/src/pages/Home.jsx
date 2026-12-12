import { ArrowRight, ShieldCheck, Users, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import PublicPortal from '../components/PublicPortal'

const roles = [
  {
    icon: Users,
    title: 'Residents',
    description: 'Create a citizen account and access your CivicPulse dashboard.',
  },
  {
    icon: ShieldCheck,
    title: 'Administrators',
    description: 'Sign in with an administrator account created through secure setup.',
  },
  {
    icon: Wrench,
    title: 'Department officers',
    description: 'Sign in with an account invited by a CivicPulse administrator.',
  },
]

function Home() {
  const { t } = useTranslation()
  return (
    <main>
      <section className="bg-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:grid-cols-[1.2fr_0.8fr] md:items-center md:py-28">
          <div className="min-w-0">
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-emerald-700">
              {t('A clearer path to civic action')}
            </p>
            <h1 className="max-w-2xl break-words text-4xl font-semibold leading-tight tracking-tight text-slate-900 md:text-6xl">
              {t('Better neighborhoods start with a conversation.')}
            </h1>
            <p className="mt-6 max-w-xl break-words text-lg leading-8 text-slate-600">
              {t('CivicPulse brings residents and local service teams together to report public issues and follow their progress.')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 font-medium text-white hover:bg-emerald-800"
                to="/register"
              >
                {t('Join as a citizen')} <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                className="rounded-lg border border-slate-300 px-5 py-3 font-medium text-slate-700 hover:bg-slate-50"
                to="/login"
              >
                {t('Sign in')}
              </Link>
            </div>
          </div>
          <div className="min-w-0 break-words rounded-2xl border border-emerald-100 bg-emerald-50 p-7 md:p-9">
            <p className="text-sm font-semibold uppercase tracking-wider text-emerald-800">
              {t('Secure by role')}
            </p>
            <h2 className="mt-3 text-2xl font-semibold text-slate-900">
              {t('The right access for every civic team.')}
            </h2>
            <p className="mt-3 leading-7 text-slate-600">
              {t('Citizen registration is open. Administrator accounts are seeded during setup, and officers are added by administrators.')}
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          {t('One platform, three roles')}
        </h2>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {roles.map(({ icon: Icon, title, description }) => (
            <article
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              key={title}
            >
              <Icon aria-hidden="true" className="size-6 text-emerald-700" />
              <h3 className="mt-4 font-semibold text-slate-900">{t(title)}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{t(description)}</p>
            </article>
          ))}
        </div>
      </section>
      <PublicPortal />
    </main>
  )
}

export default Home
