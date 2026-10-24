import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  FileText,
  Fingerprint,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Settings,
  ShieldCheck,
  User,
  Users,
  Wallet,
} from "lucide-react";
import { useSession } from "../lib/session.js";
import { useConnection, useSnapshot } from "../lib/usePortal.js";
import { supabase } from "../lib/supabase.js";
import { isOwner } from "../lib/config.js";
import { Wordmark, ThemeButton } from "./PublicShell.jsx";
import { CreditNotice, DataState, SupportingPhoto } from "./Common.jsx";
import { NotificationBell } from "./Notifications.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import MfaGate from "./MfaGate.jsx";
import SupportWidget from "./SupportWidget.jsx";

const customerNav = [
  ["/dashboard", "Overview", LayoutDashboard],
  ["/dashboard/cards", "Virtual cards", CreditCard],
  ["/dashboard/transfer", "Transfers", ArrowLeftRight],
  ["/dashboard/requests", "Deposits & withdrawals", Wallet],
  ["/dashboard/transactions", "Transactions", FileText],
  ["/dashboard/payments", "Recipients & schedules", CalendarClock],
  ["/dashboard/insights", "Insights", BarChart3],
  ["/dashboard/security", "Security & biometrics", Fingerprint],
  ["/dashboard/support", "Account support", MessageCircle],
  ["/dashboard/profile", "Profile", User],
];
const ownerNav = [
  ["/admin", "Overview", LayoutDashboard],
  ["/admin/customers", "Customer approvals", Users],
  ["/admin/treasury", "Currency treasuries", Wallet],
  ["/admin/credit", "Deposits & withdrawals", ClipboardCheck],
  ["/admin/ledger", "Ledger", FileText],
  ["/admin/support", "Customer conversations", MessageCircle],
  ["/admin/security", "Audit & access", ShieldCheck],
  ["/admin/settings", "Settings", Settings],
];
export function RequireAccount({ owner = false }) {
  const session = useSession();
  const location = useLocation();
  if (!session.ready || session.loading)
    return (
      <div role="status" className="flex min-h-dvh items-center justify-center">
        Checking secure account access…
      </div>
    );
  if (!session.user)
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (session.error || !session.profile)
    return (
      <div role="alert" className="mx-auto max-w-xl p-8">
        <h1 className="text-2xl font-bold">
          Account access could not be loaded
        </h1>
        <p className="mt-3 text-sm">
          {session.error || "The account profile is unavailable."}
        </p>
        <Link to="/support" className="mt-4 block underline">
          Contact support
        </Link>
      </div>
    );
  if (owner && !isOwner(session.profile))
    return <Navigate to="/dashboard" replace />;
  if (!owner && isOwner(session.profile))
    return <Navigate to="/admin" replace />;
  return <AccountShell owner={owner} />;
}
export default function AccountShell({ owner }) {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const connection = useConnection();
  const query = useSnapshot(owner);
  // Only customers have notifications; the owner console has its own audit view.
  const unread = owner ? 0 : Number(query.data?.notifications?.unread || 0);
  const nav = owner ? ownerNav : customerNav;
  const signOut = async () => {
    useSession
      .getState()
      .set({ user: null, profile: null, ready: true, aal: "aal1" });
    await supabase.auth.signOut({ scope: "local" });
    navigate("/login", { replace: true });
  };
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <Wordmark />
          <div className="flex items-center gap-2">
            <Badge tone={owner ? "gold" : "navy"} size="sm">
              {owner ? "Owner" : session.profile.status}
            </Badge>
            {owner ? null : (
              <NotificationBell
                unread={unread}
                onClick={() => navigate("/dashboard/insights")}
              />
            )}
            <ThemeButton />
            <button
              onClick={signOut}
              className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 sm:px-6">
        <aside className="sticky top-[76px] hidden h-[calc(100dvh-76px)] w-56 shrink-0 flex-col border-r border-border pb-6 pr-4 pt-6 lg:flex">
          <p className="mb-4 text-[10px] font-semibold uppercase tracking-[.18em] text-muted-foreground">
            {owner ? "Owner workspace" : "Account workspace"}
          </p>
          <nav aria-label="Account navigation" className="space-y-1">
            {nav.map(([to, label, Icon]) => (
              <NavLink
                to={to}
                key={to}
                end={to === "/admin" || to === "/dashboard"}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-3 text-xs font-semibold ${isActive ? "bg-navy-800 text-white" : "text-muted-foreground hover:bg-secondary"}`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-auto border-t border-border pt-4">
            <p className="truncate text-xs font-semibold">
              {session.profile.full_name}
            </p>
            <p className="mt-1 truncate text-2xs text-muted-foreground">
              {session.profile.email}
            </p>
            <Link to="/" className="mt-3 block text-xs underline">
              Public homepage
            </Link>
          </div>
        </aside>
        <main className="min-w-0 flex-1 pb-32 pt-6">
          <nav
            aria-label="Mobile account navigation"
            className="mb-5 flex gap-2 overflow-x-auto pb-2 lg:hidden"
          >
            {nav.map(([to, label]) => (
              <NavLink
                to={to}
                key={to}
                end={to === "/admin" || to === "/dashboard"}
                className={({ isActive }) =>
                  `shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${isActive ? "bg-navy-800 text-white" : "bg-secondary text-muted-foreground"}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          {owner && session.aal !== "aal2" ? (
            <MfaGate />
          ) : (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-gold-600">
                    {owner ? "Private owner access" : "Your AAUB account"}
                  </p>
                  <h1 className="text-2xl font-bold tracking-tight">
                    {nav.find(([to]) => to === location.pathname)?.[1] ||
                      "Account workspace"}
                  </h1>
                </div>
                <Link to="/support" className="text-xs font-medium underline">
                  Contact support
                </Link>
              </div>
              <SupportingPhoto
                src={
                  location.pathname.includes("ledger") ||
                  location.pathname.includes("transactions")
                    ? "/images/scene-statement.webp"
                    : location.pathname.includes("security")
                      ? "/images/scene-security.webp"
                      : "/images/scene-team.webp"
                }
              />
              {connection.data?.announcement ? (
                <p
                  role="status"
                  className="mb-4 rounded-xl bg-gold-500/10 p-3 text-xs"
                >
                  {connection.data.announcement}
                </p>
              ) : null}
              {connection.data?.maintenance ? (
                <p
                  role="status"
                  className="mb-4 rounded-xl bg-warning/10 p-3 text-xs"
                >
                  Customer monetary operations are paused for maintenance.
                </p>
              ) : null}
              {!/\/(profile|support|security|settings|customers)$/.test(
                location.pathname,
              ) ? (
                <div className="mb-5">
                  <CreditNotice />
                </div>
              ) : null}
              <DataState query={query}>
                <Outlet context={{ snapshot: query.data, query, owner }} />
              </DataState>
            </>
          )}
        </main>
      </div>
      <SupportWidget />
    </div>
  );
}
