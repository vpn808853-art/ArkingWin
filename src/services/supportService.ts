import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, isFirebaseConfigured } from '../config/firebase';
import { CustomerSupportConfig, OperationType } from '../types/game';

const SUPPORT_STORAGE_KEY = 'arkingwin_customer_support_v1';

export const DEFAULT_SUPPORT_CONFIG: CustomerSupportConfig = {
  telegramLink: '',
  whatsappLink: '',
  supportEmail: '',
  supportNote: 'If you face any deposit, withdrawal, or account issue, contact us.',
};

type SupportListener = (cfg: CustomerSupportConfig) => void;
const supportListeners = new Set<SupportListener>();

function isSafeHttpsUrl(value: string): boolean {
  if (!value) return true;
  if (value.length > 240) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeTelegramUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }
  const handle = trimmed.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '');
  if (!handle) return '';
  return `https://t.me/${handle}`;
}

export function normalizeWhatsappUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountry}`;
}

export function isValidSupportEmail(email: string): boolean {
  if (!email) return true;
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getLocalSupportConfig(): CustomerSupportConfig {
  try {
    const raw = localStorage.getItem(SUPPORT_STORAGE_KEY);
    if (!raw) return DEFAULT_SUPPORT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<CustomerSupportConfig>;
    const telegramLink =
      typeof parsed.telegramLink === 'string' && isSafeHttpsUrl(parsed.telegramLink)
        ? parsed.telegramLink
        : '';
    const whatsappLink =
      typeof parsed.whatsappLink === 'string' && isSafeHttpsUrl(parsed.whatsappLink)
        ? parsed.whatsappLink
        : '';
    const supportEmail =
      typeof parsed.supportEmail === 'string' && isValidSupportEmail(parsed.supportEmail)
        ? parsed.supportEmail
        : '';
    const supportNote =
      typeof parsed.supportNote === 'string' && parsed.supportNote.trim().length > 0
        ? parsed.supportNote.trim().slice(0, 200)
        : DEFAULT_SUPPORT_CONFIG.supportNote;
    return { telegramLink, whatsappLink, supportEmail, supportNote };
  } catch {
    return DEFAULT_SUPPORT_CONFIG;
  }
}

function saveLocalSupportConfig(cfg: CustomerSupportConfig): void {
  try {
    localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
  supportListeners.forEach((fn) => fn(cfg));
}

export function subscribeCustomerSupportConfig(
  onData: (cfg: CustomerSupportConfig) => void
): () => void {
  supportListeners.add(onData);
  onData(getLocalSupportConfig());

  if (!isFirebaseConfigured || !db) {
    return () => {
      supportListeners.delete(onData);
    };
  }

  const path = 'appConfig/customer_support';
  const ref = doc(db, 'appConfig', 'customer_support');
  const unsub = onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(getLocalSupportConfig());
        return;
      }
      const data = snap.data() as Partial<CustomerSupportConfig>;
      const normalized: CustomerSupportConfig = {
        telegramLink:
          typeof data.telegramLink === 'string' && isSafeHttpsUrl(data.telegramLink)
            ? data.telegramLink
            : '',
        whatsappLink:
          typeof data.whatsappLink === 'string' && isSafeHttpsUrl(data.whatsappLink)
            ? data.whatsappLink
            : '',
        supportEmail:
          typeof data.supportEmail === 'string' && isValidSupportEmail(data.supportEmail)
            ? data.supportEmail
            : '',
        supportNote:
          typeof data.supportNote === 'string' && data.supportNote.trim()
            ? data.supportNote.trim().slice(0, 200)
            : DEFAULT_SUPPORT_CONFIG.supportNote,
      };
      saveLocalSupportConfig(normalized);
      onData(normalized);
    },
    () => {
      // Fall back gracefully to cached local support config if rules aren't deployed yet
      onData(getLocalSupportConfig());
    }
  );

  return () => {
    supportListeners.delete(onData);
    unsub();
  };
}

export async function saveCustomerSupportConfig(
  input: Omit<CustomerSupportConfig, 'updatedBy' | 'updatedAt'>,
  uid: string | null,
  isFirebaseAdmin: boolean
): Promise<CustomerSupportConfig> {
  const telegramLink = normalizeTelegramUrl(input.telegramLink);
  const whatsappLink = normalizeWhatsappUrl(input.whatsappLink);
  const supportEmail = input.supportEmail.trim();
  const supportNote = (input.supportNote.trim() || DEFAULT_SUPPORT_CONFIG.supportNote).slice(
    0,
    200
  );

  if (telegramLink && !isSafeHttpsUrl(telegramLink)) {
    throw new Error('Enter a valid Telegram link (https://t.me/...) or @username.');
  }
  if (whatsappLink && !isSafeHttpsUrl(whatsappLink)) {
    throw new Error('Enter a valid WhatsApp link (https://wa.me/...) or 10-digit number.');
  }
  if (supportEmail && !isValidSupportEmail(supportEmail)) {
    throw new Error('Enter a valid support email address.');
  }

  const sanitized: CustomerSupportConfig = {
    telegramLink,
    whatsappLink,
    supportEmail,
    supportNote,
  };

  saveLocalSupportConfig(sanitized);

  if (isFirebaseConfigured && isFirebaseAdmin && uid && db) {
    const path = 'appConfig/customer_support';
    try {
      await setDoc(doc(db, 'appConfig', 'customer_support'), {
        ...sanitized,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return sanitized;
}
