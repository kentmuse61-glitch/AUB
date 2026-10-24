import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation, Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import PublicShell from "./components/PublicShell.jsx";
import { RequireAccount } from "./components/AccountShell.jsx";
import { usePreferences } from "./lib/session.js";
import { SessionManager } from "./lib/usePortal.js";

const Home = lazy(() => import("./pages/Home.jsx"));
const Auth = lazy(() => import("./pages/Auth.jsx"));
const Verify = lazy(() => import("./pages/Verify.jsx"));
const Support = lazy(() => import("./pages/Support.jsx"));
const Information = lazy(() => import("./pages/Information.jsx"));
const CustomerWorkspace = lazy(() => import("./pages/CustomerWorkspace.jsx"));
const OwnerWorkspace = lazy(() => import("./pages/OwnerWorkspace.jsx"));
const Conversations = lazy(() => import("./pages/Conversations.jsx"));
const Insights = lazy(() => import("./pages/Insights.jsx"));
const Payments = lazy(() => import("./pages/Payments.jsx"));
const Assistant = lazy(() => import("./pages/Assistant.jsx"));
function PageUnavailable() {
  return (
    <section className="mx-auto max-w-2xl px-5 py-20">
      <img
        src="/images/scene-team.webp"
        alt="Ghanaian professionals collaborating"
        className="mb-8 h-40 w-full rounded-2xl object-cover"
      />
      <h1 className="text-3xl font-bold tracking-tight">
        This service is not connected
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        This page is not part of the AAUB account service. Use the navigation
        above, or return to the homepage to find accounts, cards and security.
      </p>
      <Link to="/" className="mt-6 block font-semibold underline">
        Return to the AAUB homepage
      </Link>
    </section>
  );
}
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      requestAnimationFrame(() =>
        document
          .getElementById(hash.slice(1))
          ?.scrollIntoView({ behavior: "smooth" }),
      );
    } else window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, hash]);
  return null;
}
export default function PortalApp() {
  const theme = usePreferences((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  return (
    <>
      <SessionManager />
      <ScrollManager />
      <Suspense
        fallback={
          <div
            role="status"
            className="flex min-h-dvh items-center justify-center gap-3"
          >
            <Loader2 className="h-5 w-5 animate-spin text-gold-500" />
            Loading AAUB…
          </div>
        }
      >
        <Routes>
          <Route element={<PublicShell />}>
            <Route path="/" element={<Home />} />
            {[
              "/login",
              "/signup",
              "/owner-setup",
              "/forgot-password",
              "/reset-password",
              "/auth/callback",
            ].map((path) => (
              <Route key={path} path={path} element={<Auth />} />
            ))}
            <Route path="/verify" element={<Verify />} />
            <Route path="/support" element={<Support />} />
            <Route path="/assistant" element={<Assistant />} />
            {["/privacy", "/terms", "/security"].map((path) => (
              <Route key={path} path={path} element={<Information />} />
            ))}
            <Route path="*" element={<PageUnavailable />} />
          </Route>
          <Route path="/dashboard" element={<RequireAccount />}>
            <Route index element={<CustomerWorkspace />} />
            {[
              "cards",
              "transfer",
              "requests",
              "transactions",
              "profile",
              "security",
            ].map((path) => (
              <Route key={path} path={path} element={<CustomerWorkspace />} />
            ))}
            <Route path="support" element={<Conversations />} />
            <Route path="insights" element={<Insights />} />
            <Route path="payments" element={<Payments />} />
          </Route>
          <Route path="/admin" element={<RequireAccount owner />}>
            <Route index element={<OwnerWorkspace />} />
            {[
              "customers",
              "treasury",
              "credit",
              "ledger",
              "security",
              "settings",
            ].map((path) => (
              <Route key={path} path={path} element={<OwnerWorkspace />} />
            ))}
            <Route path="support" element={<Conversations />} />
          </Route>
          {Object.entries({
            "/accounts": "/dashboard",
            "/transactions": "/dashboard/transactions",
            "/transfer": "/dashboard/transfer",
            "/cards": "/dashboard/cards",
            "/profile": "/dashboard/profile",
            "/loans": "/dashboard/requests",
            "/verify-otp": "/login",
            "/forgot-pin": "/forgot-password",
            "/index.html": "/",
          }).map(([from, to]) => (
            <Route
              key={from}
              path={from}
              element={<Navigate to={to} replace />}
            />
          ))}
        </Routes>
      </Suspense>
    </>
  );
}
