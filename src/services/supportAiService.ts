import {
  CustomerSupportConfig,
  GameSettings,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
} from '../types/game';
import {
  MAX_DEPOSIT,
  MAX_WITHDRAWAL,
  MIN_DEPOSIT,
  MIN_WITHDRAWAL,
} from './upiService';

export type SupportActionKind = 'contact' | 'recharge' | 'rules';

export interface SupportChatAction {
  label: string;
  kind: SupportActionKind;
}

export interface SupportChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: number;
  action?: SupportChatAction;
}

export interface SupportAiContext {
  wallet: UserWallet;
  deposits: UpiDeposit[];
  withdrawals: UpiWithdrawal[];
  gameSettings: GameSettings;
  supportConfig: CustomerSupportConfig;
  isAdmin: boolean;
}

export const SUPPORT_QUICK_QUESTIONS: string[] = [
  'Withdrawal kab tak aayega?',
  'Deposit add hone me kitna time?',
  'Mera live status check karo',
  'Game rules & payout',
  '12-digit UTR kaha milega?',
  'Payment cut gaya, add nahi hua',
  'Min/Max limit & fee',
  'Customer support se baat karni hai',
];

type ReplyLang = 'hinglish' | 'hindi' | 'english';

// Normalize SMS/Hinglish shorthand and common spelling mistakes so typed queries match accurately.
const WORD_NORMALIZATION: Record<string, string> = {
  widraw: 'withdraw',
  widrawl: 'withdraw',
  withdral: 'withdraw',
  withdrw: 'withdraw',
  widhraw: 'withdraw',
  widro: 'withdraw',
  withdrow: 'withdraw',
  withdarwal: 'withdraw',
  widrawal: 'withdraw',
  withdawal: 'withdraw',
  withdrwal: 'withdraw',
  payot: 'payout',
  depost: 'deposit',
  diposit: 'deposit',
  dipozit: 'deposit',
  depo: 'deposit',
  diposite: 'deposit',
  deposite: 'deposit',
  rechrg: 'recharge',
  recharg: 'recharge',
  rechage: 'recharge',
  rechrge: 'recharge',
  addmoney: 'deposit',
  bal: 'balance',
  balnce: 'balance',
  balans: 'balance',
  wlt: 'wallet',
  wallt: 'wallet',
  blns: 'balance',
  tym: 'time',
  tm: 'time',
  tyme: 'time',
  tim: 'time',
  tme: 'time',
  smay: 'samay',
  nhi: 'nahi',
  ni: 'nahi',
  nah: 'nahi',
  na: 'nahi',
  nai: 'nahi',
  nhe: 'nahi',
  nh: 'nahi',
  h: 'hai',
  he: 'hai',
  hy: 'hai',
  hm: 'hum',
  kr: 'karo',
  kro: 'karo',
  krna: 'karna',
  krni: 'karni',
  krte: 'karte',
  krne: 'karne',
  kya: 'kya',
  ky: 'kya',
  kyu: 'kyun',
  q: 'kyun',
  kb: 'kab',
  kese: 'kaise',
  kase: 'kaise',
  kaha: 'kahan',
  kha: 'kahan',
  kdr: 'kahan',
  kitn: 'kitna',
  kitne: 'kitna',
  ktna: 'kitna',
  ktne: 'kitna',
  btao: 'batao',
  bta: 'batao',
  btaye: 'batao',
  bataiye: 'batao',
  chk: 'check',
  chck: 'check',
  chek: 'check',
  stts: 'status',
  stat: 'status',
  staus: 'status',
  stuts: 'status',
  ayga: 'aayega',
  ayega: 'aayega',
  aega: 'aayega',
  aaega: 'aayega',
  aayga: 'aayega',
  aya: 'aaya',
  aa: 'aaya',
  aay: 'aaya',
  gya: 'gaya',
  gye: 'gaya',
  gyi: 'gaya',
  cut: 'cut',
  kt: 'cut',
  kat: 'cut',
  kate: 'cut',
  katgaya: 'cut gaya',
  deduct: 'cut',
  deducted: 'cut',
  rupy: 'rupees',
  rupay: 'rupees',
  rupye: 'rupees',
  rs: 'rupees',
  inr: 'rupees',
  paisa: 'paisa',
  paise: 'paisa',
  pese: 'paisa',
  pisa: 'paisa',
  pesa: 'paisa',
  num: 'number',
  no: 'number',
  nmbr: 'number',
  nuber: 'number',
  utrno: 'utr number',
  ref: 'reference',
  refno: 'reference number',
  txnid: 'transaction id',
  txn: 'transaction',
  trnx: 'transaction',
  gpay: 'gpay',
  googlepay: 'gpay',
  phonpe: 'phonepe',
  fonepe: 'phonepe',
  phonpy: 'phonepe',
  phnpe: 'phonepe',
  pytm: 'paytm',
  paytem: 'paytm',
  fampay: 'fampay',
  famapp: 'fampay',
  fampayapp: 'fampay',
  glt: 'galat',
  glti: 'galat',
  wrng: 'wrong',
  rong: 'wrong',
  pndng: 'pending',
  pendng: 'pending',
  panding: 'pending',
  pnding: 'pending',
  fail: 'failed',
  faild: 'failed',
  aproved: 'approved',
  aprov: 'approve',
  aprove: 'approve',
  rejc: 'reject',
  rjct: 'reject',
  rejet: 'reject',
  refnd: 'refund',
  rfnd: 'refund',
  waps: 'wapas',
  vap: 'wapas',
  vapas: 'wapas',
  lgta: 'lagta',
  lgega: 'lagega',
  lga: 'laga',
  acc: 'account',
  ac: 'account',
  acnt: 'account',
  pwd: 'password',
  pasword: 'password',
  passwrd: 'password',
  psw: 'password',
  lgn: 'login',
  lgin: 'login',
  sgn: 'login',
  prblm: 'problem',
  prob: 'problem',
  prblem: 'problem',
  issu: 'issue',
  isue: 'issue',
  hlp: 'help',
  plz: 'please',
  pls: 'please',
  msg: 'message',
  msgs: 'message',
  supprt: 'support',
  suprt: 'support',
  suport: 'support',
  custmr: 'customer',
  cstmr: 'customer',
  cstomer: 'customer',
  mra: 'mera',
  mre: 'mera',
  meri: 'mera',
  mere: 'mera',
  bheja: 'bheja',
  bhej: 'bheja',
  bheji: 'bheja',
  bhejne: 'bheja',
  nikl: 'nikal',
  nikalu: 'nikal',
  nikalna: 'nikal',
  nikale: 'nikal',
  dal: 'daal',
  dala: 'daal',
  daali: 'daal',
  ruls: 'rules',
  rul: 'rules',
  ruel: 'rules',
  khl: 'khel',
  khele: 'khel',
  khelna: 'khel',
  kheln: 'khel',
  khelo: 'khel',
  clr: 'color',
  colr: 'color',
  colour: 'color',
  grn: 'green',
  gren: 'green',
  vlt: 'violet',
  voilet: 'violet',
  voilt: 'violet',
  ordr: 'order',
  ordrs: 'orders',
  ord: 'order',
  histry: 'history',
  hstry: 'history',
  hist: 'history',
  lmt: 'limit',
  limt: 'limit',
  minm: 'minimum',
  maxm: 'maximum',
  chrg: 'charge',
  chrge: 'charge',
  fee: 'fee',
  fees: 'fee',
  scam: 'scam',
  frod: 'fraud',
  fke: 'fake',
  thx: 'thanks',
  tnx: 'thanks',
  thnks: 'thanks',
  tq: 'thanks',
  ty: 'thanks',
  shukria: 'shukriya',
  dhnyawad: 'dhanyawad',
  dost: 'friend',
  bro: 'friend',
  bhai: 'friend',
  sir: 'friend',
  ji: '',
  yaar: '',
  yr: '',
};

