import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/auth/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import AdminDashboardPage from './pages/AdminDashboardPage'
import AuthCallbackPage from './pages/AuthCallbackPage'
import CreateEventPage from './pages/CreateEventPage'
import EventDashboardPage from './pages/EventDashboardPage'
import InvitePreviewPage from './pages/InvitePreviewPage'
import JoinEventPage from './pages/JoinEventPage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import OrganizationDashboardPage from './pages/OrganizationDashboardPage'
import UserDashboardPage from './pages/UserDashboardPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['user']}>
                <UserDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/events/new"
            element={
              <ProtectedRoute allowedRoles={['user', 'organization', 'admin']}>
                <CreateEventPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/events/join"
            element={
              <ProtectedRoute allowedRoles={['user', 'organization', 'admin']}>
                <JoinEventPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/events/:eventId"
            element={
              <ProtectedRoute allowedRoles={['user', 'organization', 'admin']}>
                <EventDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route path="/invite/:inviteCode" element={<InvitePreviewPage />} />

          <Route
            path="/organization/dashboard"
            element={
              <ProtectedRoute allowedRoles={['organization']}>
                <OrganizationDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
