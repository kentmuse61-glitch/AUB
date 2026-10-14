/**
 * Mock data for AUB.
 *
 * Everything here is deterministic: dates are generated relative to "today" and
 * numbers come from a seeded PRNG, so the demo looks fresh on every load but never
 * reshuffles mid-session.
 *
 * TODO: replace with real API — delete this file once `/services/api.js` points at
 * the core banking gateway.
 */
import { ACCOUNT_TYPES, BILLERS, LOAN_PRODUCTS, MORTGAGE_PRODUCTS, CARD_PROFILES } from '../lib/constants.js'
import { seededRandom } from '../lib/crypto.js'

const rnd = seededRandom(20261007)

const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
const between = (min, max, dp = 2) => Number((min + rnd() * (max - min)).toFixed(dp))
const daysAgo = (n, hour = 10, minute = 30) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

/* -------------------------------------------------------------------------- */
/*  Users (customer and staff demo identities)                                                */
/* -------------------------------------------------------------------------- */

export const seedUsers = [
  {
    id: 'u-kwame',
    fullName: 'Kwame Mensah Boateng',
    email: 'kwame.boateng@aub.gh',
    phone: '+233244556677',
    dob: '1990-04-18',
    nationality: 'Ghanaian',
    ghanaCard: 'GHA-482119930-7',
    address: '12 Ridgeway Close, East Legon, Accra',
    city: 'Accra',
    region: 'Greater Accra',
    occupation: 'Petroleum Engineer',
    employer: 'Tullow Ghana Ltd',
    monthlyIncome: 42500,
    tin: 'C0019284736',
    kycTier: 3,
    kycStatus: 'verified',
    createdAt: daysAgo(412, 9, 15),
    avatarHue: 209,
    riskTier: 'Low',
    creditScore: 742,
  },
  {
    id: 'u-ama',
    fullName: 'Ama Serwaa Owusu',
    email: 'ama.owusu@aub.gh',
    phone: '+233201998877',
    dob: '1994-11-02',
    nationality: 'Ghanaian',
    ghanaCard: 'GHA-771204456-2',
    address: 'Block C, Ahodwo, Kumasi',
    city: 'Kumasi',
    region: 'Ashanti',
    occupation: 'Pharmacist',
    employer: 'Komfo Anokye Teaching Hospital',
    monthlyIncome: 18400,
    tin: 'C0044173829',
    kycTier: 2,
    kycStatus: 'verified',
    createdAt: daysAgo(203, 14, 5),
    avatarHue: 45,
    riskTier: 'Low',
    creditScore: 688,
  },
  {
    id: 'u-yaw',
    fullName: 'Yaw Osei Darko',
    email: 'yaw.darko@aub.gh',
    phone: '+233557334411',
    dob: '1986-07-25',
    nationality: 'Ghanaian',
    ghanaCard: 'GHA-339908871-4',
    address: 'Plot 8 Industrial Area, Takoradi',
    city: 'Takoradi',
    region: 'Western',
    occupation: 'Managing Director',
    employer: 'Darko Agro Processing Ltd',
    monthlyIncome: 96000,
    tin: 'C0088331290',
    kycTier: 3,
    kycStatus: 'verified',
    createdAt: daysAgo(688, 11, 40),
    avatarHue: 152,
    riskTier: 'Medium',
    creditScore: 705,
  },

  {
    id: 'u-admin',
    fullName: 'AUB Admin',
    email: 'admin@aub.gh',
    phone: '+233302000001',
    dob: '1985-01-01',
    nationality: 'Ghanaian',
    ghanaCard: 'GHA-100000001-1',
    address: 'AUB House, 1 Independence Avenue, Accra',
    city: 'Accra',
    region: 'Greater Accra',
    occupation: 'Bank Administrator',
    employer: 'AUB Bank',
    monthlyIncome: 0,
    tin: 'C0000000001',
    kycTier: 3,
    kycStatus: 'verified',
    role: 'admin',
    createdAt: daysAgo(900, 8, 0),
    avatarHue: 45,
    riskTier: 'Low',
    creditScore: 800,
  },
  {
    id: 'u-efua',
    fullName: 'Efua Ansah',
    email: 'efua.ansah@aub.gh',
    phone: '+233244889900',
    dob: '1994-09-02',
    nationality: 'Ghanaian',
    ghanaCard: 'GHA-300222111-4',
    address: 'House 24, Ahodwo, Kumasi',
    city: 'Kumasi',
    region: 'Ashanti',
    occupation: 'Landlady & Trader',
    employer: 'Self-employed',
    monthlyIncome: 9800,
    tin: 'C0033221144',
    kycTier: 1,
    kycStatus: 'verified',
    pendingTier: 2,
    createdAt: daysAgo(210, 11, 30),
    avatarHue: 320,
    riskTier: 'Medium',
    creditScore: 618,
  },
  {
    id: 'u-kojo',
    fullName: 'Kojo Asante',
    email: 'kojo.asante@aub.gh',
    phone: '+233551200344',
    dob: '2000-02-14',
    nationality: 'Ghanaian',
    ghanaCard: 'GHA-777555333-9',
    address: 'Room 6, Osu Badu Street, Osu, Accra',
    city: 'Accra',
    region: 'Greater Accra',
    occupation: 'Graduate Intern',
    employer: 'MTN Ghana',
    monthlyIncome: 3200,
    tin: 'C0099887766',
    kycTier: 1,
    kycStatus: 'pending',
    createdAt: daysAgo(2, 4, 10),
    avatarHue: 150,
    riskTier: 'Medium',
    creditScore: 590,
  },
]

