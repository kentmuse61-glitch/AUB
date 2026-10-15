import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Fingerprint,
  Layers3,
  MessageCircle,
  ShieldCheck,
  UserCheck,
  Wallet,
} from "lucide-react";
import RobotAvatar from "../robot/RobotAvatar.jsx";
import { useRobot } from "../robot/state.js";
import { useConnection } from "../lib/usePortal.js";
import { WHATSAPP_URL } from "../lib/config.js";

const features = [
  {
    icon: Wallet,
    title: "An account that is yours",
    text: "A verified sign-in, a dedicated AUB account ID and a clear record of your currency-denominated test funds.",
  },
  {
    icon: ArrowLeftRight,
    title: "A clear path for every credit",
    text: "Request an allocation, transfer to an approved account, or return credits. Every posting has two recorded sides.",
  },
  {
    icon: UserCheck,
    title: "Access with accountability",
    text: "The owner reviews customer access and credit requests. Decisions have a reason and a recorded timestamp.",
  },
  {
    icon: MessageCircle,
    title: "A direct line to support",
    text: "Get automated guidance on the site, contact our WhatsApp business number, or use account support conversations.",
  },
];
export default function Home() {
  const connection = useConnection();
  const open = connection.data?.connected && connection.data.registration_open;
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute right-0 top-0 h-[700px] w-[700px] rounded-full bg-gold-500/8 blur-[120px]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 pb-14 pt-14 sm:px-8 sm:pt-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:pb-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-gold-500/30 bg-gold-500/5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.14em]">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-500" /> AUB ·
              Account platform
            </div>
            <h1 className="max-w-xl text-[clamp(2.75rem,5.3vw,4.7rem)] font-bold leading-[1.04] tracking-[-.055em]">
              Your account.
              <br />A clearer
              <br />
              <span className="text-gold-600 dark:text-gold-400">
                way forward.
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
              One place for verified access, currency account records and
              support that stays connected. Built around people, with oversight
              at every step.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/signup"
                className="inline-flex items-center gap-3 rounded-2xl bg-navy-800 px-6 py-4 text-sm font-semibold text-white shadow-soft transition hover:bg-navy-700"
              >
                Request an account
                <ArrowRight className="h-4 w-4 text-gold-400" />
              </Link>
              <Link
                to="/support"
                className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-5 py-4 text-sm font-semibold"
              >
                Talk to AUB
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <button
              onClick={() => useRobot.getState().openChat()}
              className="mt-6 flex w-full max-w-md items-center gap-3 rounded-2xl border border-gold-500/30 bg-card px-3 py-2.5 text-left shadow-soft transition hover:border-gold-500/70"
              aria-label="Meet the AUB robot"
            >
              <RobotAvatar size={68} className="shrink-0" />
              <span>
                <strong className="block text-sm font-semibold">
                  Meet your AUB robot
                </strong>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  Ask why login is closed, or get help with staff evaluation.
                </span>
              </span>
              <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-gold-600" />
            </button>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-xs text-muted-foreground">
              {[
                "Verified sign-in",
                "Owner-reviewed access",
                "Direct customer support",
              ].map((label) => (
                <span key={label} className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-gold-600" />
                  {label}
                </span>
              ))}
            </div>
            <p className="mt-6 max-w-md text-2xs leading-relaxed text-muted-foreground">
              GHS/USD test balances are non-redeemable internal units with no
              cash value—not real deposits or cash payouts.
            </p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            className="relative pb-12 lg:pb-16"
          >
            <div className="relative aspect-[.9] max-h-[590px] overflow-hidden rounded-[2rem] bg-navy-800 shadow-lift">
              <img
                src="/images/hero-auth.webp"
                alt="A Ghanaian professional reviewing her account on a phone in an Accra office"
                fetchPriority="high"
                className="h-full w-full object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-800/5 to-transparent" />
              <div className="absolute left-6 top-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-navy-950/30 px-3 py-1.5 text-[10px] font-medium text-white backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-gold-400" /> BUILT
                FOR GHANA
              </div>
              <div className="absolute bottom-8 left-6 right-6 text-white">
                <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-gold-300">
                  A connected account experience
                </p>
                <p className="mt-2 text-2xl font-semibold leading-tight tracking-tight">
                  Clarity for your records.
                  <br />
                  People behind your support.
                </p>
              </div>
            </div>
            <div className="absolute -bottom-0 left-4 right-4 rounded-2xl border border-border bg-card p-5 shadow-lift sm:left-8 sm:right-8">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-navy-800 p-2.5 text-gold-400">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">
                    Access starts with trust.
                  </p>
                  <p className="mt-1 text-2xs text-muted-foreground">
                    Email verification → owner review → account access
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-1 border-t border-border pt-3 text-2xs text-muted-foreground">
                <span>01 · Verify</span>
                <span className="text-center">02 · Review</span>
                <span className="text-right">03 · Connect</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
      <div className="border-y border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <p className="text-sm font-semibold">
            Cedi (GHS / ₵) and dollar (USD / $). Separate accounts.
          </p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className={`h-2 w-2 rounded-full ${open ? "bg-emerald-500" : "bg-gold-500"}`}
            />
            {open
              ? "Account requests are open"
              : connection.data?.connected
                ? "Sign-in connected · registration closed"
                : "Account access is being connected"}
          </p>
          <Link
            to="/terms"
            className="flex items-center gap-1 text-xs font-semibold"
          >
            Understand the platform
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
      <section
        id="platform"
        className="mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8"
      >
        <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-gold-600">
          Your account workspace
        </p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
          <h2 className="max-w-xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Simple to use.
            <br />
            Clear to manage.
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            A focused platform for account access and currency-denominated test
            funds. No hidden real-money claims, no automatic approvals, and no
            shared administrator credentials.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, text }, i) => (
            <article
              key={title}
              className="rounded-2xl border border-border bg-card p-6 shadow-soft"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-6 w-6 text-navy-800 dark:text-gold-400" />
                <span className="num text-2xs text-muted-foreground">
                  0{i + 1}
                </span>
              </div>
              <h3 className="mt-6 text-base font-semibold tracking-tight">
                {title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {text}
              </p>
            </article>
          ))}
        </div>
      </section>
      <section id="security" className="scroll-mt-24 bg-navy-800 text-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-gold-400">
              Accountability by design
            </p>
            <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              The right access.
              <br />
              The right safeguards.
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-relaxed text-white/60">
              Account access depends on verified identity at sign-in and owner
              approval. The database—not a browser badge—controls who can see
              customer records or change credit balances.
            </p>
            <Link
              to="/security"
              className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-gold-300"
            >
              Explore the access model
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="space-y-5">
            {[
              {
                icon: Fingerprint,
                title: "Private owner access",
                text: "Verified email and an authenticator challenge protect owner operations. There is no public admin PIN.",
              },
              {
                icon: Layers3,
                title: "Recorded credit movements",
                text: "Transfers post through a balanced ledger with database checks, overdraft protection and retry-safe request IDs.",
              },
              {
                icon: ShieldCheck,
                title: "Controlled personal information",
                text: "Only the minimum details are requested. Customer records stay behind database access rules, not in a local browser database.",
              },
            ].map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="flex gap-4 border-b border-white/10 pb-5"
              >
                <span className="h-fit rounded-xl bg-white/5 p-3">
                  <Icon className="h-5 w-5 text-gold-400" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    {text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="grid overflow-hidden rounded-[2rem] border border-border bg-card md:grid-cols-[.8fr_1.2fr]">
          <img
            src="/images/scene-team.webp"
            loading="lazy"
            alt="Ghanaian professionals collaborating in a bright office"
            className="h-52 w-full object-cover md:h-full"
          />
          <div className="p-8 sm:p-10">
            <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-gold-600">
              Human support, within reach
            </p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Let’s keep you connected.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
              Start with our automated site assistant for account guidance. When
              you need a person, reach AUB directly on WhatsApp Business.
            </p>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white"
            >
              WhatsApp support
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
