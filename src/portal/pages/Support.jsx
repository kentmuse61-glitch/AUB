import { Link } from "react-router-dom";
import { ArrowUpRight, Bot, MessageCircle, ShieldCheck } from "lucide-react";
import { WHATSAPP_URL, SUPPORT_LABEL } from "../lib/config.js";
import { SupportingPhoto, panel } from "../components/Common.jsx";

export default function Support() {
  return (
    <section className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
      <SupportingPhoto
        src="/images/scene-team.webp"
        caption="People behind the platform."
      />
      <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-gold-600">
        AAUB support
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        A direct line to help.
      </h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Start with automated guidance, continue with a person. We can explain
        account access and credit records, but support will never ask for your
        password, verification code or payment-card details.
      </p>
      <div className="mt-9 grid gap-4 md:grid-cols-2">
        <div className={panel}>
          <MessageCircle className="h-6 w-6 text-emerald-600" />
          <h2 className="mt-5 text-xl font-semibold">WhatsApp Business</h2>
          <p className="num mt-2 text-base font-medium">{SUPPORT_LABEL}</p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            This opens a direct conversation with AAUB’s business number in
            WhatsApp. The conversation is handled in the WhatsApp Business app.
          </p>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white"
          >
            Open WhatsApp
            <ArrowUpRight className="h-4 w-4" />
          </a>
          <p className="mt-4 text-2xs leading-relaxed text-muted-foreground">
            Opening WhatsApp is your choice. WhatsApp processes your information
            under its own terms and privacy policy.
          </p>
        </div>
        <div className={panel}>
          <Bot className="h-6 w-6 text-gold-600" />
          <h2 className="mt-5 text-xl font-semibold">
            Automated site assistant
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Use the visible AAUB robot button or the full assistant page for
            answers about registration, approval, credits and transfers. This
            assistant does not approve accounts or alter balances.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Website guidance runs on the site. Automated messages inside
            WhatsApp are not connected; that requires an approved WhatsApp API
            provider.
          </p>
          <Link
            to="/assistant"
            className="mt-6 flex items-center gap-2 rounded-xl bg-navy-800 px-4 py-3 text-sm font-semibold text-white"
          >
            Open AAUB Robot
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          <Link
            to="/dashboard/support"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold"
          >
            Account support conversations
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          <p className="mt-3 text-2xs text-muted-foreground">
            Available after secure sign-in is connected.
          </p>
        </div>
      </div>
      <div className="mt-8 flex gap-3 rounded-2xl border border-border p-5">
        <ShieldCheck className="h-5 w-5 shrink-0 text-gold-600" />
        <p className="text-sm leading-relaxed text-muted-foreground">
          Do not send real money, bank details, government IDs or card numbers
          to obtain GHS/USD test balances. Currency-denominated test funds
          cannot be exchanged for cash.{" "}
          <Link to="/terms" className="font-semibold underline">
            Read the terms.
          </Link>
        </p>
      </div>
    </section>
  );
}