/* -------------------------------------------------------------------------- */
/*  Accounts                                                                   */
/* -------------------------------------------------------------------------- */

const openBalances = {
  'u-kwame': { checking: 248630.55, savings: 186420.18, business: 1204500.72, domiciliary: 18450.4, youth: 0 },
  'u-ama': { checking: 34210.9, savings: 61880.35, business: 0, domiciliary: 2400.0, youth: 0 },
  'u-yaw': { checking: 118940.25, savings: 302115.6, business: 2845000.0, domiciliary: 64200.9, youth: 4120.55 },
  'u-admin': { checking: 250000.0, savings: 0, business: 0, domiciliary: 0, youth: 0 },
  'u-efua': { checking: 4200.5, savings: 900.0, business: 0, domiciliary: 0, youth: 0 },
  'u-kojo': { checking: 1500.0, savings: 0, business: 0, domiciliary: 0, youth: 0 },
}

export const seedAccounts = seedUsers.flatMap((user) =>
  ACCOUNT_TYPES.filter((t) => (openBalances[user.id][t.kind] ?? 0) > 0).map((type, idx) => {
    const balance = openBalances[user.id][type.kind]
    const seq = String(100000000 + idx * 7311 + user.fullName.length * 97).slice(0, 9)
    return {
      id: `${user.id}-${type.id}`,
      userId: user.id,
      type: type.kind,
      name: type.name,
      number: `1440${seq}`,
      currency: type.kind === 'domiciliary' ? 'USD' : 'GHS',
      balance,
      available: balance,
      apy: type.apy,
      status: 'active',
      openedAt: daysAgo(400 - idx * 40, 10, 0),
      interestAccrued: Number((balance * (type.apy / 100) * (0.62 + rnd() * 0.3)).toFixed(2)),
      isPrimary: idx === 0,
    }
  }),
)

/* -------------------------------------------------------------------------- */
/*  Transactions                                                               */
/* -------------------------------------------------------------------------- */

const MERCHANTS = {
  shopping: ['Melcom Accra Mall', 'Shoprite West Hills', 'Jumia Ghana', 'Kingsway Department Store', 'Palace Mall Boutique'],
  food: ['Papaye Fast Food', 'Bush Cane Restaurant', 'Starbucks Accra', 'Chickenman Labone', 'Ampomaah Chop Bar', 'Cold Stone Creamery'],
  transport: ['Uber Ghana', 'Bolt Ride', 'Yango Accra', 'Goil Filling Station', 'Shell Tema', 'VIP Bus Terminal'],
  health: ['Komfo Anokye Pharmacy', 'Nyaho Medical Centre', 'Ernest Chemists', 'MDS-Lancet Labs'],
  bills: ['ECG Electricity', 'Ghana Water (GWCL)', 'DStv Ghana', 'GOtv', 'Netflix'],
  airtime: ['MTN Airtime', 'Telecel Airtime', 'AirtelTigo Airtime'],
  transfer: ['Transfer to AUB account', 'Transfer to other bank', 'MoMo transfer'],
  income: ['Salary — Tullow Ghana Ltd', 'Consulting fee', 'Rental income', 'Dividend payout', 'Freelance payment'],
  loans: ['Personal loan repayment', 'Mortgage instalment', 'Auto loan instalment'],
  fees: ['Card issuance fee', 'SMS alert fee', 'Overdraft interest'],
}

