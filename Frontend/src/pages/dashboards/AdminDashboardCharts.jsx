import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTranslation } from 'react-i18next'

const chartColors = ['#047857', '#0f766e', '#0284c7', '#d97706', '#4f46e5', '#dc2626', '#64748b']

function AdminDashboardCharts({ monthly, statusChart }) {
  const { t, i18n } = useTranslation()
  return (
    <section className="mt-6 grid gap-5 lg:grid-cols-2">
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-semibold text-slate-900">{t('Complaint status breakdown')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('Current totals from MongoDB')}</p>
        {statusChart.length ? (
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusChart}
                  dataKey="value"
                  innerRadius={58}
                  nameKey="name"
                  outerRadius={98}
                  paddingAngle={3}
                >
                  {statusChart.map((entry, index) => (
                    <Cell fill={chartColors[index % chartColors.length]} key={entry.name} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmpty />
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
          {statusChart.map((item, index) => (
            <span className="inline-flex items-center gap-1.5" key={item.name}>
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: chartColors[index % chartColors.length] }}
              />
              {item.name}: {item.value}
            </span>
          ))}
        </div>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-semibold text-slate-900">{t('Monthly submissions')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('Complaint volume over the last six months')}</p>
        {monthly.some((item) => item.count > 0) ? (
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 8, right: 12, bottom: 4, left: -20 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} tickFormatter={(value) => formatMonth(value, i18n.resolvedLanguage)} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip labelFormatter={(value) => formatMonth(value, i18n.resolvedLanguage)} />
                <Bar dataKey="count" fill="#047857" name={t('Complaints')} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmpty />
        )}
      </article>
    </section>
  )
}

function ChartEmpty() {
  const { t } = useTranslation()
  return <div className="grid h-72 place-items-center text-sm text-slate-500">{t('No complaint data for this period.')}</div>
}

function formatMonth(value, language) {
  if (!value) return ''
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : undefined, { month: 'short', year: '2-digit' }).format(new Date(`${value}-01T00:00:00`))
}

export default AdminDashboardCharts
