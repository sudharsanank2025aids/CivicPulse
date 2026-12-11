import { useTranslation } from 'react-i18next'

function Pagination({ page, totalPages, onChange }) {
  const { t } = useTranslation()
  if (!totalPages || totalPages <= 1) return null

  return (
    <nav
      aria-label={t('Complaint list pages')}
      className="mt-6 flex items-center justify-between gap-4"
    >
      <button
        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        type="button"
      >
        {t('Previous')}
      </button>
      <p className="text-sm text-slate-600" aria-live="polite">
        {t('Page {{page}} of {{total}}', { page, total: totalPages })}
      </p>
      <button
        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        type="button"
      >
        {t('Next')}
      </button>
    </nav>
  )
}

export default Pagination