const RECIPIENTS = [
  'Ama Serwaa Owusu', 'Yaw Osei Darko', 'Efua Ansah', 'Kofi Adjei', 'Nana Abena Yeboah',
  'Akosua Frimpong', 'Selorm Agbeko', 'Comfort Asare', 'Ibrahim Abdul-Rahman', 'Linda Quartey',
  'Kojo Antwi', 'Adjoa Mensah', 'Tetteh Quarshie', 'Grace Nyarko', 'Samuel Tetteh',
]

function buildTransaction(index, ownerId, ownerName) {
  const category = pick(['food', 'transport', 'shopping', 'bills', 'airtime', 'transfer', 'income', 'transfer', 'food', 'shopping'])
  const isIncoming = category === 'income'
  const merchant = pick(MERCHANTS[category])
  const counterparty = isIncoming ? merchant : category === 'transfer' ? pick(RECIPIENTS) : merchant

  const ranges = {
    food: [18, 320],
    transport: [12, 180],
    shopping: [85, 2400],
    bills: [95, 1200],
    airtime: [10, 200],
    transfer: [50, 6500],
    income: [3200, 44000],
    loans: [1200, 4800],
    fees: [1, 40],
  }
  const [min, max] = ranges[category]
  const amount = between(min, max)

  const statusRoll = rnd()
  const status = statusRoll > 0.965 ? 'failed' : statusRoll > 0.93 ? 'pending' : 'completed'

  return {
    id: `tx-${ownerId}-${index}`,
    accountId: `${ownerId}-${isIncoming && rnd() > 0.7 ? 'savings' : 'checking'}`,
    userId: ownerId,
    category,
    merchant,
    counterparty,
    amount: Number((isIncoming ? amount : -amount).toFixed(2)),
    currency: 'GHS',
    status,
    createdAt: daysAgo(Math.floor(index * 1.7), 8 + Math.floor(rnd() * 12), Math.floor(rnd() * 59)),
    reference: `AUB${String(1000000000 + index * 7919 + ownerName.length * 131).slice(0, 10)}`,
    channel: pick(['Mobile app', 'Web', 'USSD *144#', 'ATM', 'POS']),
    balanceAfter: 0,
    note: '',
    senderName: isIncoming ? counterparty : ownerName,
    senderAccount: `1440${String(200000000 + index * 1013).slice(0, 9)}`,
    receiverName: isIncoming ? ownerName : counterparty,
    receiverAccount: `1440${String(300000000 + index * 2137).slice(0, 9)}`,
    fee: 0,
  }
}

function buildLedger(userId, count, ownerName) {
  const txs = Array.from({ length: count }, (_, i) => buildTransaction(i, userId, ownerName))
  // Newest first, then compute running balance.
  txs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  let running = openBalances[userId]?.checking ?? 0
  return txs.map((tx) => {
    running = Number((running - tx.amount).toFixed(2))
    return { ...tx, balanceAfter: running }
  })
}

export const seedTransactions = {
  'u-kwame': buildLedger('u-kwame', 64, 'Kwame Mensah Boateng'),
  'u-ama': buildLedger('u-ama', 38, 'Ama Serwaa Owusu'),
  'u-yaw': buildLedger('u-yaw', 52, 'Yaw Osei Darko'),
  'u-efua': buildLedger('u-efua', 12, 'Efua Ansah'),
  'u-kojo': buildLedger('u-kojo', 6, 'Kojo Asante'),
}

/* -------------------------------------------------------------------------- */
/*  Beneficiaries                                                              */
/* -------------------------------------------------------------------------- */

