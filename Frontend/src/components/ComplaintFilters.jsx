import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../constants/complaints'

const emptyFilters = { search: '', category: '', status: '', from: '', to: '', sort: 'newest' }

function ComplaintFilters({ filters, onApply, includeDates = true, includeSort = false }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(filters)

  useEffect(() => {
    setDraft(filters)
  }, [filters])

  const update = (event) => {
    setDraft((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const submit = (event) => {
    event.preventDefault()
    onApply(draft)
  }

  const clear = () => {
    setDraft(emptyFilters)
    onApply(emptyFilters)
  }

  return (
    <form
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      onSubmit={submit}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium text-slate-700 lg:col-span-2">
          {t('Search')}
          <input
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
            maxLength={100}
            name="search"
            onChange={update}
            placeholder={t('ID, title, description, or area')}
            value={draft.search}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t('Category')}
          <select
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
            name="category"
            onChange={update}
            value={draft.category}
          >
            <option value="">{t('All categories')}</option>
            {COMPLAINT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {t(category)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t('Status')}
          <select
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
            name="status"
            onChange={update}
            value={draft.status}
          >
            <option value="">{t('All statuses')}</option>
            {COMPLAINT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(status)}
              </option>
            ))}
          </select>
        </label>
        {includeSort && (
          <label className="text-sm font-medium text-slate-700">
            {t('Sort by')}
            <select
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
              name="sort"
              onChange={update}
              value={draft.sort || 'newest'}
            >
              <option value="newest">{t('Newest first')}</option>
              <option value="oldest">{t('Oldest first')}</option>
              <option value="updated">{t('Recently updated')}</option>
              <option value="status">{t('Status')}</option>
            </select>
          </label>
        )}
        {includeDates && (
          <>
            <label className="text-sm font-medium text-slate-700">
              {t('From date')}
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                max={draft.to || undefined}
                name="from"
                onChange={update}
                type="date"
                value={draft.from}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              {t('To date')}
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                min={draft.from || undefined}
                name="to"
                onChange={update}
                type="date"
                value={draft.to}
              />
            </label>
          </>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800"
          type="submit"
        >
          {t('Apply filters')}
        </button>
        <button
          className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          onClick={clear}
          type="button"
        >
          {t('Clear')}
        </button>
      </div>
    </form>
  )
}

export default ComplaintFilters
