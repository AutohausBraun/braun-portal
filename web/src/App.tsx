import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { AppLayout } from '@/components/AppLayout'
import { Button } from '@/components/ui/button'
import { AuthProvider, useAuth } from '@/lib/auth'
import { accessFor } from '@/lib/auth-rules'
import { adminOnlyPath } from '@/lib/navigation'
import { supabase } from '@/lib/supabase'
import { AbsencesPage } from '@/pages/AbsencesPage'
import { AuditPage } from '@/pages/AuditPage'
import { LoginPage } from '@/pages/LoginPage'
import { MyVacationPage } from '@/pages/MyVacationPage'
import { NewPasswordPage } from '@/pages/NewPasswordPage'
import { RequestsPage } from '@/pages/RequestsPage'
import { SECTIONS, SectionPage } from '@/pages/SectionPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { StartPage } from '@/pages/StartPage'
import { MyCalendarPage } from '@/pages/MyCalendarPage'
import { TeamCalendarPage } from '@/pages/TeamCalendarPage'
import { TeamsPage } from '@/pages/TeamsPage'
import { UsersPage } from '@/pages/UsersPage'

/** Zeigt die Unterseiten nur mit Anmeldung, Seiten aus dem Admin-Menü nur Admins. */
function Protected({ adminOnly = false }: { adminOnly?: boolean }) {
  const { session, role, problem } = useAuth()
  if (session === undefined) return null
  if (session && problem) return <NoProfile message={problem} />
  const access = accessFor(session ? role : null, adminOnly)
  if (access === 'login') return <Navigate to="/login" replace />
  if (access === 'start') return <Navigate to="/" replace />
  return <Outlet />
}

/** Anmeldung hat geklappt, aber das Backend kennt kein Profil dazu (oder ist nicht erreichbar). */
function NoProfile({ message }: { message: string }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background px-6 text-center">
      <h1 className="text-lg font-bold text-text-strong">Das Portal kann gerade nicht geöffnet werden</h1>
      <p className="max-w-sm text-text-muted">{message}</p>
      <Button variant="outline" onClick={() => supabase.auth.signOut()}>Abmelden</Button>
    </main>
  )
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
              <Route path="/kalender" element={<TeamCalendarPage />} />
              <Route path="/urlaub" element={<MyVacationPage />} />
              <Route path="/mein-kalender" element={<MyCalendarPage />} />
              <Route path="/antraege" element={<RequestsPage />} />
              <Route path="/krankmeldungen" element={<AbsencesPage kind="sick" />} />
              <Route element={<Protected adminOnly />}>
                <Route path="/verwaltung/nutzer" element={<UsersPage />} />
                <Route path="/teams" element={<TeamsPage />} />
                <Route path="/verwaltung/einstellungen" element={<SettingsPage />} />
                <Route path="/verwaltung/protokoll" element={<AuditPage />} />
                <Route path="/schulungen" element={<AbsencesPage kind="training" />} />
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