export const seedBeneficiaries = [
  { id: 'bn-1', userId: 'u-kwame', name: 'Ama Serwaa Owusu', account: '1440774219083', bank: 'AUB Bank', bankCode: '0101', phone: '+233201998877', nickname: 'Ama (sister)', createdAt: daysAgo(180) },
  { id: 'bn-2', userId: 'u-kwame', name: 'Yaw Osei Darko', account: '1301556677889', bank: 'Absa Bank Ghana', bankCode: '1301', phone: '+233557334411', nickname: 'Yaw — Agro', createdAt: daysAgo(140) },
  { id: 'bn-3', userId: 'u-kwame', name: 'Efua Ansah', account: '1440339920118', bank: 'AUB Bank', bankCode: '0101', phone: '+233244889900', nickname: 'Landlady', createdAt: daysAgo(96) },
  { id: 'bn-4', userId: 'u-kwame', name: 'Kofi Adjei', account: '2301447788990', bank: 'Standard Chartered Ghana', bankCode: '2301', phone: '+233207766554', nickname: 'Kofi', createdAt: daysAgo(61) },
  { id: 'bn-5', userId: 'u-kwame', name: 'Grace Nyarko', account: 'MTN 0244556677', bank: 'MTN MoMo', bankCode: 'mtn', phone: '+233244556677', nickname: 'Grace MoMo', createdAt: daysAgo(30) },
  { id: 'bn-6', userId: 'u-ama', name: 'Kwame Mensah Boateng', account: '1440123456789', bank: 'AUB Bank', bankCode: '0101', phone: '+233244556677', nickname: 'Kwame', createdAt: daysAgo(120) },
]

/* -------------------------------------------------------------------------- */
/*  Cards                                                                      */
/* -------------------------------------------------------------------------- */

export const seedCards = [
  {
    id: 'card-1',
    userId: 'u-kwame',
    profileId: 'aub-executive',
    holder: 'KWAME M BOATENG',
    network: 'Visa',
    kind: 'Credit',
    tier: 'Executive',
    type: 'physical',
    expiry: '09/29',
    last4: '4821',
    status: 'active',
    frozen: false,
    creditLimit: 150000,
    used: 23840.66,
    balance: 23840.66,
    issuedAt: daysAgo(320),
    controls: { online: true, atm: true, international: true, contactless: true, recurring: true },
    limits: { online: 250000, atm: 20000, international: 150000, contactless: 5000 },
  },
  {
    id: 'card-2',
    userId: 'u-kwame',
    profileId: 'aub-virtual',
    holder: 'KWAME M BOATENG',
    network: 'Visa',
    kind: 'Virtual',
    tier: 'Digital',
    type: 'virtual',
    expiry: '04/28',
    last4: '7734',
    status: 'active',
    frozen: false,
    issuedAt: daysAgo(46),
    label: 'Subscriptions',
    controls: { online: true, atm: false, international: true, contactless: true, recurring: true },
    limits: { online: 20000, atm: 0, international: 10000, contactless: 1000 },
  },
  {
    id: 'card-3',
    userId: 'u-kwame',
    profileId: 'aub-gold',
    holder: 'KWAME M BOATENG',
    network: 'Mastercard',
    kind: 'Debit',
    tier: 'Gold',
    type: 'physical',
    expiry: '12/27',
    last4: '9012',
    status: 'active',
    frozen: true,
    issuedAt: daysAgo(540),
    controls: { online: true, atm: true, international: false, contactless: true, recurring: true },
    limits: { online: 50000, atm: 8000, international: 0, contactless: 1500 },
  },
  {
    id: 'card-4',
    userId: 'u-ama',
    profileId: 'aub-classic',
    holder: 'AMA S OWUSU',
    network: 'Visa',
    kind: 'Debit',
    tier: 'Standard',
    type: 'physical',
    expiry: '07/28',
    last4: '3390',
    status: 'active',
    frozen: false,
    issuedAt: daysAgo(200),
    controls: { online: true, atm: true, international: true, contactless: true, recurring: true },
    limits: { online: 10000, atm: 3000, international: 5000, contactless: 500 },
  },
]

/* -------------------------------------------------------------------------- */
/*  Loans & mortgages                                                          */
/* -------------------------------------------------------------------------- */