function normalizeQuery(raw: string): string {
  const lower = raw
    .toLowerCase()
    .replace(/google\s+pay/g, 'gpay')
    .replace(/phone\s+pe/g, 'phonepe')
    .replace(/fam\s+app/g, 'fampay')
    .replace(/fam\s+pay/g, 'fampay')
    .replace(/pay\s+tm/g, 'paytm')
    .replace(/add\s+money/g, 'deposit')
    .replace(/cash\s+out/g, 'withdraw')
    .replace(/customer\s+care/g, 'customer support')
    .replace(/help\s+line/g, 'customer support')
    .replace(/[₹,]/g, ' ')
    .replace(/[?!.;:()[\]{}"'`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!lower) return '';
  return lower
    .split(' ')
    .map((tok) => (tok in WORD_NORMALIZATION ? WORD_NORMALIZATION[tok] : tok))
    .filter(Boolean)
    .join(' ');
}

function detectLanguage(text: string): ReplyLang {
  if (/[\u0900-\u097F]/.test(text)) return 'hindi';
  const lower = text.toLowerCase();
  const hinglishSignals = [
    'kab',
    'kaise',
    'kaha',
    'kahan',
    'kitna',
    'kitne',
    'mera',
    'mere',
    'meri',
    'hai',
    'nahi',
    'nhi',
    'hua',
    'hoga',
    'kya',
    'kyu',
    'kyun',
    'paisa',
    'paise',
    'aayega',
    'aaya',
    'karo',
    'kare',
    'karna',
    'karni',
    'batao',
    'milega',
    'wala',
    'samay',
    'baat',
    'gaya',
    'chahiye',
    'lagta',
    'lagega',
    'dikhao',
    'nikal',
    'daal',
    'wapas',
    'galat',
    'bheja',
    'rupay',
    'abhi',
    'tak',
    'mein',
    'me',
    'par',
    'se',
    'ka',
    'ki',
    'ke',
    'ko',
    'khel',
    'khele',
    'ho',
    'tha',
    'rahi',
    'raha',
    'bhi',
    'agar',
    'toh',
    'lekin',
  ];
  if (hinglishSignals.some((w) => new RegExp(`\\b${w}\\b`).test(lower))) {
    return 'hinglish';
  }
  return 'english';
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildContactHint(cfg: CustomerSupportConfig, lang: ReplyLang): string {
  const channels: string[] = [];
  if (cfg.telegramLink) channels.push('Telegram');
  if (cfg.whatsappLink) channels.push('WhatsApp');
  if (cfg.supportEmail) channels.push('Email');
  if (channels.length === 0) {
    return lang === 'english'
      ? 'You can open the **Contact Support** tab to reach our Customer Support team once contact links are added.'
      : 'Direct help ke liye **Contact Support** tab open karein — jaise hi contact links update honge wahan dikh jayenge.';
  }
  const joined = channels.join(', ');
  return lang === 'english'
    ? `You can reach our **Customer Support team** directly via **${joined}** from the Contact Support tab.`
    : lang === 'hindi'
      ? `सीधे मदद के लिए **Contact Support** टैब से **${joined}** पर हमारी Customer Support टीम से संपर्क करें।`
      : `Seedhi help ke liye **Contact Support** tab se **${joined}** par hamari Customer Support team ko message karein.`;
}

function buildUtrLookupReply(
  utr: string,
  ctx: SupportAiContext,
  lang: ReplyLang
): { text: string; action?: SupportChatAction } {
  const match = ctx.deposits.find((d) => d.utr.replace(/\D/g, '') === utr);
  if (match) {
    const statusText =
      match.status === 'approved'
        ? lang === 'english'
          ? 'Approved & credited to your wallet.'
          : 'Approved ho chuka hai aur wallet me add ho gaya hai.'
        : match.status === 'rejected'
          ? lang === 'english'
            ? 'Rejected during verification. Please contact Customer Support with your payment screenshot.'
            : 'Verification me reject hua hai. Kripya payment screenshot ke saath Customer Support se sampark karein.'
          : lang === 'english'
            ? 'Pending verification. Usually approved within 5–30 minutes.'
            : 'Verification pending hai. Aam taur par 5–30 minutes me verify hokar wallet me add ho jata hai.';

    return {
      text:
        lang === 'english'
          ? `Found deposit for UTR **${utr}**:\n• Amount: **${formatInr(match.amount)}**\n• Status: **${match.status.toUpperCase()}**\n• Info: ${statusText}${match.adminNote ? `\n• Support Note: ${match.adminNote}` : ''}`
          : `UTR **${utr}** ka deposit record mil gaya:\n• Amount: **${formatInr(match.amount)}**\n• Status: **${match.status.toUpperCase()}**\n• Update: ${statusText}${match.adminNote ? `\n• Support Note: ${match.adminNote}` : ''}`,
      action:
        match.status === 'approved'
          ? undefined
          : { label: 'Contact Support', kind: 'contact' },
    };
  }

  return {
    text:
      lang === 'english'
        ? `I could not find UTR **${utr}** in your deposit history yet.\n• If you haven't submitted it, open **Recharge**, enter the amount & paste this 12-digit UTR.\n• If you already paid and submitted a different UTR, share your screenshot with **Customer Support**.`
        : `Aapki deposit history me UTR **${utr}** abhi nahi mila.\n• Agar aapne submit nahi kiya hai to **Recharge** open karke amount daalein aur yeh 12-digit UTR paste karein.\n• Agar pehle submit kiya tha ya galti se alag UTR chala gaya, to payment screenshot **Customer Support** ko bhej dein.`,
    action: { label: 'Open Recharge', kind: 'recharge' },
  };
}

function buildAmountLookupReply(
  amount: number,
  normalizedQuery: string,
  ctx: SupportAiContext,
  lang: ReplyLang
): { text: string; action?: SupportChatAction } | null {
  const isWithdrawCtx = /\b(withdraw|payout|nikal)\b/.test(normalizedQuery);
  const isDepositCtx = /\b(deposit|recharge|bheja|daal|pay|paid)\b/.test(
    normalizedQuery
  );

  if (isWithdrawCtx) {
    const wdMatch = ctx.withdrawals.find((w) => Math.abs(w.amount - amount) < 0.01);
    if (wdMatch) {
      return {
        text:
          lang === 'english'
            ? `Found your **${formatInr(wdMatch.amount)}** withdrawal request:\n• UPI ID: **${wdMatch.upiId}**\n• Status: **${wdMatch.status.toUpperCase()}**\n• ${wdMatch.status === 'pending' ? 'Usually transferred within 15 minutes to 24 hours.' : wdMatch.status === 'paid' ? 'Amount has been sent to your UPI.' : 'Full amount refunded back to your wallet.'}${wdMatch.adminNote ? `\n• Support Note: ${wdMatch.adminNote}` : ''}`
            : `Aapka **${formatInr(wdMatch.amount)}** ka withdrawal record mil gaya:\n• UPI ID: **${wdMatch.upiId}**\n• Status: **${wdMatch.status.toUpperCase()}**\n• ${wdMatch.status === 'pending' ? 'Aam taur par 15 minutes se 24 hours me UPI me transfer hota hai.' : wdMatch.status === 'paid' ? 'Amount aapke UPI me bheja ja chuka hai.' : 'Poora paisa wapas aapke wallet me refund ho gaya hai.'}${wdMatch.adminNote ? `\n• Support Note: ${wdMatch.adminNote}` : ''}`,
        action:
          wdMatch.status === 'paid'
            ? undefined
            : { label: 'Contact Support', kind: 'contact' },
      };
    }
  }

  if (isDepositCtx) {
    const depMatch = ctx.deposits.find((d) => Math.abs(d.amount - amount) < 0.01);
    if (depMatch) {
      return {
        text:
          lang === 'english'
            ? `Found your **${formatInr(depMatch.amount)}** deposit request:\n• UTR: **${depMatch.utr}**\n• Status: **${depMatch.status.toUpperCase()}**\n• ${depMatch.status === 'pending' ? 'Pending verification (usually 5–30 minutes).' : depMatch.status === 'approved' ? 'Already credited to your wallet balance.' : 'Rejected — please check your UTR or contact Customer Support.'}${depMatch.adminNote ? `\n• Support Note: ${depMatch.adminNote}` : ''}`
            : `Aapka **${formatInr(depMatch.amount)}** ka deposit record mil gaya:\n• UTR: **${depMatch.utr}**\n• Status: **${depMatch.status.toUpperCase()}**\n• ${depMatch.status === 'pending' ? 'Verification pending hai (aam taur par 5–30 minutes lagte hain).' : depMatch.status === 'approved' ? 'Aapke wallet me credit ho chuka hai.' : 'Reject hua hai — UTR check karein ya Customer Support se baat karein.'}${depMatch.adminNote ? `\n• Support Note: ${depMatch.adminNote}` : ''}`,
        action:
          depMatch.status === 'approved'
            ? undefined
            : { label: 'Contact Support', kind: 'contact' },
      };
    }
  }

  return null;
}

function buildDepositStatusReply(
  deposits: UpiDeposit[],
  lang: ReplyLang
): { text: string; action?: SupportChatAction } {
  const pending = deposits.filter((d) => d.status === 'pending');
  const latest = deposits[0];

  if (!latest) {
    return {
      text:
        lang === 'english'
          ? `You don't have any deposit requests yet.\nMinimum deposit is **₹${MIN_DEPOSIT}** via UPI / QR with your 12-digit UTR number.`
          : lang === 'hindi'
            ? `अभी आपका कोई deposit request नहीं है।\nMinimum deposit **₹${MIN_DEPOSIT}** है (UPI / QR + 12-digit UTR)।`
            : `Abhi aapka koi deposit request nahi hai.\nRecharge karne ke liye minimum **₹${MIN_DEPOSIT}** (UPI / QR + 12-digit UTR) submit kar sakte hain.`,
      action: { label: 'Open Recharge', kind: 'recharge' },
    };
  }

  if (pending.length > 0) {
    const p = pending[0];
    return {
      text:
        lang === 'english'
          ? `You have **${pending.length} pending deposit${pending.length > 1 ? 's' : ''}**:\n• Latest: **${formatInr(p.amount)}**\n• UTR: **${p.utr}**\n• Status: **PENDING**\n\nOur Customer Support team usually verifies deposits within **5–30 minutes**. If it takes longer, send your payment screenshot from Contact Support.`
          : `Aapke **${pending.length} deposit request pending** hain:\n• Latest Amount: **${formatInr(p.amount)}**\n• UTR: **${p.utr}**\n• Status: **PENDING**\n\nHamari Customer Support team aam taur par **5–30 minutes** me UTR verify karke balance add kar deti hai. Zyada time lage to Contact Support me screenshot bhej dein.`,
      action: { label: 'Contact Support', kind: 'contact' },
    };
  }

  return {
    text:
      lang === 'english'
        ? `No pending deposits right now.\n• Latest Deposit: **${formatInr(latest.amount)}** (UTR: **${latest.utr}**)\n• Status: **${latest.status.toUpperCase()}**${latest.adminNote ? `\n• Support Note: ${latest.adminNote}` : ''}`
        : `Abhi koi deposit pending nahi hai.\n• Latest Deposit: **${formatInr(latest.amount)}** (UTR: **${latest.utr}**)\n• Status: **${latest.status.toUpperCase()}**${latest.adminNote ? `\n• Support Note: ${latest.adminNote}` : ''}`,
    action:
      latest.status === 'rejected'
        ? { label: 'Contact Support', kind: 'contact' }
        : { label: 'Open Recharge', kind: 'recharge' },
  };
}

function buildWithdrawalStatusReply(
  withdrawals: UpiWithdrawal[],
  lang: ReplyLang
): { text: string; action?: SupportChatAction } {
  const pending = withdrawals.filter((w) => w.status === 'pending');
  const latest = withdrawals[0];

  if (!latest) {
    return {
      text:
        lang === 'english'
          ? `You don't have any withdrawal requests yet.\nMinimum withdrawal is **₹${MIN_WITHDRAWAL}** with **₹0 gateway fee**.`
          : `Abhi aapka koi withdrawal request nahi hai.\nMinimum withdrawal **₹${MIN_WITHDRAWAL}** hai aur transfer fee **₹0 (Bilkul Free)** hai.`,
    };
  }

  if (pending.length > 0) {
    const p = pending[0];
    return {
      text:
        lang === 'english'
          ? `You have **${pending.length} pending withdrawal${pending.length > 1 ? 's' : ''}**:\n• Latest: **${formatInr(p.amount)}** → **${p.upiId}**\n• Status: **PENDING**\n\nWithdrawals are processed within **15 minutes to 24 hours**. If rejected for any reason, 100% of the amount is automatically refunded to your wallet.`
          : `Aapke **${pending.length} withdrawal pending** hain:\n• Latest Amount: **${formatInr(p.amount)}** → **${p.upiId}**\n• Status: **PENDING**\n\nWithdrawal aam taur par **15 minutes se 24 hours** ke andar aapke UPI me bhej diya jata hai. Kisi reason se reject hone par 100% paisa wapas wallet me refund ho jata hai.`,
      action: { label: 'Contact Support', kind: 'contact' },
    };
  }

  return {
    text:
      lang === 'english'
        ? `No pending withdrawals right now.\n• Latest Withdrawal: **${formatInr(latest.amount)}** → **${latest.upiId}**\n• Status: **${latest.status.toUpperCase()}**${latest.adminNote ? `\n• Support Note: ${latest.adminNote}` : ''}`
        : `Abhi koi withdrawal pending nahi hai.\n• Latest Withdrawal: **${formatInr(latest.amount)}** → **${latest.upiId}**\n• Status: **${latest.status.toUpperCase()}**${latest.adminNote ? `\n• Support Note: ${latest.adminNote}` : ''}`,
    action:
      latest.status === 'rejected'
        ? { label: 'Contact Support', kind: 'contact' }
        : undefined,
  };
}

function buildFullStatusReply(
  ctx: SupportAiContext,
  lang: ReplyLang
): { text: string; action?: SupportChatAction } {
  const pendingDeps = ctx.deposits.filter((d) => d.status === 'pending');
  const pendingWds = ctx.withdrawals.filter((w) => w.status === 'pending');

  if (lang === 'english') {
    return {
      text: `**Your Live Account Summary:**\n• Wallet Balance: **${formatInr(ctx.wallet.balance)}**\n• Pending Deposits: **${pendingDeps.length}**${pendingDeps[0] ? ` (latest ${formatInr(pendingDeps[0].amount)}, UTR ${pendingDeps[0].utr})` : ''}\n• Pending Withdrawals: **${pendingWds.length}**${pendingWds[0] ? ` (latest ${formatInr(pendingWds[0].amount)} → ${pendingWds[0].upiId})` : ''}\n• Total Deposited: ${formatInr(ctx.wallet.totalDeposited)} | Withdrawn: ${formatInr(ctx.wallet.totalWithdrawn)}`,
      action:
        pendingDeps.length > 0 || pendingWds.length > 0
          ? { label: 'Contact Support', kind: 'contact' }
          : undefined,
    };
  }

  return {
    text: `**Aapka Live Account Summary:**\n• Wallet Balance: **${formatInr(ctx.wallet.balance)}**\n• Pending Deposits: **${pendingDeps.length}**${pendingDeps[0] ? ` (latest ${formatInr(pendingDeps[0].amount)}, UTR ${pendingDeps[0].utr})` : ''}\n• Pending Withdrawals: **${pendingWds.length}**${pendingWds[0] ? ` (latest ${formatInr(pendingWds[0].amount)} → ${pendingWds[0].upiId})` : ''}\n• Total Deposit: ${formatInr(ctx.wallet.totalDeposited)} | Total Withdraw: ${formatInr(ctx.wallet.totalWithdrawn)}`,
    action:
      pendingDeps.length > 0 || pendingWds.length > 0
        ? { label: 'Contact Support', kind: 'contact' }
        : undefined,
  };
}

interface IntentRule {
  id: string;
  phrases: string[];
  keywords: string[];
  weight?: number;
}

const INTENT_RULES: IntentRule[] = [
  {
    id: 'withdrawal_status',
    phrases: [
      'mera withdraw',
      'withdraw status',
      'payout status',
      'pending withdraw',
      'withdraw hua',
      'withdraw aaya',
      'payout aaya',
      'withdraw check',
      'withdraw nahi aaya',
      'withdraw kahan',
      'mera payout',
    ],
    keywords: ['withdrawstatus', 'payoutcheck'],
    weight: 5,
  },
  {
    id: 'deposit_status',
    phrases: [
      'mera deposit',
      'deposit status',
      'recharge status',
      'pending deposit',
      'deposit check',
      'approve hua',
      'deposit aaya',
      'add hua',
      'utr status',
      'recharge check',
      'mera recharge',
    ],
    keywords: ['depositstatus', 'rechargestatus'],
    weight: 5,
  },
  {
    id: 'payment_issue',
    phrases: [
      'cut gaya',
      'add nahi hua',
      'nahi aaya',
      'nahi mila',
      'wrong utr',
      'galat utr',
      'failed payment',
      'payment issue',
      'payment problem',
      'double payment',
      'not credited',
      'credit nahi',
      'paisa cut',
      'paisa nahi aaya',
      'paisa nahi mila',
      'bheja tha',
      'pay kiya tha',
      'payment stuck',
      'payment pending',
      'balance nahi badha',
      'deposit pending',
      'deposit nahi aaya',
      'recharge nahi hua',
      'recharge fail',
    ],
    keywords: ['failed', 'stuck', 'missing', 'galat', 'wrong', 'double', 'katgaya'],
    weight: 4,
  },
  {
    id: 'app_specific_gpay',
    phrases: ['gpay se', 'gpay utr', 'gpay payment', 'google pay'],
    keywords: ['gpay'],
    weight: 3,
  },
  {
    id: 'app_specific_phonepe',
    phrases: ['phonepe se', 'phonepe utr', 'phonepe payment'],
    keywords: ['phonepe'],
    weight: 3,
  },
  {
    id: 'app_specific_paytm',
    phrases: ['paytm se', 'paytm utr', 'paytm payment'],
    keywords: ['paytm'],
    weight: 3,
  },
  {
    id: 'app_specific_fampay',
    phrases: ['fampay se', 'fampay utr', 'fampay payment', 'fam app'],
    keywords: ['fampay'],
    weight: 3,
  },
  {
    id: 'live_status',
    phrases: [
      'status check',
      'mera status',
      'account status',
      'check status',
      'live status',
      'my status',
      'pura summary',
      'all status',
    ],
    keywords: ['status', 'summary'],
    weight: 3,
  },
  {
    id: 'balance',
    phrases: [
      'mera balance',
      'wallet balance',
      'kitna paisa',
      'how much balance',
      'check balance',
      'balance check',
      'paisa kitna',
    ],
    keywords: ['balance', 'wallet', 'funds', 'fund'],
    weight: 3,
  },
  {
    id: 'withdrawal_time',
    phrases: [
      'withdraw kab',
      'withdraw time',
      'payout time',
      'when will withdraw',
      'how long withdraw',
      'withdraw kaise',
      'nikal kaise',
      'kitna time withdraw',
      'withdraw kitna',
      'paisa nikal',
      'bank me kab',
      'upi me kab',
    ],
    keywords: ['withdraw', 'withdrawal', 'payout', 'nikal', 'cashout', 'विथड्रावल'],
    weight: 2,
  },
  {
    id: 'deposit_time',
    phrases: [
      'deposit kab',
      'recharge kab',
      'deposit time',
      'recharge time',
      'kitna samay',
      'kitna time',
      'how long deposit',
      'deposit kaise',
      'recharge kaise',
      'paisa kaise add',
      'add kaise',
      'money add',
      'add karne',
      'recharge karna',
      'deposit karna',
    ],
    keywords: ['deposit', 'recharge', 'samay', 'timing', 'डिपॉजिट', 'रिचार्ज', 'qr'],
    weight: 2,
  },
  {
    id: 'utr_help',
    phrases: [
      'utr kahan',
      'what is utr',
      'where is utr',
      '12 digit',
      '12 number',
      'reference number',
      'transaction id',
      'utr kya',
      'utr kaise',
      'utr number',
      'utr milega',
    ],
    keywords: ['utr', 'reference', 'refid', 'receipt'],
    weight: 3,
  },
  {
    id: 'game_win_loss',
    phrases: [
      'kaise jeete',
      'how to win',
      'win kaise',
      'haar gaya',
      'lost bet',
      'kyun hara',
      'win nahi mila',
      'winning amount',
      'payout nahi mila',
      'bet kaise',
      'bet lagaye',
      'prediction',
    ],
    keywords: ['jeete', 'haar', 'lost', 'win', 'winning', 'tips', 'trick', 'strategy', 'bet'],
    weight: 2,
  },
  {
    id: 'game_rules',
    phrases: [
      'game rule',
      'game rules',
      'kaise khel',
      'how to play',
      'service fee',
      'kitna milta',
      'winning rule',
      'color rule',
      'number rule',
      'payout multiplier',
      'color game',
      'parity game',
      'timer lock',
      '10 second',
      'game kya hai',
    ],
    keywords: [
      'rules',
      'rule',
      'payout',
      'multiplier',
      'green',
      'red',
      'violet',
      'parity',
      'play',
      'khel',
      'lock',
      'timer',
      'countdown',
      'नियम',
    ],
    weight: 2,
  },
  {
    id: 'limits',
    phrases: [
      'minimum deposit',
      'maximum deposit',
      'minimum withdraw',
      'maximum withdraw',
      'kitna daal',
      'kitna nikal',
      'limit kya',
      'gateway fee',
      'fee kitna',
      'charge kitna',
      'kitna charge',
      'min max',
    ],
    keywords: ['min', 'max', 'limit', 'minimum', 'maximum', 'charge', 'charges', 'fee', 'free'],
    weight: 2,
  },
  {
    id: 'orders_history',
    phrases: [
      'my orders',
      'bet history',
      'order history',
      'purana order',
      'all orders',
      'transaction history',
      'history kahan',
      'orders kahan',
      'record kahan',
      '50 order',
      'unlimited',
    ],
    keywords: ['orders', 'order', 'history', 'records', 'ledger', 'bets'],
    weight: 2,
  },
  {
    id: 'account_profile',
    phrases: [
      'user id',
      '10 digit',
      'forgot password',
      'password change',
      'naam change',
      'name change',
      'profile update',
      'address update',
      'login nahi',
      'account delete',
      'sign out',
    ],
    keywords: ['password', 'login', 'logout', 'profile', 'address', 'pincode', 'account', 'naam', 'name'],
    weight: 2,
  },
  {
    id: 'refund_safety',
    phrases: [
      'reject hone',
      'refund kab',
      'paisa wapas',
      'safe hai',
      'trusted hai',
      'real hai',
      'fake hai',
      'scam hai',
      'wapas milega',
    ],
    keywords: ['refund', 'wapas', 'safe', 'trusted', 'scam', 'fraud', 'fair', 'real', 'fake', 'policy', 'terms'],
    weight: 2,
  },
  {
    id: 'contact_support',
    phrases: [
      'baat karni',
      'baat karna',
      'talk to support',
      'contact support',
      'customer support',
      'support team',
      'human support',
      'live agent',
      'support number',
      'telegram link',
      'whatsapp link',
      'support email',
      'se baat',
      'complaint karna',
      'report karna',
    ],
    keywords: [
      'support',
      'customer',
      'telegram',
      'whatsapp',
      'email',
      'agent',
      'human',
      'contact',
      'call',
      'complaint',
      'report',
      'admin',
      'owner',
      'manager',
      'helpdesk',
      'सपोर्ट',
      'मदद',
    ],
    weight: 3,
  },
  {
    id: 'confused_followup',
    phrases: [
      'samajh nahi',
      'smjh nahi',
      'dobara batao',
      'phir se',
      'ab kya karo',
      'kya karu',
      'aur batao',
      'clear nahi',
    ],
    keywords: ['dobara', 'repeat', 'confused', 'again'],
    weight: 2,
  },
  {
    id: 'greeting',
    phrases: [
      'good morning',
      'good evening',
      'good afternoon',
      'kya haal',
      'kaise ho',
      'hello friend',
    ],
    keywords: ['hi', 'hello', 'hey', 'hii', 'hlo', 'namaste', 'salam', 'help', 'start', 'नमस्ते', 'हेलो'],
    weight: 1,
  },
  {
    id: 'thanks',
    phrases: [
      'thank you',
      'got it',
      'samajh gaya',
      'theek hai',
      'thik hai',
      'bahut accha',
      'very good',
      'acha laga',
    ],
    keywords: ['thanks', 'thank', 'shukriya', 'dhanyawad', 'ok', 'okay', 'bye', 'nice', 'great', 'super', 'good', 'done', 'acha', 'theek', 'mast'],
    weight: 1,
  },
];

function scoreIntent(input: string, rule: IntentRule): number {
  let score = 0;
  const w = rule.weight ?? 1;
  for (const phrase of rule.phrases) {
    if (input.includes(phrase)) {
      score += 4 * w;
    }
  }
  for (const kw of rule.keywords) {
    if (/[^\x00-\x7F]/.test(kw)) {
      if (input.includes(kw)) score += 2 * w;
    } else if (new RegExp(`\\b${kw}\\b`).test(input)) {
      score += 2 * w;
    }
  }
  return score;
}

export function createInitialGreeting(ctx: SupportAiContext): SupportChatMessage {
  const name = (ctx.wallet.displayName || 'Player').split(' ')[0];
  return {
    id: 'welcome_bot',
    sender: 'bot',
    timestamp: Date.now(),
    text: `Namaste **${name}**! Main **ArkingWin AI Support Assistant** hoon.\n\nAap apna sawal **type karke** ya niche quick buttons se pooch sakte hain:\n• Withdrawal kab tak aayega & live status\n• Deposit / Recharge time & **12-digit UTR** check\n• Payment cut gaya ya pending hai to instant help\n• Game rules, multipliers & service fee (**${ctx.gameSettings.serviceFeePercent}%**)\n\nApna sawal likhein — main turant sahi jawab doonga!`,
  };
}

export function generateSupportAiReply(
  rawQuery: string,
  ctx: SupportAiContext
): Omit<SupportChatMessage, 'id' | 'sender' | 'timestamp'> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return {
      text: 'Kripya apna sawal likhein — jaise **"withdrawal kab aayega?"**, **"deposit time"**, ya **"game rules"**.',
    };
  }

  const normalized = normalizeQuery(trimmed);
  const lang = detectLanguage(trimmed);
  const fee = ctx.gameSettings.serviceFeePercent;

  // 1) Smart exact 12-digit UTR lookup inside user's typed message
  const utrMatch = trimmed.replace(/[\s-]/g, '').match(/\b\d{12}\b/);
  if (utrMatch) {
    return buildUtrLookupReply(utrMatch[0], ctx, lang);
  }

  // 2) Smart ₹ amount lookup for deposit/withdrawal status queries
  const amountMatch = trimmed.replace(/,/g, '').match(/(?:₹|rs\.?\s*)?(\d{2,6})(?:\s*(?:rupay|rupye|rupees|rs|inr))?/i);
  if (amountMatch && !/\b(12|10|24|30|60|15)\b/.test(amountMatch[1])) {
    const amt = Number(amountMatch[1]);
    if (amt >= 1 && amt <= 100000) {
      const amountReply = buildAmountLookupReply(amt, normalized, ctx, lang);
      if (amountReply) return amountReply;
    }
  }

  // 3) Weighted intent scoring
  let bestIntent = 'fallback';
  let bestScore = 0;
  for (const rule of INTENT_RULES) {
    const score = scoreIntent(normalized, rule);
    if (score > bestScore) {
      bestScore = score;
      bestIntent = rule.id;
    }
  }

  // Check special combo: payment app + "utr" or "nahi aaya"
  if (
    bestIntent.startsWith('app_specific_') &&
    /\b(cut|failed|pending|nahi|stuck|wrong|galat)\b/.test(normalized)
  ) {
    bestIntent = 'payment_issue';
  }

  switch (bestIntent) {
    case 'greeting':
      return {
        text:
          lang === 'english'
            ? `Hello! Welcome to **ArkingWin Customer Support**.\nI can instantly check your **balance, deposit/UTR status, withdrawal updates, game rules, and payment timings**. What would you like help with?`
            : lang === 'hindi'
              ? `नमस्ते! **ArkingWin Customer Support** में आपका स्वागत है।\nआप **balance, deposit/UTR status, withdrawal time, game rules** या किसी भी payment समस्या के बारे में पूछ सकते हैं। बताइए, क्या मदद करूँ?`
              : `Hello! **ArkingWin Customer Support** me aapka swagat hai.\nAap **balance, deposit/UTR status, withdrawal timing, game rules** ya kisi bhi payment problem ke baare me type karke pooch sakte hain. Bataiye kaise madad karoon?`,
      };

    case 'thanks':
      return {
        text:
          lang === 'english'
            ? `You're most welcome! If you ever need help with deposits, withdrawals, or game rules, just message me anytime.`
            : `Bahut shukriya! Koi aur sawal ho to kabhi bhi type karke pooch sakte hain. Good luck & responsible play!`,
      };

    case 'confused_followup':
      return {
        text:
          lang === 'english'
            ? `No problem — let me make it simple! Tell me which topic you need help with:\n1. **Deposit / Recharge** (time, QR or 12-digit UTR)\n2. **Withdrawal** (time, fee or pending status)\n3. **Game Rules** (payouts & ${fee}% fee)\n4. **Customer Support** (Telegram / WhatsApp / Email)`
            : `Koi baat nahi, main bilkul simple me samjhata hoon! Bas inme se kisi ka naam likh dein:\n1. **Deposit / Recharge** (time, QR ya 12-digit UTR)\n2. **Withdrawal** (kab tak aayega ya status)\n3. **Game Rules** (payout & ${fee}% fee)\n4. **Customer Support** (Telegram / WhatsApp / Email)`,
        action: { label: 'Contact Support', kind: 'contact' },
      };

    case 'balance': {
      const pendingDep = ctx.deposits.filter((d) => d.status === 'pending').length;
      const pendingWd = ctx.withdrawals.filter((w) => w.status === 'pending').length;
      return {
        text:
          lang === 'english'
            ? `Your current wallet balance is **${formatInr(ctx.wallet.balance)}**.\n• Pending Deposits: **${pendingDep}**\n• Pending Withdrawals: **${pendingWd}**\n\nTip: Type **"status"** anytime for your full summary.`
            : `Aapka current wallet balance **${formatInr(ctx.wallet.balance)}** hai.\n• Pending Deposits: **${pendingDep}**\n• Pending Withdrawals: **${pendingWd}**\n\nTip: Full report ke liye **"mera status"** likh kar send karein.`,
        action: { label: 'Open Recharge', kind: 'recharge' },
      };
    }

    case 'live_status':
      return buildFullStatusReply(ctx, lang);

    case 'deposit_status':
      return buildDepositStatusReply(ctx.deposits, lang);

    case 'withdrawal_status':
      return buildWithdrawalStatusReply(ctx.withdrawals, lang);

    case 'app_specific_gpay':
      return {
        text:
          lang === 'english'
            ? `**Google Pay (GPay) Deposit & UTR Help:**\n1. Open **Recharge**, enter amount & tap **Google Pay** to reveal QR & UPI ID.\n2. Complete payment inside GPay.\n3. Open your GPay receipt → copy the 12-digit **UPI transaction ID**.\n4. Paste those 12 digits in Recharge & tap **Submit**.\n\nCredited within **5–30 minutes** after verification.`
            : `**Google Pay (GPay) Deposit & UTR Guide:**\n1. **Recharge** kholein, amount daalein aur **Google Pay** tap karein — QR aur UPI ID dikh jayegi.\n2. GPay se payment complete karein.\n3. Receipt kholein aur 12-digit **UPI transaction ID** copy karein.\n4. Recharge me paste karke **Submit** kar dein.\n\nVerify hone ke **5–30 minutes** me paisa wallet me jud jata hai.`,
        action: { label: 'Open Recharge', kind: 'recharge' },
      };

    case 'app_specific_phonepe':
      return {
        text:
          lang === 'english'
            ? `**PhonePe Deposit & UTR Help:**\n1. Open **Recharge**, enter amount & tap **PhonePe** to view QR & UPI ID.\n2. Pay using PhonePe.\n3. Go to **History** → tap the payment → copy the 12-digit **UTR**.\n4. Paste it in Recharge & tap **Submit**.\n\nCredited within **5–30 minutes** after verification.`
            : `**PhonePe Deposit & UTR Guide:**\n1. **Recharge** kholein, amount daalein aur **PhonePe** tap karein — QR aur UPI ID dikh jayegi.\n2. PhonePe se payment karein.\n3. **History** → payment kholein → 12-digit **UTR** copy karein.\n4. Recharge me paste karke **Submit** karein.\n\nVerify hone ke **5–30 minutes** me amount add ho jata hai.`,
        action: { label: 'Open Recharge', kind: 'recharge' },
      };

    case 'app_specific_paytm':
      return {
        text:
          lang === 'english'
            ? `**Paytm Deposit & UTR Help:**\n1. Open **Recharge**, enter amount & tap **Paytm** to view QR & UPI ID.\n2. Complete payment via Paytm.\n3. Go to **Balance & History** → open payment → copy 12-digit **UPI Ref. No.**\n4. Paste it in Recharge & tap **Submit**.\n\nCredited within **5–30 minutes** after verification.`
            : `**Paytm Deposit & UTR Guide:**\n1. **Recharge** kholein, amount daalein aur **Paytm** tap karein — QR aur UPI ID dikh jayegi.\n2. Paytm se payment complete karein.\n3. **Balance & History** → transaction kholein → 12-digit **UPI Ref. No.** copy karein.\n4. Recharge me paste karke **Submit** karein.\n\nVerify hone ke **5–30 minutes** me amount wallet me add ho jata hai.`,
        action: { label: 'Open Recharge', kind: 'recharge' },
      };

    case 'app_specific_fampay':
      return {
        text:
          lang === 'english'
            ? `**FamApp / FamPay Deposit & UTR Help:**\n1. Open **Recharge**, enter amount & tap **FamApp** to view QR & UPI ID.\n2. Pay using FamApp.\n3. Go to **Activity** → tap the payment receipt → copy the 12-digit **UTR / Ref ID**.\n4. Paste it in Recharge & tap **Submit**.\n\nCredited within **5–30 minutes** after verification.`
            : `**FamApp / FamPay Deposit & UTR Guide:**\n1. **Recharge** kholein, amount daalein aur **FamApp** tap karein — QR aur UPI ID dikh jayegi.\n2. FamApp se payment karein.\n3. **Activity** → receipt kholein → 12-digit **UTR / Ref ID** copy karein.\n4. Recharge me paste karke **Submit** karein.\n\nVerify hone ke **5–30 minutes** me balance add ho jata hai.`,
        action: { label: 'Open Recharge', kind: 'recharge' },
      };

    case 'withdrawal_time': {
      const hasPendingWd = ctx.withdrawals.some((w) => w.status === 'pending');
      return {
        text:
          lang === 'english'
            ? `**Withdrawal Timing & Process:**\n• Processing Time: **15 minutes to 24 hours** after Customer Support verification.\n• Limits: Min **₹${MIN_WITHDRAWAL}** · Max **₹${MAX_WITHDRAWAL.toLocaleString('en-IN')}**\n• Transfer Fee: **₹0 (100% Free)**\n• How to withdraw: Go to **My Tab → UPI Withdrawal**, enter amount & exact UPI ID (e.g. name@okaxis / @ybl / @paytm).\n• If rejected, 100% of the amount is refunded back to your wallet automatically.${hasPendingWd ? '\n\nNote: You currently have a pending withdrawal request.' : ''}`
            : `**Withdrawal Timing & Process:**\n• Samay: Customer Support verification ke baad aam taur par **15 minutes se 24 hours** me UPI me transfer hota hai.\n• Limit: Min **₹${MIN_WITHDRAWAL}** · Max **₹${MAX_WITHDRAWAL.toLocaleString('en-IN')}**\n• Fee: **₹0 (Bilkul Free)**\n• Tarika: **My Tab → UPI Withdrawal** me amount aur sahi UPI ID (jaise name@okaxis / @ybl / @paytm) daal kar submit karein.\n• Agar request kisi reason se reject hoti hai to **100% paisa wapas wallet me refund** ho jata hai.${hasPendingWd ? '\n\nNote: Aapki ek withdrawal request abhi pending hai.' : ''}`,
        action: hasPendingWd
          ? { label: 'Contact Support', kind: 'contact' }
          : undefined,
      };
    }

    case 'deposit_time':
      return {
        text:
          lang === 'english'
            ? `**Deposit / Recharge Timing & Steps:**\n• Processing Time: **5–30 minutes** after our Customer Support team verifies your 12-digit UTR.\n• Limits: Min **₹${MIN_DEPOSIT}** · Max **₹${MAX_DEPOSIT.toLocaleString('en-IN')}**\n• Steps:\n  1. Tap **Recharge** & choose amount.\n  2. Tap **Google Pay / PhonePe / Paytm / FamApp** to reveal QR & UPI ID.\n  3. Pay & copy the exact **12-digit UTR** from receipt.\n  4. Paste UTR & tap **Submit**.\n• Important: Never submit the same UTR twice.`
            : `**Deposit / Recharge Timing & Tarika:**\n• Samay: 12-digit UTR submit karne ke baad **5–30 minutes** me hamari Customer Support team verify karke wallet me add kar deti hai.\n• Limit: Min **₹${MIN_DEPOSIT}** · Max **₹${MAX_DEPOSIT.toLocaleString('en-IN')}**\n• Steps:\n  1. **Recharge** open karein aur amount choose karein.\n  2. **Google Pay / PhonePe / Paytm / FamApp** tap karein — QR aur UPI ID dikhega.\n  3. Payment karke receipt se **12-digit UTR** copy karein.\n  4. UTR paste karke **Submit** karein.\n• Tip: Ek hi UTR dobara submit na karein.`,
        action: { label: 'Open Recharge', kind: 'recharge' },
      };

    case 'utr_help':
      return {
        text:
          lang === 'english'
            ? `**Where to find your 12-digit UTR / Ref Number:**\n• **Google Pay:** Receipt → "UPI transaction ID" (12 digits)\n• **PhonePe:** History → Payment → "UTR" (12 digits)\n• **Paytm:** Balance & History → "UPI Ref. No." (12 digits)\n• **FamApp:** Activity → Receipt → 12-digit Reference ID\n\nCopy only the 12 digits (no spaces). You can also **paste your 12-digit UTR right here** to check its status!`
            : `**12-digit UTR / Reference Number kahan milega?**\n• **Google Pay:** Payment receipt → "UPI transaction ID"\n• **PhonePe:** History → Payment → "UTR"\n• **Paytm:** Balance & History → "UPI Ref. No."\n• **FamApp:** Activity → Receipt → 12-digit Reference ID\n\nSirf 12 digits bina space ke paste karein. Chahein to apna **12-digit UTR yahi chat me bhej kar status check** kar sakte hain!`,
        action: { label: 'Open Recharge', kind: 'recharge' },
      };

    case 'payment_issue':
      return {
        text:
          lang === 'english'
            ? `**Don't worry if your payment was deducted:**\n1. Wait **10–15 minutes** — our Customer Support team verifies UTRs in order.\n2. Check **Deposit History** to confirm the 12-digit UTR matches your receipt.\n3. If you typed a wrong UTR, or it's still pending after 30 minutes, send your **Payment Screenshot + 12-digit UTR + User ID** to Customer Support.\n\nYour money is safe and will be verified properly.`
            : `**Payment cut gaya aur add nahi hua? Bilkul tension na lein:**\n1. **10–15 minutes** wait karein — Customer Support team queue me UTR verify karti hai.\n2. **Deposit History** me check karein ki 12-digit UTR receipt se match kar raha hai ya nahi.\n3. Agar galat UTR daal diya ho ya **30 minutes** se zyada pending ho, to **Payment Screenshot + 12-digit UTR + User ID** hamari Customer Support team ko bhej dein.\n\nAapka paisa safe hai, verification ke baad turant update ho jayega.`,
        action: { label: 'Contact Support', kind: 'contact' },
      };

    case 'game_win_loss':
      return {
        text:
          lang === 'english'
            ? `**How Winning & Payout Works:**\n• Each round takes **60 seconds** (bets lock in the last **10 seconds**).\n• Results are shown right after the timer hits 00.\n• **Green (1, 3, 7, 9):** 2× (on 5: 1.5×) | **Red (2, 4, 6, 8):** 2× (on 0: 1.5×)\n• **Violet (0 or 5):** 4.5× | **Exact Number (0–9):** 9×\n• Note: **${fee}% service fee** is deducted when placing a bet, and winnings credit automatically.\n• Tip: Check your complete order results under **Win Tab → My Orders**.`
            : `**Winning & Payout kaise kaam karta hai:**\n• Har round **60 seconds** ka hota hai (aakhiri **10 seconds** me betting lock ho jati hai).\n• Timer 00 hote hi result aa jata hai aur jeetne par balance **automatic wallet me jud jata hai**.\n• **Green (1, 3, 7, 9):** 2× (5 par 1.5×) | **Red (2, 4, 6, 8):** 2× (0 par 1.5×)\n• **Violet (0 ya 5):** 4.5× | **Exact Number (0–9):** 9×\n• Har bet par **${fee}% service fee** lagti hai.\n• Hamesha chhote amount aur budget ke saath khelein!`,
        action: { label: 'View Game Rules', kind: 'rules' },
      };

    case 'game_rules':
      return {
        text:
          lang === 'english'
            ? `**Parity Game Rules & Multipliers:**\n• Round Duration: **60 seconds** (locks at **10s** left)\n• Service Fee: **${fee}%** per bet\n• **Green (1, 3, 7, 9):** **2×** (if 5 lands: **1.5×**)\n• **Red (2, 4, 6, 8):** **2×** (if 0 lands: **1.5×**)\n• **Violet (0 or 5):** **4.5×**\n• **Exact Number (0–9):** **9×**\n\nTap **View Game Rules** below for the complete payout chart.`
            : `**Parity Game Rules & Multipliers:**\n• Round Time: **60 seconds** (aakhiri **10 second** lock)\n• Service Fee: **${fee}%** har bet par\n• **Green (1, 3, 7, 9):** **2×** (5 aane par **1.5×**)\n• **Red (2, 4, 6, 8):** **2×** (0 aane par **1.5×**)\n• **Violet (0 ya 5):** **4.5×**\n• **Exact Number (0–9):** **9×**\n\nFull payout chart ke liye niche **View Game Rules** tap karein.`,
        action: { label: 'View Game Rules', kind: 'rules' },
      };

    case 'limits':
      return {
        text:
          lang === 'english'
            ? `**Wallet Limits & Fees:**\n• Deposit: Min **₹${MIN_DEPOSIT}** · Max **₹${MAX_DEPOSIT.toLocaleString('en-IN')}**\n• Withdrawal: Min **₹${MIN_WITHDRAWAL}** · Max **₹${MAX_WITHDRAWAL.toLocaleString('en-IN')}**\n• Deposit / Withdrawal Fee: **₹0 (Free)**\n• Game Service Fee: **${fee}%** per bet`
            : `**Wallet Limits & Charges:**\n• Deposit: Min **₹${MIN_DEPOSIT}** · Max **₹${MAX_DEPOSIT.toLocaleString('en-IN')}**\n• Withdrawal: Min **₹${MIN_WITHDRAWAL}** · Max **₹${MAX_WITHDRAWAL.toLocaleString('en-IN')}**\n• Deposit / Withdrawal Fee: **₹0 (Bilkul Free)**\n• Game Service Fee: **${fee}%** har bet par`,
      };

    case 'orders_history':
      return {
        text:
          lang === 'english'
            ? `**Where to check all your Orders & History:**\n• **Win Tab → My Orders:** Shows your complete **UNLIMITED** order history (no 50-order limit).\n• **My Tab → Ledger / Deposits / Withdrawals:** Shows every wallet credit, debit, deposit UTR & payout request.`
            : `**Apne saare orders & history kahan dekhein:**\n• **Win Tab → My Orders:** Isme aapke saare **UNLIMITED** orders dikhte hain (koi 50 ki limit nahi).\n• **My Tab → Ledger / Deposits / Withdrawals:** Har credit, debit, UTR deposit aur withdrawal ka pura record milta hai.`,
      };

    case 'account_profile':
      return {
        text:
          lang === 'english'
            ? `**Account & Profile Help:**\n• Go to **My Tab → Profile Settings** to update your Name, Address, City, or Pincode.\n• Sign in with your **10-digit User ID & Password** or Google account.\n• If you forgot your password or face login issues, reach out to our **Customer Support** team with your registered ID/email.`
            : `**Account & Profile Help:**\n• **My Tab → Profile Settings** me apna Naam, Address, City aur Pincode update kar sakte hain.\n• Aap apni **10-digit User ID & Password** ya Google account se login kar sakte hain.\n• Password bhool gaye hon ya login problem ho, to apni ID/email ke saath **Customer Support** team se sampark karein.`,
        action: { label: 'Contact Support', kind: 'contact' },
      };

    case 'refund_safety':
      return {
        text:
          lang === 'english'
            ? `**Safety & Refund Policy:**\n• Every withdrawal request holds funds securely; if rejected, **100% of the amount is automatically refunded** to your wallet.\n• Always keep your payment screenshot & **12-digit UTR** safe until your deposit is approved.\n• Please play responsibly.`
            : `**Safety & Refund Policy:**\n• Withdrawal reject hone par **100% paisa turant wapas aapke wallet me refund** ho jata hai.\n• Deposit approve hone tak apna payment screenshot aur **12-digit UTR** sambhal kar rakhein.\n• Hamesha responsibility aur budget ke saath khelein.`,
      };

    case 'contact_support':
      return {
        text:
          lang === 'english'
            ? `Our **Customer Support** team is here to help!\n${buildContactHint(ctx.supportConfig, lang)}\n\nFor fastest help, please share your **User ID**, **12-digit UTR** (for deposits), or **UPI ID** (for withdrawals).`
            : `Hamari **Customer Support** team aapki madad ke liye ready hai!\n${buildContactHint(ctx.supportConfig, lang)}\n\nJaldi solution ke liye apni **User ID**, **12-digit UTR** (deposit ke liye), ya **UPI ID** (withdrawal ke liye) zaroor bhejein.`,
        action: { label: 'Contact Support', kind: 'contact' },
      };

    default: {
      // Helpful smart reply even when query is open-ended or unexpected
      return {
        text:
          lang === 'english'
            ? `I want to give you the exact answer for **"${trimmed.slice(0, 60)}"**! Please choose or type what it's about:\n• **Deposit / UTR** — timing, QR or paste your **12-digit UTR** to check status\n• **Withdrawal** — timing, ₹0 fee or pending payout update\n• **Game Rules** — payouts & **${fee}%** service fee\n• **Payment Issue** — money deducted or stuck\n\nOr tap **Contact Support** below to message our Customer Support team directly.`
            : `Aapke sawal **"${trimmed.slice(0, 60)}"** par main sahi help karna chahta hoon! Bas thoda clear likhein kis baare me madad chahiye:\n• **Deposit / UTR** — time, QR ya apna **12-digit UTR** yahi paste karein\n• **Withdrawal** — kab tak aayega, limit ya status check\n• **Game Rules** — payouts & **${fee}%** service fee\n• **Payment Problem** — paisa cut gaya ya pending hai\n\nYa seedha niche **Contact Support** tap karke hamari team se baat karein.`,
        action: { label: 'Contact Support', kind: 'contact' },
      };
    }
  }
}
