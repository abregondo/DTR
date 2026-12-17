import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { GuestRoute, ProtectedRoute } from './components/RouteGuards'
import { FullPageSpinner } from './components/Spinner'
import { AuthProvider } from './context/AuthContext'
import { AttendanceHistoryPage } from './pages/AttendanceHistory'
import { DailyTimeRecordPage } from './pages/DailyTimeRecord'
import { DashboardPage } from './pages/Dashboard'
import { LoginPage } from './pages/Login'
import { ProfilePage } from './pages/Profile'

const GenerateDtrPage = lazy(() =>
  import('./pages/GenerateDTR').then((m) => ({ default: m.GenerateDtrPage })),
)

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestRoute>
                <LoginPage />
              </GuestRoute>
            }
          />
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/dtr" element={<DailyTimeRecordPage />} />
            <Route path="/history" element={<AttendanceHistoryPage />} />
            <Route
              path="/generate-dtr"
              element={
                <Suspense fallback={<FullPageSpinner />}>
                  <GenerateDtrPage />
                </Suspense>
              }
            />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
