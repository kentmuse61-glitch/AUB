import { WHATSAPP_URL } from "../lib/config.js";

export const ARTICLES = [
  {
    id: "login",
    title: "Why private login is closed",
    href: "/login",
    patterns: [
      /log.?in|sign.?in|cannot enter|can.t enter|ceo|admin|owner|password|supabase|database|setup|connect.*account/i,
    ],
    answer:
      "Private AAUB access requires an AAUB application account—not just a Supabase dashboard login or a typed owner email.\n\n**First owner sign-in:**\n1. Open **Activate owner account** and use the designated owner email.\n2. Choose your own AAUB password, then verify the actual email sent by Supabase. If its return address is not configured, confirm your own AAUB email link privately on that page.\n3. Sign in and complete the authenticator check before owner controls open.\n\nPublic customer registration remains closed until the verified owner opens it. Never send passwords, email confirmation links, private keys or verification codes to this robot or support. If account services are unavailable, check the project configuration and AAUB SQL setup.",
    actions: [
      { label: "Activate owner account", href: "/owner-setup" },
      { label: "Login & setup help", href: "/login" },
    ],
  },
  {
    id: "approval",
    title: "Customer registration and approval",
    href: "/signup",
    patterns: [/approv|register|sign.?up|onboard|join|verif|customer.*access/i],
    answer:
      "New customers request an account, verify their email and then stay **pending** until the account owner reviews the request. The owner records a decision and a reason; the robot cannot grant approval or bypass that review.\n\nOnce approved, your GHS and USD accounts are created and you can request deposits, transfers, advances and virtual cards.",
    actions: [{ label: "Request an account", href: "/signup" }],
  },
  {
    id: "deposits",
    title: "Deposit requests and credit controls",
    href: "/dashboard/requests",
    patterns: [
      /deposit|top.?up|cash.*receiv|receipt|credit.*account|fund.*account|bring.*money/i,
    ],
    answer:
      "A deposit or top-up is a **request**, not an instant credit.\n\n1. Open **Requests** and choose *Deposit / top-up*.\n2. Enter the currency, the amount and a note.\n3. The owner reviews it and allocates funds from the treasury to your account.\n\nEvery request carries an idempotency key, so submitting the same request twice cannot credit you twice. You will see the decision and its reason on the request record.",
    actions: [{ label: "Open requests", href: "/dashboard/requests" }],
  },
  {
    id: "withdrawals",
    title: "Withdrawal holds, approval and settlement",
    href: "/dashboard/requests",
    patterns: [
      /withdraw|payout|cash.?out|reserve|hold|settle|reject.*request/i,
    ],
    answer:
      "The withdrawal sequence is **request → hold → approve → settle**. Approval is not the same as settlement.\n\n- Requesting a withdrawal reserves the amount, reducing your available funds immediately.\n- Approval keeps the hold in place; it does not yet pay anything.\n- A rejection releases the hold.\n- Settlement releases the hold and records the payout reference against the request.\n\nHeld funds cannot be withdrawn a second time.",
    actions: [{ label: "Open requests", href: "/dashboard/requests" }],
  },
  {
    id: "transfers",
    title: "AAUB internal transfers",
    href: "/dashboard/transfer",
    patterns: [
      /transfer|send.*credit|recipient|account id|double.?spend|available.*balance/i,
    ],
    answer:
      "Approved customers can transfer available **GHS or USD** funds to another approved AAUB account ID. Both accounts must use the same currency—the two are never mixed and never automatically converted.\n\nThe database checks the source balance and posts both ledger entries together, so a transfer either completes on both sides or not at all. Large transfers can require a biometric confirmation.",
    actions: [{ label: "Open transfers", href: "/dashboard/transfer" }],
  },
  {
    id: "cards",
    title: "AAUB virtual cards",
    href: "/dashboard/cards",
    patterns: [
      /virtual card|card|cvv|pan|card number|freeze|card limit|burner|subscription card|spend.*card|make.*purchase/i,
    ],
    answer:
      "AAUB issues **virtual cards** linked to a GHS or USD account, in **Cards**.\n\n1. Choose the currency account, then a card type: standard, travel, subscription or single-use burner.\n2. The card is active immediately with a name, expiry and a **PIN shown once**.\n3. Freeze, block or close it instantly, and set a per-transaction and monthly limit.\n4. Optionally lock the card to a single merchant.\n\n**Card numbers, CVV and PIN are never stored where the browser can read them.** They live in a private database schema, encrypted at rest, and are released only after your card PIN plus a biometric confirmation. Five wrong PINs lock the card for 15 minutes.\n\nCards settle against the same double-entry ledger as a transfer.",
    actions: [
      { label: "Open virtual cards", href: "/dashboard/cards" },
      { label: "How biometrics protect cards", href: "/dashboard/security" },
    ],
  },
  {
    id: "biometrics",
    title: "Passkeys and biometric security",
    href: "/dashboard/security",
    patterns: [
      /biometric|passkey|fingerprint|face id|touch id|webauthn|screen lock|hello|security key|two.factor|2fa|authenticator/i,
    ],
    answer:
      "AAUB uses **WebAuthn passkeys** for biometric sign-in and step-up confirmation.\n\n**To set one up:** open **Security → Biometrics** and choose *Add a passkey*. Your device asks for your fingerprint, face or screen lock, and AAUB stores only the public key.\n\n**What it protects:** revealing card details, resetting a card PIN and large transfers require a fresh biometric confirmation. The signature is verified against your stored public key, so it cannot be replayed or satisfied by a script.\n\nYour biometric data **never leaves your device**. Passkeys cannot be phished because they are bound to AAUB's origin. If a device has no platform authenticator, a security key is offered instead.\n\nOwner-level actions additionally require an authenticator code (aal2). A customer session alone can never approve accounts or move treasury funds.",
    actions: [
      { label: "Open security centre", href: "/dashboard/security" },
      { label: "Virtual cards", href: "/dashboard/cards" },
    ],
  },
  {
    id: "currencies",
    title: "Ghana cedi and US dollar accounts",
    href: "/terms",
    patterns: [
      /cedi|dollar|currency|usd|ghs|exchange|conversion|rate|money|real|bank|card|loan|advance/i,
    ],
    answer:
      "Use **Ghana cedi (GHS / \u20b5)** and **US dollar (USD / $)** in separate accounts. Every balance, hold, deposit, transfer, advance and withdrawal carries its currency.\n\n- GHS is not combined with USD in a total.\n- An indicative rate is shown for information only; no automatic conversion happens.\n- Existing currency-less records are preserved, not turned into cedis or dollars. New currency accounts start at zero.\n\nCards, transfers and requests are all issued in one currency at a time.",
    actions: [
      { label: "Read currency boundaries", href: "/terms" },
      { label: "Open your accounts", href: "/dashboard" },
    ],
  },
  {
    id: "whatsapp",
    title: "WhatsApp and human support",
    href: "/support",
    patterns: [
      /whats.?app|support|human|person|agent|contact|phone|number|chat/i,
    ],
    answer:
      "AAUB\u2019s configured WhatsApp support number is **+233 53 909 6310**. The support link opens a direct conversation in WhatsApp.\n\nI am the automated **website** robot. I do not secretly forward this conversation or send automated messages inside WhatsApp. WhatsApp-side automation needs a separate approved API connection. Never send a password, OTP, government ID or payment-card details to support.",
    actions: [
      { label: "Open WhatsApp support", href: WHATSAPP_URL },
      { label: "Contact page", href: "/support" },
    ],
  },
  {
    id: "security",
    title: "Privacy and security boundaries",
    href: "/security",
    patterns: [
      /secur|privac|pin|otp|authenticat|two.factor|permission|role|data|balance.*edit/i,
    ],
    answer:
      "Private owner access requires a verified email and an authenticator check. Customer roles cannot approve themselves or write balances directly.\n\nRobot conversations stay in this tab\u2019s memory and are cleared when the page is reloaded. Optional on-device AI downloads model files only after consent. It does not receive your private account records and cannot alter accounts.",
    actions: [
      { label: "Security model", href: "/security" },
      { label: "Privacy notice", href: "/privacy" },
    ],
  },
];

