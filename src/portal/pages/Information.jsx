import { useLocation, Link } from "react-router-dom";
import { SupportingPhoto, panel } from "../components/Common.jsx";
import { WHATSAPP_URL } from "../lib/config.js";

const sections = {
  "/terms": {
    title: "Terms of use",
    intro: "Understand the purpose and boundaries of the AAUB account platform.",
    items: [
      [
        "Currency denominations and test funds",
        "GHS/USD test balances are non-redeemable internal accounting units with no cash value. They are denominated in Ghana cedi or US dollar for evaluation, not backed deposits, redeemable funds or legal tender in this platform. AAUB does not claim a banking licence or deposit protection.",
      ],
      [
        "Top-ups, advances and withdrawals",
        "A top-up or credit advance is an allocation of internal units following owner review. A withdrawal returns those units to the platform treasury; it does not pay money to you. This platform does not accept real-money deposits or issue usable payment cards. Do not send money to obtain credits.",
      ],
      [
        "Staff evaluation is not live banking",
        "The separate staff evaluation workspace is an unauthenticated practice tool for fictional customers and test amounts. Its records are stored in your browser and can be altered or cleared. Switching practice personas is not logging in. Evaluation receipts, exports and simulated settlements are not proof that real money was received or paid. Do not enter real personal information or collect cash through it.",
      ],
      [
        "Account approval",
        "Use accurate minimum contact information and verify your email. Access is subject to owner approval. The owner may reject or suspend access and must record the reason. Email verification is not government identity verification.",
      ],
      [
        "Credit transfers",
        "Approved users may transfer available units to approved AAUB account IDs. Check the recipient before confirming. A balance is a record of internal units only and is not proof of funds or an entitlement to cash.",
      ],
      [
        "Responsible use",
        "Do not impersonate anyone, submit passwords or ID documents in support chat, attempt to access another account, or misrepresent GHS/USD test balances as redeemable funds.",
      ],
      [
        "Current service availability",
        "Account requests are available when registration is open. Email verification and owner approval are required. Service availability depends on the connected account platform; no cash payout or financial guarantee is offered.",
      ],
      [
        "Support",
        "Use the contact page for the configured WhatsApp Business support number. Automated site guidance does not make approval or financial decisions.",
      ],
    ],
  },
  "/privacy": {
    title: "Privacy notice",
    intro:
      "The minimum information needed for account access and support—not a browser-stored customer database.",
    items: [
      [
        "Information requested",
        "When registration is open, the platform requests your name, email, password for authentication, and an optional phone number. It records acceptance of these terms, account decisions, internal credit transactions and support messages. Do not submit Ghana Card numbers, payment-card details or financial account credentials.",
      ],
      [
        "Why it is used",
        "Information is used for verified sign-in, manual account review, internal account records, security and customer support. Customer roles cannot approve access or change their own balances directly.",
      ],
      [
        "Where it is handled",
        "Connected authentication and data services use the operator’s Supabase project. The frontend does not keep a customer database, balances or sign-in tokens in localStorage. Display preferences are retained locally. The separate staff evaluation stores fictional records in this browser only; optional on-device AI may cache downloaded model files. Robot transcripts stay in tab memory and are not stored in localStorage. Sessions are held in memory and end on reload or inactivity.",
      ],
      [
        "Who can see it",
        "A signed-in user can read their own records. The designated owner must verify their email and an authenticator code to access staff records. Database row-level security and role-checked functions control access.",
      ],
      [
        "Support conversations",
        "Signed-in support conversations are stored with your account. Website assistant guidance is not automatically forwarded to WhatsApp. If you open WhatsApp, its terms and data processing apply to that separate conversation.",
      ],
      [
        "Your requests",
        "Contact support to request correction, access or deletion of account information. Ledger or security records may need to be retained for integrity; the operator must explain any applicable retention. The platform does not invent a legal retention period or claim a regulatory certification.",
      ],
      [
        "Before registration opens",
        "The operator must complete backend security, verified email delivery, recovery arrangements and the applicable legal/privacy requirements. While those services are disconnected, forms remain closed and do not collect customer details.",
      ],
    ],
  },
  "/security": {
    title: "Access built around accountability",
    intro:
      "A clear separation between customer access, owner permissions and currency account records.",
    items: [
      [
        "Confidentiality",
        "Verified sign-in and database row-level security restrict customer records. Owner actions require two-factor assurance from an authenticator. Verification comes from your email or authenticator, not a code displayed by the website.",
      ],
      [
        "Integrity",
        "The PostgreSQL ledger posts a debit and credit together using exact decimal amounts. Account locks prevent overdrafts, idempotency keys prevent double-posting on retries, and mutation permissions restrict record changes. Owner actions are audited.",
      ],
      [
        "Availability",
        "The public homepage remains available independently of private account services. Private actions fail closed when the backend is unavailable or maintenance is active. Infrastructure backup, capacity and recovery still require operator configuration.",
      ],
      [
        "Session handling",
        "Authentication sessions are kept out of persistent browser storage and expire on reload or after five minutes of inactivity. Database permission checks are made on the server; a frontend badge does not grant access.",
      ],
      [
        "Accurate boundaries",
        "These safeguards protect an internal-credit account platform. They are not a banking licence, PCI certification, government identity check, cash guarantee or proof that external payment services are connected.",
      ],
    ],
  },
};
export default function Information() {
  const data = sections[useLocation().pathname] || sections["/terms"];
  return (
    <article className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
      <SupportingPhoto
        src="/images/scene-security.webp"
        alt="Protected account access on a smartphone"
        caption="Clear purpose. Responsible access."
      />
      <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-gold-600">
        AAUB policies
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">{data.title}</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        {data.intro}
      </p>
      <p className="mt-2 text-2xs text-muted-foreground">
        Policy version: 14 October 2026
      </p>
      <div className="mt-8 space-y-4">
        {data.items.map(([title, text]) => (
          <section className={panel} key={title}>
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {text}
            </p>
          </section>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-5 text-sm font-semibold">
        <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
          Contact support
        </a>
        <Link to="/">Return to homepage</Link>
      </div>
    </article>
  );
}
