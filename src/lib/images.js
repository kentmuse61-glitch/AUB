/**
 * Brand photography registry.
 *
 * Every image ships as a compressed .webp in `public/images` (sources live in
 * `image-sources/`). Captions carry the AUB voice: confident, local,
 * executive. Routes are mapped to scenes so no page renders without a photo —
 * `PageHeader` reads this map through `photoForRoute`.
 */
export const IMAGES = {
  heroAuth: {
    src: '/images/hero-auth.webp',
    alt: 'A Ghanaian businesswoman in a navy blazer holding her phone in a sunlit Accra office',
  },
  heroSignup: {
    src: '/images/hero-signup.webp',
    alt: 'A young Ghanaian man in a kente-accented suit smiling at his phone as he opens his first account',
  },
  team: {
    src: '/images/scene-team.webp',
    alt: 'Three Ghanaian banking professionals collaborating around a table in a bright Accra office',
  },
  desk: {
    src: '/images/scene-desk.webp',
    alt: 'A Ghanaian analyst at dusk reviewing golden charts on a laptop in a high-rise office',
  },
  market: {
    src: '/images/scene-market.webp',
    alt: 'A trader at Makola Market receiving a mobile payment from a customer',
  },
  statement: {
    src: '/images/scene-statement.webp',
    alt: 'A Ghanaian accountant reviewing a bank statement beside a laptop in warm morning light',
  },
  card: {
    src: '/images/scene-card.webp',
    alt: 'A hand in a navy suit tapping a matte navy and gold card on a payment terminal',
  },
  shop: {
    src: '/images/scene-shop.webp',
    alt: 'A Ghanaian boutique owner standing proudly in her shop holding a smartphone',
  },
  home: {
    src: '/images/scene-home.webp',
    alt: 'A joyful young Ghanaian couple holding the keys to their new home',
  },
  security: {
    src: '/images/scene-security.webp',
    alt: 'A thumb unlocking a phone with a glowing golden fingerprint animation',
  },
  notification: {
    src: '/images/scene-notification.webp',
    alt: 'A woman on a sofa at night glancing at a soft golden notification glow on her phone',
  },
}

/** Route → scene + caption. Order matters: longest prefix wins. */
const ROUTE_PHOTOS = [
  ['/admin/security', 'security', 'Oversight with accountability.', 'Staff audit · Session controls · Risk review'],
  ['/admin/ledger', 'statement', 'Every entry, reviewed with care.', 'Read-only ledger · Review flags · Exports'],
  ['/admin/cards', 'card', 'Controls that protect the customer.', 'Freeze · Restore · Cancel'],
  ['/admin/credit', 'shop', 'Responsible capital, clear decisions.', 'Loan and mortgage review pipeline'],
  ['/admin/customers', 'team', 'Know your customers. Protect their trust.', 'Identity review · KYC · Customer access'],
  ['/admin', 'desk', 'One workspace. Clear oversight.', 'AUB Bank · Staff demonstration'],
  ['/accounts', 'desk', 'Every account, one clear picture.', 'Current · Savings · Domiciliary · SME'],
  ['/transfer', 'market', 'Money that moves like Accra does.', 'AUB-to-AUB settles in seconds'],
  ['/transactions', 'statement', 'A ledger you can actually read.', 'Search, export, repeat, dispute'],
  ['/cards', 'card', 'Navy, gold, and entirely yours.', 'Physical and virtual, frozen in one tap'],
  ['/loans', 'shop', 'Capital for the businesses that build Ghana.', 'Decisions in minutes, not months'],
  ['/mortgage', 'home', 'Keys in hand, sooner.', 'First-time buyers from 14.9%'],
  ['/invest', 'desk', 'Put every cedi to work.', 'T-bills, deposits and GSE equities'],
  ['/airtime', 'market', 'Top up at the speed of the market.', 'MTN · Vodafone · AirtelTigo'],
  ['/bills', 'notification', 'Every bill, paid before it is due.', 'ECG · Water · TV · Internet'],
  ['/notifications', 'notification', 'Your money, keeping you posted.', 'Every movement, the moment it happens'],
  ['/security', 'security', 'Protected on three fronts.', 'Confidentiality · Integrity · Availability'],
  ['/profile', 'heroSignup', 'Your identity, verified once.', 'Ghana Card · KYC tiers · preferences'],
  ['/signup', 'heroSignup', 'Three minutes to your first account.', ''],
  ['/login', 'heroAuth', 'Welcome back.', ''],
  ['/verify-otp', 'heroAuth', 'One code, and you are in.', ''],
  ['/forgot-pin', 'heroAuth', 'It happens. Reset in a minute.', ''],
  ['/', 'team', 'Built in Accra, for Ghana.', 'Banking demonstration · No real funds'],
]

/**
 * Pick the scene for a route. Unknown routes fall back to the brand hero so a
 * page can never render photo-less.
 */
export function photoForRoute(pathname = '/') {
  const hit = ROUTE_PHOTOS.find(([prefix]) =>
    prefix === '/' ? pathname === '/' : pathname.startsWith(prefix),
  )
  const [route, image, caption, tagline] = hit || ['/', 'heroAuth', 'AUB.', '']
  return { route, ...IMAGES[image], caption, tagline }
}
