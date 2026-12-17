import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { AppLayout } from '@/components/AppLayout'
import { AuthProvider, useAuth } from '@/lib/auth'
import { accessFor } from '@/lib/auth-rules'
import { adminOnlyPath } from '@/lib/navigation'
import { LoginPage } from '@/pages/LoginPage'
import { NewPasswordPage } from '@/pages/NewPasswordPage'
import { SECTIONS, SectionPage } from '@/pages/SectionPage'
import { StartPage } from '@/pages/StartPage'
import { UsersPage } from '@/pages/UsersPage'

/** Zeigt die Unterseiten nur mit Anmeldung, Seiten aus dem Admin-Menü nur Admins. */
function Protected({ adminOnly = false }: { adminOnly?: boolean }) {
  const { session, user } = useAuth()
  if (session === undefined) return null
  const access = accessFor(user, adminOnly)
  if (access === 'login') return <Navigate to="/login" replace />
  if (access === 'start') return <Navigate to="/" replace />
  return <Outlet />
}

function Login() {
  const { session } = useAuth()
  if (session === undefined) return null
  return session ? <Navigate to="/" replace /> : <LoginPage />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/passwort-neu" element={<NewPasswordPage />} />
          <Route element={<Protected />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<StartPage />} />
              {Object.keys(SECTIONS).map((path) => (
                <Route key={path} element={<Protected adminOnly={adminOnlyPath(path)} />}>
                  <Route path={path} element={<SectionPage path={path} />} />
                </Route>
              ))}
              <Route element={<Protected adminOnly />}>
                <Route path="/verwaltung/nutzer" element={<UsersPage />} />
              </Route>
              <Route path="/verwaltung" element={<Navigate to="/verwaltung/nutzer" replace />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
