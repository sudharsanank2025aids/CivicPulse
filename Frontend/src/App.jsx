import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ProtectedRoute, { GuestRoute } from './components/ProtectedRoute'
import SiteHeader from './components/SiteHeader'
import { useAuth } from './context/AuthContext'
const AdminAnalytics = lazy(() => import('./pages/admin/AdminAnalytics'))
const Home = lazy(() => import('./pages/Home'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const AdminDashboard = lazy(() => import('./pages/dashboards/AdminDashboard'))
const CitizenDashboard = lazy(() => import('./pages/dashboards/CitizenDashboard'))
const OfficerDashboard = lazy(() => import('./pages/dashboards/OfficerDashboard'))
const SubmitComplaint = lazy(() => import('./pages/complaints/SubmitComplaint'))
const MyComplaints = lazy(() => import('./pages/complaints/MyComplaints'))
const ComplaintDetails = lazy(() => import('./pages/complaints/ComplaintDetails'))
const ComplaintTracking = lazy(() => import('./pages/complaints/ComplaintTracking'))
const AdminComplaints = lazy(() => import('./pages/admin/AdminComplaints'))
const AdminComplaintDetails = lazy(() => import('./pages/admin/AdminComplaintDetails'))
const AdminSlaDashboard = lazy(() => import('./pages/admin/AdminSlaDashboard'))
const OfficerComplaintDetails = lazy(() => import('./pages/officer/OfficerComplaintDetails'))
const RealtimeNotice = lazy(() => import('./components/RealtimeNotice'))
const CivicAssistant = lazy(() => import('./components/CivicAssistant'))

const dashboardPaths = {
  citizen: '/citizen/dashboard',
  admin: '/admin/dashboard',
  officer: '/officer/dashboard',
}

function DashboardRedirect() {
  const { user } = useAuth()
  return <Navigate to={dashboardPaths[user.role]} replace />
}

function App() {
  const { t } = useTranslation()
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<p className="p-8 text-center" role="status">{t('Loading page…')}</p>}>
        <RealtimeNotice />
        <CivicAssistant />
        <Routes>
          <Route path="/" element={<Home />} />

        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardRedirect />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['citizen']} />}>
          <Route path="/citizen/dashboard" element={<CitizenDashboard />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/sla" element={<AdminSlaDashboard />} />
          <Route
            path="/admin/analytics"
            element={
              <Suspense fallback={<p className="p-8 text-center" role="status">{t('Loading analytics…')}</p>}>
                <AdminAnalytics />
              </Suspense>
            }
          />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={['officer']} />}>
          <Route path="/officer/complaints/:id" element={<OfficerComplaintDetails />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={['officer']} />}>
          <Route path="/officer/dashboard" element={<OfficerDashboard />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['citizen']} />}>
          <Route path="/complaints/new" element={<SubmitComplaint />} />
          <Route path="/complaints" element={<MyComplaints />} />
          <Route path="/complaints/:id" element={<ComplaintDetails />} />
          <Route path="/complaints/:id/track" element={<ComplaintTracking />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin/complaints" element={<AdminComplaints />} />
          <Route path="/admin/complaints/:id" element={<AdminComplaintDetails />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}

export default App
