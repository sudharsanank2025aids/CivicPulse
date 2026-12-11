const statusStyles = {
  Submitted: 'bg-slate-100 text-slate-700',
  'Under Review': 'bg-violet-100 text-violet-800',
  Assigned: 'bg-blue-100 text-blue-800',
  'In Progress': 'bg-cyan-100 text-cyan-800',
  'Awaiting Verification': 'bg-violet-100 text-violet-800',
  'Resolution Disputed': 'bg-rose-100 text-rose-800',
  Resolved: 'bg-emerald-100 text-emerald-800',
  Rejected: 'bg-red-100 text-red-800',
  Reopened: 'bg-amber-100 text-amber-800',
}

function ComplaintStatusBadge({ status }) {
  const { t } = useTranslation()
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[status] || 'bg-slate-100 text-slate-700'}`}
    >
      {t(status)}
    </span>
  )
}

export default ComplaintStatusBadge
import { useTranslation } from 'react-i18next'

