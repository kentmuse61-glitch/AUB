import { WHATSAPP_URL } from "../lib/config.js";

export const ARTICLES = [
  {
    id: "training",
    title: "Staff evaluation workspace",
    href: "/training",
    patterns: [
      /training|practice|test|evaluat|fictional|staff workspace|sign.?up users|add.*(?:user|customer)|create.*customer/i,
    ],
    answer:
      "You can practice the full staff workflow now in the **Staff evaluation workspace**.\n\n1. Add a fictional customer nickname.\n2. Review and approve the practice account.\n3. Record a test cash receipt and approve the deposit.\n4. Switch to that customer’s view to request a withdrawal.\n5. Return to staff view to approve, reject or record a simulated settlement.\n\nAll balances are **test figures** stored in this browser. Do not enter real customer details or collect cash. This is not a verified owner login.",
    actions: [{ label: "Open staff evaluation", href: "/training" }],
  },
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
      { label: "Use staff evaluation", href: "/training" },
    ],
  },
  {
    id: "approval",
    title: "Customer registration and approval",
    href: "/signup",
    patterns: [/approv|register|sign.?up|onboard|join|verif|customer.*access/i],
    answer:
      "For connected private accounts, the customer verifies their email and remains **pending** until the verified owner reviews access. The robot cannot grant approval or bypass that review.\n\nFor your current staff evaluation, create a fictional customer, select **Approve account**, then switch to the customer view. No real identity verification or live banking account is created by the evaluation.",
    actions: [
      { label: "Practice customer approval", href: "/training" },
      { label: "Real account requirements", href: "/signup" },
    ],
  },
  {
    id: "deposits",
    title: "Deposit receipt and credit controls",
    href: "/training",
    patterns: [
      /deposit|top.?up|cash.*receiv|receipt|credit.*account|fund.*account|bring.*money/i,
    ],
    answer:
      "In staff evaluation, a deposit is a **test cash receipt**, not money accepted by AAUB.\n\n1. Choose an approved fictional customer.\n2. Enter a test amount and a unique evaluation receipt reference.\n3. Confirm that you are recording a simulated cash receipt.\n4. Submit it, then approve the pending deposit.\n\nApproval increases the practice customer balance and the practice cash till together. Reusing a receipt or approving twice does not create extra credit. Live cash operations need an authorized business, a connected backend and proper cash-receipt controls.",
    actions: [{ label: "Practice a deposit", href: "/training" }],
  },
  {
    id: "withdrawals",
    title: "Withdrawal holds, approval and settlement",
    href: "/training",
    patterns: [
      /withdraw|payout|cash.?out|reserve|hold|settle|reject.*request/i,
    ],
    answer:
      "The safe withdrawal sequence is **request → hold → approve → settle**. Approval is not the same as payment.\n\n- Requesting a practice withdrawal reserves the amount, reducing available funds immediately.\n- Approval keeps the hold in place; it does not mark anything paid.\n- A rejection releases the hold.\n- A simulated settlement reduces both the customer’s total balance and the practice till, and records a settlement reference.\n\nThe workspace sends **no real money**. Payout methods for a live system have not been connected.",
    actions: [{ label: "Practice withdrawals", href: "/training" }],
  },
  {
    id: "transfers",
    title: "AAUB internal credit transfers",
    href: "/dashboard/transfer",
    patterns: [
      /transfer|send.*credit|recipient|account id|double.?spend|available.*balance/i,
    ],
    answer:
      "Connected approved customers can transfer available **GHS/USD test balances** to an approved AAUB account ID. The database checks the source balance and posts both ledger entries together. These non-redeemable credits are not cash.\n\nThe separate staff evaluation uses test currency figures and withdrawal holds. Its available balance equals total practice balance minus active holds; those held funds cannot be withdrawn a second time.",
    actions: [
      { label: "Staff evaluation", href: "/training" },
      { label: "Private transfer page", href: "/dashboard/transfer" },
    ],
  },
  {
    id: "cards",
    title: "AAUB virtual cards",
    href: "/dashboard/cards",
    patterns: [
      /virtual card|card|cvv|pan|card number|freeze|card limit|burner|subscription card|spend.*card|make.*purchase/i,
    ],
    answer:
      "AAUB issues **virtual cards** linked to a GHS or USD account, in **Cards**.\n\n1. Choose the currency account, then a card type: standard, travel, subscription or single-use burner.\n2. The card is active immediately with a name, expiry and a **PIN shown once**.\n3. Freeze, block or close it instantly, and set a per-transaction and monthly limit.\n4. Optionally lock the card to a single merchant.\n\n**Card numbers, CVV and PIN are never stored where the browser can read them.** They live in a private database schema, encrypted at rest, and are released only after your card PIN plus a biometric confirmation. Five wrong PINs lock the card for 15 minutes.\n\nCards settle **inside AAUB only** — no card network, issuer processor or real-world acquirer is connected, so every purchase posts to the same double-entry ledger as a transfer.",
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
      /cedi|dollar|currency|usd|ghs|exchange|conversion|rate|money|cash value|real|bank|card|loan|advance/i,
    ],
    answer:
      "Use **Ghana cedi (GHS / ₵)** and **US dollar (USD / $)** in separate accounts. Every balance, hold, deposit, transfer, advance and withdrawal carries its currency.\n\n- GHS is not combined with USD in a total.\n- No exchange rate or automatic conversion is connected.\n- Existing currency-less unit records are preserved, not turned into cedis or dollars. New currency accounts start at zero.\n- The current scope is evaluation/test funds, not actual cash collection or bank payout. Choosing a currency does not prove real money was deposited.\n\nThe staff evaluation works now. Connected private currency operations require the GHS/USD database update and the existing verified-account permissions.",
    actions: [
      { label: "Choose a practice currency", href: "/training" },
      { label: "Read currency boundaries", href: "/terms" },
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
      "AAUB’s configured WhatsApp support number is **+233 53 909 6310**. The support link opens a direct conversation in WhatsApp.\n\nI am the automated **website** robot. I do not secretly forward this conversation or send automated messages inside WhatsApp. WhatsApp-side automation needs a separate approved API connection. Never send a password, OTP, government ID or payment-card details to support.",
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
      "Private owner access requires a verified email and an authenticator check. Customer roles cannot approve themselves or write balances directly. A local browser role is not authority to access the backend.\n\nRobot conversations stay in this tab’s memory and are cleared when the page is reloaded. Optional on-device AI downloads model files only after consent. It does not receive your private account records and cannot alter accounts. Staff evaluation records are fictional local records, not a secure customer database.",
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
    ) && !/\b(?:how|explain|steps|guide|what|workflow|practice)\b/i.test(text)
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
                : article.id === "training" &&
                    /add.*(?:user|customer)|create.*customer|staff.*(?:test|evaluat|practice)/i.test(
                      normalized,
                    )
                  ? 4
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
      text: "I cannot approve accounts, change a balance, bypass a sign-in or send money from a chat instruction.\n\nUse the staff evaluation workspace for fictional approval/deposit/withdrawal practice. Real owner operations require the connected database, verified email and authenticator. No account or balance has been changed.",
      articleId: "security",
      sources: [{ title: "Access controls", href: "/security" }],
      actions: [{ label: "Open staff evaluation", href: "/training" }],
    };
  const docs = retrieve(text, previousArticle);
  if (!docs.length)
    return {
      text: "I’m the **AAUB robot assistant**. I can help you work through account access, customer approvals, practice cash deposits and withdrawal holds.\n\nTry “Why can’t I log in?”, “How do I add a customer?” or “Explain withdrawal approval.” For open-ended language-model conversation, you can optionally enable on-device AI on a supported device. I cannot access private balances or act as a bank officer.",
      articleId: null,
      sources: [],
      actions: [
        { label: "Open staff evaluation", href: "/training" },
        { label: "Get human support", href: "/support" },
      ],
    };
  if (docs[0].id === "login" && connection?.connected) {
    return {
      text:
        "The **AAUB database is connected**. Private access requires an **AAUB application account—not just** a Supabase dashboard login or a typed email.\n\n**First owner sign-in:**\n1. Open **Activate owner account** and use the designated owner email.\n2. Choose a unique AAUB password—not your Gmail password—and verify the actual confirmation email sent by Supabase. If its return address is unconfigured, confirm your own AAUB link privately on that page.\n3. Sign in and complete the authenticator check before owner controls open.\n\nDatabase setup alone does not create or verify an owner account. If it already exists, use its existing AAUB password or the genuine recovery email. Never send passwords, confirmation links, private keys or verification codes to this robot or support. Customer registration remains " +
        (connection.registration_open
          ? "subject to verified email and owner approval."
          : "closed by the owner."),
      articleId: "login",
      sources: [{ title: "Why private login is closed", href: "/login#setup" }],
      actions: [
        { label: "Activate owner account", href: "/owner-setup" },
        { label: "Sign in", href: "/login" },
        { label: "Use staff evaluation", href: "/training" },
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
    "/training",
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
