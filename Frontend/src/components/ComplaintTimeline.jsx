import ComplaintStatusBadge from './ComplaintStatusBadge'
import { useTranslation } from 'react-i18next'

function formatTimelineDate(value, language) {
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function ComplaintTimeline({ timeline = [] }) {
  const { t, i18n } = useTranslation()
  if (timeline.length === 0) {
    return <p className="text-sm text-slate-600">{t('No timeline updates yet.')}</p>
  }

  return (
    <ol className="space-y-5">
      {timeline.map((entry, index) => (
        <li className="relative flex gap-4" key={`${entry.timestamp}-${index}`}>
          <span
            aria-hidden="true"
            className="mt-1 size-3 shrink-0 rounded-full bg-emerald-700 ring-4 ring-emerald-50"
          />
          {index < timeline.length - 1 && (
            <span
              aria-hidden="true"
              className="absolute left-[5px] top-5 h-[calc(100%+0.5rem)] w-px bg-slate-200"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <ComplaintStatusBadge status={entry.newStatus} />
              <span className="text-xs text-slate-500">
                {formatTimelineDate(entry.timestamp, i18n.resolvedLanguage)}
              </span>
            </div>
            <p className="mt-2 text-sm font-medium text-slate-800">
              {entry.action === 'submitted'
                ? 'Complaint submitted'
                : entry.action === 'assigned'
                  ? 'Complaint assigned'
                  : entry.action === 'note_added'
                    ? 'Progress note added'
                      : entry.action === 'ai_reviewed'
                        ? 'AI classification reviewed'
                        : entry.action === 'resolution_submitted'
                          ? 'Resolution submitted for verification'
                          : entry.action === 'resolution_disputed'
                            ? 'Citizen disputed resolution'
                            : entry.action === 'verification_reviewed'
                              ? 'Administrator reviewed resolution'
                    : 'Status updated'}
              {entry.updatedBy?.name ? ` ${t('by {{name}}', { name: entry.updatedBy.name })}` : ''}
            </p>
            {entry.assignedOfficer?.name && (
              <p className="mt-1 text-sm text-slate-600">
                {t('Assigned to {{name}}.', { name: entry.assignedOfficer.name })}
              </p>
            )}
            {entry.previousStatus && entry.previousStatus !== entry.newStatus && (
              <p className="mt-1 text-sm text-slate-600">
                {t('Changed from {{previous}} to {{next}}.', {
                  previous: t(entry.previousStatus),
                  next: t(entry.newStatus),
                })}
              </p>
            )}
            {entry.notes && <p className="mt-1 text-sm text-slate-600">{entry.notes}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}

export default ComplaintTimeline