export const seedLoans = [
  {
    id: 'loan-1',
    userId: 'u-kwame',
    productId: 'personal',
    productName: 'Personal Loan',
    principal: 60000,
    rate: 22.5,
    termMonths: 36,
    monthlyPayment: 2297.42,
    balance: 38412.9,
    nextDue: daysAgo(-9),
    status: 'active',
    disbursedAt: daysAgo(190),
    paidToDate: 21587.1,
  },
  {
    id: 'loan-2',
    userId: 'u-kwame',
    productId: 'auto',
    productName: 'Auto Loan — Toyota Land Cruiser Prado',
    principal: 480000,
    rate: 19.9,
    termMonths: 60,
    monthlyPayment: 12640.55,
    balance: 372118.4,
    nextDue: daysAgo(-9),
    status: 'active',
    disbursedAt: daysAgo(310),
    paidToDate: 107847.6,
  },
  {
    id: 'loan-3',
    userId: 'u-yaw',
    productId: 'business',
    productName: 'SME Business Loan — Darko Agro',
    principal: 1200000,
    rate: 24,
    termMonths: 48,
    monthlyPayment: 39452.18,
    balance: 812004.75,
    nextDue: daysAgo(-14),
    status: 'active',
    disbursedAt: daysAgo(420),
    paidToDate: 387995.25,
  },
]

export const seedMortgages = [
  {
    id: 'mtg-1',
    userId: 'u-kwame',
    productId: 'standard',
    productName: 'Standard Home Mortgage',
    property: '4-Bedroom Townhouse, East Legon Hills',
    valuation: 2400000,
    principal: 1920000,
    rate: 16.5,
    termYears: 25,
    monthlyPayment: 27618.4,
    balance: 1704882.15,
    nextDue: daysAgo(-19),
    status: 'active',
    disbursedAt: daysAgo(760),
    ltv: 80,
  },
]

/* -------------------------------------------------------------------------- */
/*  Savings goals & investments                                                */
/* -------------------------------------------------------------------------- */

export const seedGoals = [
  { id: 'g-1', userId: 'u-kwame', name: 'Land at Aburi', target: 350000, saved: 128400, deadline: '2027-06-30', color: '#D4AF37', autoSave: 5000 },
  { id: 'g-2', userId: 'u-kwame', name: 'Emergency fund', target: 100000, saved: 82150, deadline: '2026-12-31', color: '#16A34A', autoSave: 3000 },
  { id: 'g-3', userId: 'u-kwame', name: 'Family trip — Dubai', target: 60000, saved: 21900, deadline: '2026-12-15', color: '#2563EB', autoSave: 1500 },
]

export const seedInvestments = [
  { id: 'inv-1', userId: 'u-kwame', productId: 'tb-91', name: '91-Day Treasury Bill', principal: 100000, rate: 18.4, maturity: daysAgo(-42), status: 'active', accrued: 3024.66 },
  { id: 'inv-2', userId: 'u-kwame', productId: 'fd-365', name: '1-Year Fixed Deposit', principal: 50000, rate: 17.1, maturity: daysAgo(-200), status: 'active', accrued: 4921.23 },
  { id: 'inv-3', userId: 'u-kwame', productId: 'money', name: 'Money Market Fund', principal: 35000, rate: 16.3, maturity: null, status: 'active', accrued: 1188.4 },
]

/* -------------------------------------------------------------------------- */
/*  Notifications                                                              */
/* -------------------------------------------------------------------------- */

