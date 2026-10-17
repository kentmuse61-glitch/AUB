import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Cpu, Loader2, ShieldCheck, Users } from "lucide-react";
import RobotAvatar from "../robot/RobotAvatar.jsx";
import { WHATSAPP_URL } from "../lib/config.js";

const ChatPanel = lazy(() => import("../robot/ChatPanel.jsx"));
export default function Assistant() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-8 pt-6 sm:px-8 sm:pt-9">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-gold-600">
            Your AAUB robot
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            A real place to ask.
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            A visible conversation workspace for account setup, staff practice
            and clear next steps.
          </p>
        </div>
        <Link
          to="/training"
          className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-semibold"
        >
          <Users className="h-4 w-4" />
          Open staff evaluation
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="hidden space-y-4 lg:block">
          <div className="relative overflow-hidden rounded-2xl bg-navy-800 p-5 text-white">
            <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-gold-500/15 blur-2xl" />
            <RobotAvatar size={112} className="relative mx-auto" />
            <p className="mt-2 text-center text-lg font-semibold">
              Meet AAUB Robot
            </p>
            <p className="mt-3 text-center text-xs leading-relaxed text-white/60">
              Ask normally. Follow the linked guidance. Switch to the staff
              workspace to practice the actual workflow.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4">
            <Cpu className="h-5 w-5 text-gold-600" />
            <h2 className="mt-3 text-sm font-semibold">Conversation modes</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              <strong>Guide:</strong> instant, source-grounded help.{" "}
              <strong>On-device AI:</strong> an optional downloaded language
              model on WebGPU-compatible devices. No paid AI account is
              connected.
            </p>
          </div>
          <img
            src="/images/scene-team.webp"
            alt="Ghanaian professionals working together in an Accra office"
            loading="lazy"
            className="h-28 w-full rounded-2xl object-cover"
          />
          <p className="flex gap-2 text-2xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            This robot cannot approve accounts, read private balances or send
            money.
          </p>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-xs font-semibold text-emerald-600"
          >
            Talk to a person on WhatsApp ↗
          </a>
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            Open-source chat:{" "}
            <a
              className="underline"
              href="https://github.com/assistant-ui/assistant-ui"
              target="_blank"
              rel="noopener noreferrer"
            >
              assistant-ui
            </a>
            . Optional local model engine:{" "}
            <a
              className="underline"
              href="https://github.com/mlc-ai/web-llm"
              target="_blank"
              rel="noopener noreferrer"
            >
              WebLLM
            </a>
            .
          </p>
        </aside>
        <div className="h-[min(820px,calc(100dvh-170px))] min-h-[520px] sm:min-h-[580px]">
          <Suspense
            fallback={
              <div
                role="status"
                className="flex h-full flex-col items-center justify-center rounded-2xl border border-border bg-card"
              >
                <RobotAvatar size={100} />
                <p className="mt-4 flex items-center gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Opening the AAUB robot…
                </p>
              </div>
            }
          >
            <ChatPanel />
          </Suspense>
        </div>
      </div>
      <div className="mt-4 flex gap-3 rounded-xl border border-border bg-card p-3 lg:hidden">
        <img
          src="/images/scene-team.webp"
          alt="Ghanaian professionals collaborating"
          className="h-14 w-20 rounded-lg object-cover"
        />
        <p className="text-2xs leading-relaxed text-muted-foreground">
          Guide mode needs no large download. Open the chip icon for optional
          on-device AI. The robot cannot change accounts or move money.
        </p>
      </div>
    </section>
  );
}
