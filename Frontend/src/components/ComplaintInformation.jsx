import ComplaintStatusBadge from './ComplaintStatusBadge'
import ImageGallery from './ImageGallery'
import { useTranslation } from 'react-i18next'

function ComplaintInformation({ complaint, showCitizen = false }) {
  const { t, i18n } = useTranslation()
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-semibold tracking-wide text-slate-500">
            {complaint.complaintId}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {complaint.title}
          </h1>
          <p className="mt-2 text-sm text-slate-600">          {t(complaint.category)}</p>
        </div>
        <ComplaintStatusBadge status={complaint.status} />
      </div>

      <div className="mt-6 grid gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">
        <Detail label={t('Submitted')} value={formatDate(complaint.submittedAt || complaint.createdAt, i18n.resolvedLanguage)} />
        <Detail label={t('Priority')} value={t(complaint.priority)} />
        {complaint.assignedAt && (
          <Detail label={t('Assigned')} value={formatDate(complaint.assignedAt, i18n.resolvedLanguage)} />
        )}
        {complaint.resolutionDeadline && (
          <>
            <Detail label={t('Resolution deadline')} value={formatDate(complaint.resolutionDeadline, i18n.resolvedLanguage)} />
            <Detail label={t('SLA status')} value={t(complaint.slaStatus || 'active')} />
          </>
        )}
        {complaint.resolutionSubmittedAt && (
          <Detail label={t('Resolution submitted')} value={formatDate(complaint.resolutionSubmittedAt, i18n.resolvedLanguage)} />
        )}
        {complaint.verifiedAt && (
          <Detail label={t('Resolution verified')} value={formatDate(complaint.verifiedAt, i18n.resolvedLanguage)} />
        )}
        {complaint.department && (
          <Detail label={t('Department')} value={complaint.department} />
        )}
        {showCitizen && complaint.citizen && (
          <Detail
            label={t('Submitted by')}
            value={`${complaint.citizen.name} · ${complaint.citizen.email}`}
          />
        )}
        {complaint.assignedOfficer && (
          <Detail
            label={t('Assigned officer')}
            value={complaint.assignedOfficer.name || t('Officer')}
          />
        )}
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {t('Description')}
          </p>
          <p className="mt-1 whitespace-pre-wrap leading-7 text-slate-800">
            {complaint.description}
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {t('Address')}
          </p>
          <address className="mt-1 not-italic leading-6 text-slate-800">
            {complaint.address}
            <br />
            {complaint.area}, {complaint.city}
            <br />
            {complaint.district}, {complaint.state} {complaint.pincode}
          </address>
        </div>
      </div>
      <ImageGallery images={complaint.images} title={t('Reported photos')} />
      <ImageGallery images={complaint.resolutionImages} title={t('Resolution photos')} />
    </section>
  )
}

function Detail({ label, value }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-sm text-slate-800">{value}</p>
    </div>
  )
}

function formatDate(value, language) {
  return new Intl.DateTimeFormat(language === 'ta' ? 'ta-IN' : 'en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default ComplaintInformation
