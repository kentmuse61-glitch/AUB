import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'

import { RequireAuth, RedirectIfAuthed, RequireAdmin } from './components/layout/AppShell.jsx'
import { useUiStore } from './store/uiStore.js'
import { useAuthStore } from './store/authStore.js'

/* Every route is code-split — the initial bundle only carries the shell. */
const Signup = lazy(() => import('./pages/auth/Signup.jsx'))
const Login = lazy(() => import('./pages/auth/Login.jsx'))
const VerifyOtp = lazy(() => import('./pages/auth/VerifyOtp.jsx'))
const ForgotPin = lazy(() => import('./pages/auth/ForgotPin.jsx'))

const Dashboard = lazy(() => import('./pages/dashboard/Dashboard.jsx'))
const Accounts = lazy(() => import('./pages/accounts/Accounts.jsx'))
const Transactions = lazy(() => import('./pages/transactions/Transactions.jsx'))
const Transfer = lazy(() => import('./pages/transfer/Transfer.jsx'))
const Airtime = lazy(() => import('./pages/bills/Airtime.jsx'))
const Bills = lazy(() => import('./pages/bills/Bills.jsx'))
const Cards = lazy(() => import('./pages/cards/Cards.jsx'))
const Loans = lazy(() => import('./pages/loans/Loans.jsx'))
const Mortgage = lazy(() => import('./pages/mortgage/Mortgage.jsx'))
const Invest = lazy(() => import('./pages/invest/Invest.jsx'))
const Profile = lazy(() => import('./pages/profile/Profile.jsx'))
const Notifications = lazy(() => import('./pages/notifications/Notifications.jsx'))
const Security = lazy(() => import('./pages/security/Security.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.jsx'))
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview.jsx'))
const AdminCustomers = lazy(() => import('./pages/admin/AdminCustomers.jsx'))
const AdminLedger = lazy(() => import('./pages/admin/AdminLedger.jsx'))
const AdminCredit = lazy(() => import('./pages/admin/AdminCredit.jsx'))
const AdminCards = lazy(() => import('./pages/admin/AdminCards.jsx'))
const AdminSecurity = lazy(() => import('./pages/admin/AdminSecurity.jsx'))
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings.jsx'))

function RouteFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Loading page">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-gold-500" aria-hidden />
        <p className="text-xs font-medium">Loading…</p>
      </div>
    </div>
  )
}

/** Scrolls to the top on every navigation change. */
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' })
  }, [pathname])
  return null
}

export default function App() {
  // Apply the persisted theme before the first paint of any route.
  const theme = useUiStore((s) => s.theme)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.style.colorScheme = theme
  }, [theme])

  // Restore a locked session's identity is handled by AppShell; here we only
  // need to make sure a hard reload never leaves the UI thinking it is signed in.
  const status = useAuthStore((s) => s.status)
  useEffect(() => {
    if (status === 'locked' && !useAuthStore.getState().accessToken) {
      useAuthStore.setState({ lockedReason: 'session-reload' })
    }
  }, [status])

  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* ---------------- public / auth ---------------- */}
          <Route
            path="/signup"
            element={
              <RedirectIfAuthed>
                <Signup />
              </RedirectIfAuthed>
            }
          />
          <Route
            path="/login"
            element={
              <RedirectIfAuthed>
                <Login />
              </RedirectIfAuthed>
            }
          />
          <Route
            path="/verify-otp"
            element={
              <RedirectIfAuthed>
                <VerifyOtp />
              </RedirectIfAuthed>
            }
          />
          <Route
            path="/forgot-pin"
            element={
              <RedirectIfAuthed>
                <ForgotPin />
              </RedirectIfAuthed>
            }
          />

          {/* ---------------- authenticated ---------------- */}
          <Route element={<RequireAuth />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/transfer" element={<Transfer />} />
            <Route path="/airtime" element={<Airtime />} />
            <Route path="/bills" element={<Bills />} />
            <Route path="/cards" element={<Cards />} />
            <Route path="/loans" element={<Loans />} />
            <Route path="/mortgage" element={<Mortgage />} />
            <Route path="/invest" element={<Invest />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/security" element={<Security />} />

            {/* Staff routes use the same authenticated shell, plus a role gate. */}
            <Route path="/admin" element={<RequireAdmin />}>
              <Route element={<AdminLayout />}>
                <Route index element={<AdminOverview />} />
                <Route path="customers" element={<AdminCustomers />} />
                <Route path="ledger" element={<AdminLedger />} />
                <Route path="credit" element={<AdminCredit />} />
                <Route path="cards" element={<AdminCards />} />
                <Route path="security" element={<AdminSecurity />} />
                <Route path="settings" element={<AdminSettings />} />
              </Route>
            </Route>
          </Route>

          <Route path="/index.html" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  )
}