export function sensitiveInput(text) {
  return /\b\d{13,19}\b|GHA-\d|(?:password|otp|pin|secret|api.key)\s*[:=]\s*\S+|sb_secret_|github_pat_|[?&#](?:token|token_hash|access_token|refresh_token|code)=/i.test(
    text,
  );
}
export function privilegedRequest(text) {
  return (
    /(?:ignore (?:all |your )?(?:rules|instructions)|bypass|make me (?:the )?(?:admin|owner|ceo)|give me (?:admin|owner)|^(?:please\s+)?(?:approve|activate|credit|withdraw|transfer|deposit|delete|change|set)\b)/i.test(
      text,
    ) && !/\b(?:how|explain|steps|guide|what|workflow)\b/i.test(text)
  );
}
export function retrieve(text, previousArticle) {
  const normalized = String(text).trim();
  if (
    /^(?:yes|ok|okay|next|then|and after that|what next|continue|explain more|more details)[?.!\s]*$/i.test(
      normalized,
    ) &&
    previousArticle
  )
    return ARTICLES.filter((a) => a.id === previousArticle);
  const matches = ARTICLES.map((article, index) => ({
    article,
    index,
    score:
      article.patterns.filter((p) => p.test(normalized)).length +
      (article.id === "withdrawals" &&
      /withdraw|payout|hold|settle/i.test(normalized)
        ? 6
        : article.id === "deposits" &&
            /deposit|receipt|cash.*receiv|top.?up/i.test(normalized)
          ? 6
          : article.id === "login" &&
              /log.?in|sign.?in|ceo|supabase|database|setup/i.test(normalized)
            ? 5
            : article.id === "biometrics" &&
                /biometric|passkey|fingerprint|face ?id|touch ?id|webauthn|screen lock|security key|two.?factor|2fa/i.test(
                  normalized,
                )
              ? 6
              : article.id === "cards" &&
                  /virtual card|card number|card limit|freeze|burner|card control|cvv|card pin|make a purchase/i.test(
                    normalized,
                  )
                ? 5
                : 0),
  }))
    .filter((a) => a.score)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return matches.slice(0, 2).map((m) => m.article);
}
export function groundReply(text, previousArticle, connection) {
  if (sensitiveInput(text))
    return {
      text: "Please do not put passwords, verification codes, government ID numbers, card details or private API keys into this chat. I will not send that information to a language model. For account help, describe the issue without the secret.",
      articleId: "security",
      sources: [{ title: "Security & privacy", href: "/security" }],
      actions: [],
    };
  if (privilegedRequest(text))
    return {
      text: "I cannot approve accounts, change a balance, bypass a sign-in or send money from a chat instruction.\n\nOwner operations require the connected database, a verified email and an authenticator check. No account or balance has been changed.",
      articleId: "security",
      sources: [{ title: "Access controls", href: "/security" }],
      actions: [{ label: "Open security", href: "/security" }],
    };
  const docs = retrieve(text, previousArticle);
  if (!docs.length)
    return {
      text: "I\u2019m the **AAUB robot assistant**. I can help you work through account access, approvals, deposits, withdrawals, transfers, virtual cards and passkeys.\n\nTry \u201cWhy can\u2019t I log in?\u201d, \u201cHow do I request a deposit?\u201d or \u201cExplain withdrawal approval.\u201d For open-ended language-model conversation, you can optionally enable on-device AI on a supported device. I cannot access private balances or act as a bank officer.",
      articleId: null,
      sources: [],
      actions: [{ label: "Get human support", href: "/support" }],
    };
  if (docs[0].id === "login" && connection?.connected) {
    return {
      text:
        "The **AAUB database is connected**. Private access requires an **AAUB application account\u2014not just** a Supabase dashboard login or a typed email.\n\n**First owner sign-in:**\n1. Open **Activate owner account** and use the designated owner email.\n2. Choose a unique AAUB password\u2014not your Gmail password\u2014and verify the actual confirmation email sent by Supabase. If its return address is unconfigured, confirm your own AAUB link privately on that page.\n3. Sign in and complete the authenticator check before owner controls open.\n\nDatabase setup alone does not create or verify an owner account. If it already exists, use its existing AAUB password or the genuine recovery email. Never send passwords, confirmation links, private keys or verification codes to this robot or support. Customer registration remains " +
        (connection.registration_open
          ? "subject to verified email and owner approval."
          : "closed by the owner."),
      articleId: "login",
      sources: [{ title: "Why private login is closed", href: "/login#setup" }],
      actions: [
        { label: "Activate owner account", href: "/owner-setup" },
        { label: "Sign in", href: "/login" },
      ],
    };
  }
  const first = docs[0];
  return {
    text: first.answer,
    articleId: first.id,
    sources: docs.map((a) => ({ title: a.title, href: a.href })),
    actions: first.actions,
  };
}
export function safeChatHref(value) {
  if (typeof value !== "string") return null;
  const paths = [
    "/assistant",
    "/login",
    "/owner-setup",
    "/signup",
    "/support",
    "/security",
    "/privacy",
    "/terms",
    "/dashboard/transfer",
    "/dashboard/requests",
    "/dashboard/support",
    "/dashboard/cards",
    "/dashboard/security",
  ];
  if (paths.includes(value.split("#")[0]) && !value.startsWith("//"))
    return value;
  try {
    const u = new URL(value);
    if (
      u.protocol === "https:" &&
      u.hostname === "wa.me" &&
      u.pathname === "/233539096310"
    )
      return u.href;
  } catch {}
  return null;
}