const NOUNS = [
  ['transaction', 'Transfer received', 'You received GHS 4,200.00 from Ama Serwaa Owusu.', false, 0.02],
  ['security', 'New sign-in detected', 'A new device signed in to AUB from Accra, Ghana.', true, 0.05],
  ['transaction', 'Bill paid', 'ECG Electricity — GHS 486.20 paid successfully.', false, 0.2],
  ['promotion', 'Executive card upgrade', 'You are pre-approved for the AUB Executive card with unlimited lounge access.', false, 0.4],
  ['transaction', 'Salary credited', 'GHS 42,500.00 credited from Tullow Ghana Ltd.', false, 0.9],
  ['security', 'Card control changed', 'International transactions were enabled on your AUB Executive card.', true, 1.4],
  ['transaction', 'Airtime purchase', 'MTN Airtime — GHS 100.00 to 0244556677.', false, 1.9],
  ['promotion', 'Savings boost', 'Earn 12.5% p.a. — move idle cash into AUB Savings today.', false, 2.4],
  ['transaction', 'Loan instalment', 'Personal loan instalment of GHS 2,297.42 scheduled for the 9th.', false, 3.1],
  ['security', 'PIN changed', 'Your transaction PIN was changed successfully.', true, 4.2],
  ['transaction', 'Transfer sent', 'GHS 1,500.00 sent to Kofi Adjei (Standard Chartered).', false, 5.0],
  ['promotion', 'Refer and earn', 'Invite a friend and both get GHS 50 when they open an account.', false, 6.1],
]

export const seedNotifications = NOUNS.map(([category, title, body, important, days], i) => ({
  id: `nt-${i}`,
  userId: 'u-kwame',
  category,
  title,
  body,
  important,
  read: i > 4,
  createdAt: daysAgo(days, 9 + i, (i * 7) % 60),
  actionLabel: category === 'security' ? 'Review activity' : category === 'promotion' ? 'Learn more' : 'View details',
}))

/* -------------------------------------------------------------------------- */
/*  Security events / audit trail                                              */
/* -------------------------------------------------------------------------- */

export const seedSecurityEvents = [
  { id: 'se-1', userId: 'u-kwame', type: 'sign-in', label: 'Sign-in from new device', device: 'iPhone 16 Pro · Accra, GH', ip: '197.251.14.88', result: 'success', at: daysAgo(0.05) },
  { id: 'se-2', userId: 'u-kwame', type: 'control', label: 'International transactions enabled', device: 'AUB iOS', ip: '197.251.14.88', result: 'success', at: daysAgo(1.4) },
  { id: 'se-3', userId: 'u-kwame', type: 'pin', label: 'Transaction PIN changed', device: 'AUB Web · Kumasi, GH', ip: '41.66.203.7', result: 'success', at: daysAgo(4.2) },
  { id: 'se-4', userId: 'u-kwame', type: 'sign-in', label: 'Failed PIN attempt (3 of 5)', device: 'Chrome · Windows', ip: '154.160.9.21', result: 'failed', at: daysAgo(6.7) },
  { id: 'se-5', userId: 'u-kwame', type: 'export', label: 'Statement exported (PDF)', device: 'AUB Web', ip: '197.251.14.88', result: 'success', at: daysAgo(9.1) },
  { id: 'se-6', userId: 'u-kwame', type: 'transfer', label: 'High-value transfer authorised', device: 'AUB iOS', ip: '197.251.14.88', result: 'success', at: daysAgo(11.5) },
]

/* -------------------------------------------------------------------------- */
/*  Devices                                                                    */
/* -------------------------------------------------------------------------- */

export const seedDevices = [
  { id: 'dev-1', userId: 'u-kwame', name: 'iPhone 16 Pro', os: 'iOS 19.2', location: 'Accra, Ghana', lastActive: daysAgo(0.02), current: true, trusted: true },
  { id: 'dev-2', userId: 'u-kwame', name: 'MacBook Pro 14"', os: 'macOS 26.1 · Chrome', location: 'Accra, Ghana', lastActive: daysAgo(2.3), current: false, trusted: true },
  { id: 'dev-3', userId: 'u-kwame', name: 'Windows Desktop', os: 'Windows 11 · Edge', location: 'Kumasi, Ghana', lastActive: daysAgo(12.8), current: false, trusted: false },
]

/* -------------------------------------------------------------------------- */
/*  Static reference data                                                      */
/* -------------------------------------------------------------------------- */

export const billerDirectory = BILLERS
export const loanDirectory = LOAN_PRODUCTS
export const mortgageDirectory = MORTGAGE_PRODUCTS
export const cardProfiles = CARD_PROFILES
export const accountTypes = ACCOUNT_TYPES

