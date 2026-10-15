import { useState } from "react";
import { Link, Outlet } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronRight,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { usePreferences, useSession } from "../lib/session.js";
import { WHATSAPP_URL, SUPPORT_LABEL, isOwner } from "../lib/config.js";
import SupportWidget from "./SupportWidget.jsx";

export function Wordmark({ light = false }) {
  return (
    <Link
      to="/"
      aria-label="AUB homepage"
      className="flex shrink-0 items-center gap-2.5"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-800 text-gold-400 shadow-soft">
        <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden>
          <path
            d="M5 24L16 7l11 17M10 18h12M16 7v17"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>
        <span
          className={`block text-xl font-bold tracking-[.12em] ${light ? "text-white" : "text-foreground"}`}
        >
          AUB
        </span>
        <span
          className={`block text-[9px] font-semibold uppercase tracking-[.2em] ${light ? "text-white/55" : "text-muted-foreground"}`}
        >
          Account platform
        </span>
      </span>
    </Link>
  );
}
export function ThemeButton() {
  const theme = usePreferences((s) => s.theme);
  const toggle = usePreferences((s) => s.toggleTheme);
  return (
    <button
      onClick={toggle}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      className="rounded-xl p-2.5 text-muted-foreground hover:bg-secondary"
    >
      {theme === "dark" ? (
        <Sun className="h-4.5 w-4.5" />
      ) : (
        <Moon className="h-4.5 w-4.5" />
      )}
    </button>
  );
}
export default function PublicShell() {
  const [menu, setMenu] = useState(false);
  const profile = useSession((s) => s.profile);
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[78px] max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
          <Wordmark />
          <nav
            className="hidden items-center gap-5 text-xs font-medium text-muted-foreground lg:flex"
            aria-label="Public navigation"
          >
            <Link to="/#platform" className="hover:text-foreground">
              The platform
            </Link>
            <Link to="/#security" className="hover:text-foreground">
              Security
            </Link>
            <Link
              to="/assistant"
              className="font-semibold text-navy-800 hover:text-gold-600 dark:text-gold-400"
            >
              Robot assistant
            </Link>
            <Link to="/training" className="hover:text-foreground">
              Staff evaluation
            </Link>
            <Link to="/support" className="hover:text-foreground">
              Contact & support
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeButton />
            <Link
              to={
                profile
                  ? isOwner(profile)
                    ? "/admin"
                    : "/dashboard"
                  : "/login"
              }
              className="hidden rounded-xl px-3 py-2 text-sm font-semibold hover:bg-secondary sm:block"
            >
              {profile ? "My account" : "Sign in"}
            </Link>
            <Link
              to="/signup"
              className="hidden items-center gap-2 rounded-xl bg-navy-800 px-4 py-2.5 text-xs font-semibold text-white sm:inline-flex"
            >
              Request access
              <ChevronRight className="h-3.5 w-3.5 text-gold-400" />
            </Link>
            <button
              onClick={() => setMenu((v) => !v)}
              aria-label={menu ? "Close menu" : "Open menu"}
              aria-expanded={menu}
              className="rounded-xl p-2.5 lg:hidden"
            >
              {menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menu ? (
          <nav
            aria-label="Mobile public navigation"
            className="space-y-1 border-t border-border p-4 lg:hidden"
          >
            {[
              ["The platform", "/#platform"],
              ["Security", "/#security"],
              ["Robot assistant", "/assistant"],
              ["Staff evaluation", "/training"],
              ["Contact & support", "/support"],
              ["Sign in", "/login"],
              ["Request access", "/signup"],
            ].map(([label, to]) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMenu(false)}
                className="block rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-secondary"
              >
                {label}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      <footer className="mt-12 border-t border-border bg-card pb-28 pt-12">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <Wordmark />
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
                Clear accounts. Responsible access. A connected workspace for
                currency account allocation, account records and direct customer
                support.
              </p>
              <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />{" "}
                GHS/USD test balances are non-redeemable internal units with no
                cash value. They are not real bank deposits or cash available
                for payout.
              </p>
            </div>
            <div className="space-y-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Account access
              </p>
              <Link to="/signup" className="block">
                Request an account
              </Link>
              <Link to="/login" className="block">
                Sign in
              </Link>
              <Link to="/admin" className="block">
                Owner access
              </Link>
              <Link to="/training" className="block">
                Staff evaluation · test funds
              </Link>
            </div>
            <div className="space-y-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Support & policies
              </p>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1"
              >
                WhatsApp <ArrowUpRight className="h-3 w-3" />
              </a>
              <p className="num text-xs text-muted-foreground">
                {SUPPORT_LABEL}
              </p>
              <Link to="/privacy" className="block">
                Privacy notice
              </Link>
              <Link to="/terms" className="block">
                Terms of use
              </Link>
            </div>
          </div>
          <div className="mt-10 flex flex-wrap justify-between gap-3 border-t border-border pt-5 text-2xs text-muted-foreground">
            <p>© AUB · Built for Ghana</p>
            <p>
              No real-money deposits, cash withdrawals or payment-card issuing
              are connected.
            </p>
          </div>
        </div>
      </footer>
      <SupportWidget />
    </div>
  );
}