/** FX reference rates — demo values. TODO: replace with real API */
export const fxRates = {
  USD: { code: 'USD', symbol: '$', rate: 12.85, change: -0.12 },
  GBP: { code: 'GBP', symbol: '£', rate: 16.42, change: 0.08 },
  EUR: { code: 'EUR', symbol: '€', rate: 13.98, change: -0.04 },
  NGN: { code: 'NGN', symbol: '₦', rate: 0.0084, change: 0.21 },
  XOF: { code: 'XOF', symbol: 'CFA', rate: 0.0209, change: 0.0 },
}

/** Ghana Card lookup table for the identity check simulation. */
export const identityDirectory = seedUsers.reduce((acc, u) => {
  acc[u.ghanaCard] = { fullName: u.fullName, dob: u.dob, nationality: u.nationality, photoId: `NCIA-${u.ghanaCard.slice(4, 13)}` }
  return acc
}, {})


/** Loan & mortgage applications awaiting admin decision. */
export const seedCreditApplications = [
  { id: 'ca-1', userId: 'u-ama', product: 'Personal Loan', purpose: 'School fees — KNUST', amount: 45000, termMonths: 24, rate: 15.5, dti: 0.31, status: 'pending', submittedAt: daysAgo(0, 6, 20) },
  { id: 'ca-2', userId: 'u-yaw', product: 'Auto Loan', purpose: 'Delivery vans (2) for SME', amount: 380000, termMonths: 48, rate: 17.9, dti: 0.38, status: 'pending', submittedAt: daysAgo(1, 3, 45) },
  { id: 'ca-3', userId: 'u-efua', product: 'Mortgage — First Home', purpose: '2-bed apartment, East Legon', amount: 950000, termMonths: 240, rate: 14.9, dti: 0.42, status: 'review', submittedAt: daysAgo(3, 7, 5) },
  { id: 'ca-4', userId: 'u-kojo', product: 'Debt Consolidation', purpose: 'Consolidate 3 micro-loans', amount: 18500, termMonths: 18, rate: 16.5, dti: 0.44, status: 'review', submittedAt: daysAgo(4, 2, 30) },
  { id: 'ca-5', userId: 'u-kwame', product: 'Personal Loan', purpose: 'Solar backup for home', amount: 60000, termMonths: 36, rate: 15.5, dti: 0.22, status: 'approved', submittedAt: daysAgo(40, 9, 0) },
]

/** Effective only within this browser's demonstration database. */
export const seedAdminSettings = {
  announcement: '',
  maintenance: false,
  idleMinutes: 5,
  otpSeconds: 300,
  resendSeconds: 30,
}

/** Honest control coverage: implemented demo behavior vs production work. */
export const seedAdminControls = [
  { pillar: 'Confidentiality', items: [
    { label: 'Role-gated console', detail: 'Customer sessions are redirected; mock API calls check the active staff role.', state: 'Demo' },
    { label: 'Restricted card details', detail: 'Staff sees card metadata and last four digits, not CVV or full PAN.', state: 'Implemented' },
    { label: 'Server-side authorization', detail: 'Required before real customers or private staff access.', state: 'Required' },
  ] },
  { pillar: 'Integrity', items: [
    { label: 'Audited decisions', detail: 'KYC, credit, card and policy changes capture actor, reason and timestamp.', state: 'Demo' },
    { label: 'Read-only ledger amounts', detail: 'Staff can flag entries but cannot rewrite balances or posted amounts.', state: 'Implemented' },
    { label: 'Tamper-proof audit', detail: 'LocalStorage history is editable; immutable server records are not connected.', state: 'Required' },
  ] },
  { pillar: 'Availability', items: [
    { label: 'Static site and deep links', detail: 'Render serves the SPA over HTTPS with route rewriting.', state: 'Implemented' },
    { label: 'Maintenance controls', detail: 'Financial demo operations are paused without blocking staff recovery.', state: 'Demo' },
    { label: 'Bank-grade recovery', detail: 'Monitoring, tested backups and multi-region recovery need a backend.', state: 'Required' },
  ] },
]

export default {
  seedUsers,
  seedAccounts,
  seedTransactions,
  seedBeneficiaries,
  seedCards,
  seedLoans,
  seedMortgages,
  seedGoals,
  seedInvestments,
  seedNotifications,
  seedSecurityEvents,
  seedDevices,
}
