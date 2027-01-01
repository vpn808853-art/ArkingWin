import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../config/firebase';
import { OperationType } from '../types/game';

export interface MemberSession {
  userId10: string;
  email: string;
  mobile?: string;
  displayName: string;
  address?: string;
  city?: string;
  pincode?: string;
  token: string;
}

export interface AuthSessionState {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
}

interface MemberAccountRecord {
  userId10: string;
  email: string;
  mobile?: string;
  displayName: string;
  address: string;
  city: string;
  pincode: string;
  salt: string;
  passHash: string;
  balance?: number;
  totalDeposited?: number;
  totalWithdrawn?: number;
  signupMethod?: 'one_click' | 'email';
  lastActiveAt?: string;
  createdAt: string;
  updatedAt: string;
}

const LOCAL_MEMBERS_KEY = 'ark_local_members_v1';
const MEMBER_SESSION_KEY = 'ark_member_session_v1';
const pendingWalletInit = new Map<string, Promise<void>>();

export function saveMemberSession(session: MemberSession | null): void {
  try {
    if (!session || !/^[0-9]{10}$/.test(session.userId10)) {
      localStorage.removeItem(MEMBER_SESSION_KEY);
      return;
    }
    const clean: MemberSession = {
      userId10: session.userId10,
      email: (session.email || '').slice(0, 120),
      mobile: (session.mobile || '').slice(0, 16),
      displayName: (session.displayName || `Player ${session.userId10.slice(-4)}`).slice(0, 80),
      address: (session.address || '').slice(0, 240),
      city: (session.city || '').slice(0, 80),
      pincode: (session.pincode || '').slice(0, 16),
      token: session.token || `member_${session.userId10}`,
    };
    localStorage.setItem(MEMBER_SESSION_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedMemberSession(): MemberSession | null {
  try {
    const raw = localStorage.getItem(MEMBER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MemberSession>;
    if (!parsed || typeof parsed.userId10 !== 'string' || !/^[0-9]{10}$/.test(parsed.userId10)) {
      return null;
    }
    return {
      userId10: parsed.userId10,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      mobile: typeof parsed.mobile === 'string' ? parsed.mobile : '',
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName
          : `Player ${parsed.userId10.slice(-4)}`,
      address: typeof parsed.address === 'string' ? parsed.address : '',
      city: typeof parsed.city === 'string' ? parsed.city : '',
      pincode: typeof parsed.pincode === 'string' ? parsed.pincode : '',
      token: typeof parsed.token === 'string' ? parsed.token : `member_${parsed.userId10}`,
    };
  } catch {
    return null;
  }
}

export function clearMemberSession(): void {
  try {
    localStorage.removeItem(MEMBER_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function refreshMemberSessionFromRemote(
  session: MemberSession
): Promise<MemberSession | null> {
  if (!isFirebaseConfigured || !db || !/^[0-9]{10}$/.test(session.userId10)) {
    return session;
  }
  try {
    const snap = await getDoc(doc(db, 'memberAccounts', session.userId10));
    if (!snap.exists()) return session;
    const rec = snap.data() as MemberAccountRecord;
    const refreshed: MemberSession = {
      userId10: rec.userId10,
      email: rec.email || session.email || '',
      mobile: rec.mobile || session.mobile || '',
      displayName: rec.displayName || session.displayName,
      address: rec.address ?? session.address ?? '',
      city: rec.city ?? session.city ?? '',
      pincode: rec.pincode ?? session.pincode ?? '',
      token: session.token,
    };
    saveMemberSession(refreshed);
    saveLocalMemberRecord(rec);
    return refreshed;
  } catch {
    return session;
  }
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid Email ID.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function checkIsFirebaseAdmin(user: User | null): Promise<boolean> {
  if (!user || !isFirebaseConfigured) return false;
  return Boolean(
    user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified
  );
}

export async function ensureUserWalletDoc(user: User): Promise<void> {
  if (!isFirebaseConfigured || !db) return;

  const existingPromise = pendingWalletInit.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  const task = (async () => {
    try {
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(userRef);
        if (!snap.exists()) {
          const displayName =
            (user.displayName && user.displayName.trim().slice(0, 80)) ||
            (user.email ? user.email.split('@')[0].slice(0, 80) : 'Player');
          transaction.set(userRef, {
            uid: user.uid,
            displayName,
            email: (user.email || '').slice(0, 120),
            isAnonymous: user.isAnonymous,
            balance: 0,
            totalDeposited: 0,
            totalWithdrawn: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      pendingWalletInit.delete(user.uid);
    }
  })();

  pendingWalletInit.set(user.uid, task);
  return task;
}

export function subscribeAuthState(
  callback: (state: AuthSessionState) => void
): () => void {
  if (!isFirebaseConfigured || !auth) {
    callback({ authReady: true, user: null, isAdmin: false });
    return () => {};
  }

  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        await ensureUserWalletDoc(user);
      } catch (err) {
        console.error('Error initializing user wallet doc:', err);
      }
      const isAdmin = await checkIsFirebaseAdmin(user);
      callback({ authReady: true, user, isAdmin });
    } else {
      callback({ authReady: true, user: null, isAdmin: false });
    }
  });
}

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return 'Enable this sign-in method in Firebase Console → Authentication → Sign-in method.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing.';
  }
  return error instanceof Error ? error.message : 'Authentication failed.';
}

export async function signInWithGoogle(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = displayName.trim().slice(0, 80) || 'Player';
    await updateProfile(result.user, { displayName: cleanName });
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function signInGuest(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await signInAnonymously(auth);
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function signOutUser(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return;
  await signOut(auth);
}

// --- Safe API + Cross-Device Firestore + Local Crypto Helpers ---

function getRandomInt(maxExclusive: number): number {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      window.crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function generate10DigitNumericId(): string {
  let id = String(1 + getRandomInt(9));
  for (let i = 0; i < 9; i++) {
    id += String(getRandomInt(10));
  }
  return id;
}

function generate10CharCapitalPassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const chars: string[] = [];
  for (let i = 0; i < 6; i++) {
    chars.push(letters[getRandomInt(letters.length)]);
  }
  for (let i = 0; i < 4; i++) {
    chars.push(digits[getRandomInt(digits.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function generateHexSalt(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLen; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashMemberPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password.trim().toUpperCase()}:arkingwin_v1`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
  }
  // Pure JS fallback when running on non-HTTPS local IP
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}${(h1 ^ h2 >>> 0).toString(16).padStart(8, '0')}${(
    (h1 + h2) >>>
    0
  )
    .toString(16)
    .padStart(8, '0')}`;
}

function loadLocalMemberRecords(): Record<string, MemberAccountRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_MEMBERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, MemberAccountRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalMemberRecord(rec: MemberAccountRecord): void {
  try {
    const all = loadLocalMemberRecords();
    all[rec.userId10] = rec;
    localStorage.setItem(LOCAL_MEMBERS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

async function hashEmailForIndex(email: string): Promise<string | null> {
  const clean = email.trim().toLowerCase();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return null;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(`arkingwin_email_v1:${clean}`);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
  }
  return null;
}

async function saveMemberEmailIndex(email: string, userId10: string): Promise<void> {
  if (!isFirebaseConfigured || !db || !/^[0-9]{10}$/.test(userId10)) return;
  const emailHash = await hashEmailForIndex(email);
  if (!emailHash || !/^[a-f0-9]{64}$/.test(emailHash)) return;
  try {
    await setDoc(doc(db, 'memberEmailIndex', emailHash), {
      userId10,
      emailHash,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Skip if already claimed or offline
  }
}

async function saveMemberAccountEverywhere(
  rec: MemberAccountRecord
): Promise<void> {
  saveLocalMemberRecord(rec);
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'memberAccounts', rec.userId10), rec);
    } catch (err) {
      console.warn('Firestore memberAccount sync skipped:', err);
    }
    if (rec.email) {
      await saveMemberEmailIndex(rec.email, rec.userId10);
    }
  }
}

async function tryFetchJsonApi(
  url: string,
  options: RequestInit
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> } | null> {
  try {
    const res = await fetch(url, options);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return null;
    }
    const text = await res.text();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data: parsed };
  } catch {
    return null;
  }
}

export async function registerMemberByEmail(
  email: string,
  displayName: string
): Promise<{
  userId10: string;
  password: string;
  email: string;
  displayName: string;
  token: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 120) {
    throw new Error('Please enter a valid Email ID.');
  }
  const cleanName = (displayName.trim() || cleanEmail.split('@')[0] || 'Player').slice(0, 60);

  const apiRes = await tryFetchJsonApi('/api/auth/register-id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cleanEmail, displayName: cleanName }),
  });

  if (apiRes && !apiRes.ok && apiRes.status >= 400 && apiRes.status < 500) {
    throw new Error(
      typeof apiRes.data.error === 'string'
        ? apiRes.data.error
        : 'Please check your email and name.'
    );
  }

  const userId10 =
    apiRes?.ok && typeof apiRes.data.userId10 === 'string'
      ? apiRes.data.userId10
      : generate10DigitNumericId();
  const password =
    apiRes?.ok && typeof apiRes.data.password === 'string'
      ? apiRes.data.password
      : generate10CharCapitalPassword();
  const finalName =
    apiRes?.ok && typeof apiRes.data.displayName === 'string'
      ? apiRes.data.displayName
      : cleanName;
  const token =
    apiRes?.ok && typeof apiRes.data.token === 'string'
      ? apiRes.data.token
      : `local_${userId10}_${generateHexSalt(8)}`;

  const nowIso = new Date().toISOString();
  const salt = generateHexSalt(16);
  const passHash = await hashMemberPassword(password, salt);

  await saveMemberAccountEverywhere({
    userId10,
    email: cleanEmail,
    displayName: finalName,
    address: '',
    city: '',
    pincode: '',
    salt,
    passHash,
    balance: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    signupMethod: 'email',
    lastActiveAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return {
    userId10,
    password,
    email: cleanEmail,
    displayName: finalName,
    token,
  };
}

export async function oneClickSignupMember(): Promise<{
  userId10: string;
  password: string;
  displayName: string;
}> {
  const apiRes = await tryFetchJsonApi('/api/auth/one-click-signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  const userId10 =
    apiRes?.ok && typeof apiRes.data.userId10 === 'string'
      ? apiRes.data.userId10
      : generate10DigitNumericId();
  const password =
    apiRes?.ok && typeof apiRes.data.password === 'string'
      ? apiRes.data.password
      : generate10CharCapitalPassword();
  const displayName =
    apiRes?.ok && typeof apiRes.data.displayName === 'string'
      ? apiRes.data.displayName
      : `Player ${userId10.slice(-4)}`;

  const nowIso = new Date().toISOString();
  const salt = generateHexSalt(16);
  const passHash = await hashMemberPassword(password, salt);

  await saveMemberAccountEverywhere({
    userId10,
    email: '',
    displayName,
    address: '',
    city: '',
    pincode: '',
    salt,
    passHash,
    balance: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    signupMethod: 'one_click',
    lastActiveAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return {
    userId10,
    password,
    displayName,
  };
}

export async function loginMemberWithId(
  userId: string,
  password: string
): Promise<MemberSession> {
  const cleanId = userId.replace(/\D/g, '');
  const cleanPass = password.trim().toUpperCase();

  if (!/^[0-9]{10}$/.test(cleanId)) {
    throw new Error('User ID must be exactly 10 digits.');
  }
  if (!/^[A-Z0-9]{10}$/.test(cleanPass)) {
    throw new Error('Password must be 10 capital letters/numbers.');
  }

  // 1. Try Express API when running with server.ts
  const apiRes = await tryFetchJsonApi('/api/auth/login-id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: cleanId, password: cleanPass }),
  });

  if (apiRes?.ok) {
    if (isFirebaseConfigured && db) {
      updateDoc(doc(db, 'memberAccounts', cleanId), {
        lastActiveAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    return {
      userId10: String(apiRes.data.userId10 || cleanId),
      email: String(apiRes.data.email || ''),
      displayName: String(apiRes.data.displayName || `Player ${cleanId.slice(-4)}`),
      address: typeof apiRes.data.address === 'string' ? apiRes.data.address : '',
      city: typeof apiRes.data.city === 'string' ? apiRes.data.city : '',
      pincode: typeof apiRes.data.pincode === 'string' ? apiRes.data.pincode : '',
      token: String(apiRes.data.token || ''),
    };
  }

  // 2. Check cross-device Firestore /memberAccounts/{userId10}
  let record: MemberAccountRecord | null = null;
  let foundInFirestore = false;
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'memberAccounts', cleanId));
      if (snap.exists()) {
        record = snap.data() as MemberAccountRecord;
        foundInFirestore = true;
      }
    } catch (err) {
      console.warn('Firestore memberAccount lookup error:', err);
    }
  }

  // 3. Fallback to local browser member store
  if (!record) {
    const localAll = loadLocalMemberRecords();
    record = localAll[cleanId] || null;
  }

  if (!record) {
    throw new Error('Invalid 10-digit User ID or Password.');
  }

  const computedHash = await hashMemberPassword(cleanPass, record.salt);
  if (computedHash !== record.passHash) {
    throw new Error('Invalid 10-digit User ID or Password.');
  }

  // Update lastActiveAt in Firestore (or create doc if it only existed locally)
  const nowIso = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    if (foundInFirestore) {
      updateDoc(doc(db, 'memberAccounts', cleanId), {
        lastActiveAt: nowIso,
        updatedAt: nowIso,
      }).catch(() => {});
    } else {
      setDoc(doc(db, 'memberAccounts', cleanId), {
        ...record,
        balance: record.balance ?? 0,
        totalDeposited: record.totalDeposited ?? 0,
        totalWithdrawn: record.totalWithdrawn ?? 0,
        lastActiveAt: nowIso,
        updatedAt: nowIso,
      }).catch(() => {});
    }
  }

  // Mirror verified record locally for fast offline access
  saveLocalMemberRecord({ ...record, lastActiveAt: nowIso });

  return {
    userId10: record.userId10,
    email: record.email || '',
    mobile: record.mobile || '',
    displayName: record.displayName || `Player ${cleanId.slice(-4)}`,
    address: record.address || '',
    city: record.city || '',
    pincode: record.pincode || '',
    token: `member_${record.userId10}_${generateHexSalt(8)}`,
  };
}

export async function updateMemberProfile(params: {
  token: string;
  userId10?: string;
  email?: string;
  mobile?: string;
  displayName: string;
  address: string;
  city: string;
  pincode: string;
}): Promise<MemberSession> {
  const cleanName = params.displayName.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('Name must be at least 2 characters.');
  }
  const cleanEmail = (params.email || '').trim().toLowerCase().slice(0, 120);
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid Email ID.');
  }
  const cleanMobile = (params.mobile || '').replace(/[^0-9+]/g, '').slice(0, 16);
  if (cleanMobile && cleanMobile.replace(/\D/g, '').length < 10) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }
  const cleanAddress = params.address.trim().slice(0, 240);
  const cleanCity = params.city.trim().slice(0, 80);
  const cleanPincode = params.pincode
    .replace(/[^a-zA-Z0-9 -]/g, '')
    .trim()
    .slice(0, 16);

  const apiRes = await tryFetchJsonApi('/api/member/profile', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      displayName: cleanName,
      address: cleanAddress,
      city: cleanCity,
      pincode: cleanPincode,
    }),
  });

  const resolvedId =
    apiRes?.ok && typeof apiRes.data.userId10 === 'string'
      ? apiRes.data.userId10
      : params.userId10 || '';

  const nowIso = new Date().toISOString();
  let finalEmail = cleanEmail;

  if (resolvedId) {
    const localAll = loadLocalMemberRecords();
    const existingLocal = localAll[resolvedId];
    let remoteExistingEmail = existingLocal?.email || '';

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDoc(doc(db, 'memberAccounts', resolvedId));
        if (snap.exists()) {
          const d = snap.data() as MemberAccountRecord;
          remoteExistingEmail = d.email || '';
        }
      } catch {
        // Ignore read error and proceed with local value
      }
    }

    // Once an email is linked, preserve it unless currently empty (prevents accidental overwrite)
    finalEmail = remoteExistingEmail ? remoteExistingEmail : cleanEmail;

    if (existingLocal) {
      saveLocalMemberRecord({
        ...existingLocal,
        displayName: cleanName,
        email: finalEmail,
        mobile: cleanMobile,
        address: cleanAddress,
        city: cleanCity,
        pincode: cleanPincode,
        updatedAt: nowIso,
      });
    }

    if (isFirebaseConfigured && db) {
      try {
        const patch: Record<string, unknown> = {
          displayName: cleanName,
          mobile: cleanMobile,
          address: cleanAddress,
          city: cleanCity,
          pincode: cleanPincode,
          updatedAt: nowIso,
        };
        if (!remoteExistingEmail && finalEmail) {
          patch.email = finalEmail;
        }
        await updateDoc(doc(db, 'memberAccounts', resolvedId), patch);
        if (!remoteExistingEmail && finalEmail) {
          await saveMemberEmailIndex(finalEmail, resolvedId);
        }
      } catch (err) {
        console.warn('Firestore memberAccount profile update skipped:', err);
      }
    }
  }

  const updatedSession: MemberSession = {
    userId10: resolvedId,
    email: finalEmail,
    mobile: cleanMobile,
    displayName: cleanName,
    address: cleanAddress,
    city: cleanCity,
    pincode: cleanPincode,
    token:
      apiRes?.ok && typeof apiRes.data.token === 'string'
        ? apiRes.data.token
        : params.token,
  };
  saveMemberSession(updatedSession);
  return updatedSession;
}

export async function changeMemberPassword(params: {
  userId10: string;
  oldPassword: string;
  newPassword: string;
}): Promise<void> {
  const cleanId = params.userId10.replace(/\D/g, '');
  const cleanOld = params.oldPassword.trim().toUpperCase();
  const cleanNew = params.newPassword.trim().toUpperCase();

  if (!/^[0-9]{10}$/.test(cleanId)) {
    throw new Error('Invalid 10-digit User ID.');
  }
  if (!/^[A-Z0-9]{10}$/.test(cleanNew)) {
    throw new Error('New password must be exactly 10 CAPITAL letters/numbers.');
  }

  let record: MemberAccountRecord | null = null;
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'memberAccounts', cleanId));
      if (snap.exists()) {
        record = snap.data() as MemberAccountRecord;
      }
    } catch {
      // Fallback to local
    }
  }
  if (!record) {
    record = loadLocalMemberRecords()[cleanId] || null;
  }
  if (!record) {
    throw new Error('Account not found.');
  }

  const oldHash = await hashMemberPassword(cleanOld, record.salt);
  if (oldHash !== record.passHash) {
    throw new Error('Current password galat hai.');
  }

  const newSalt = generateHexSalt(16);
  const newHash = await hashMemberPassword(cleanNew, newSalt);
  const nowIso = new Date().toISOString();

  saveLocalMemberRecord({
    ...record,
    salt: newSalt,
    passHash: newHash,
    updatedAt: nowIso,
  });

  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'memberAccounts', cleanId), {
      salt: newSalt,
      passHash: newHash,
      updatedAt: nowIso,
    });
  }
}

export async function verifyEmailForPasswordReset(
  email: string,
  optionalUserId = ''
): Promise<{ userId10: string; displayName: string; email: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid Email ID.');
  }
  let targetId = optionalUserId.replace(/\D/g, '').slice(0, 10);

  // If user didn't remember their 10-digit ID, resolve via local store or privacy-safe hashed email index
  if (!/^[0-9]{10}$/.test(targetId)) {
    const localAll = loadLocalMemberRecords();
    const match = Object.values(localAll).find(
      (r) => (r.email || '').trim().toLowerCase() === cleanEmail
    );
    if (match) {
      targetId = match.userId10;
    } else if (isFirebaseConfigured && db) {
      const emailHash = await hashEmailForIndex(cleanEmail);
      if (emailHash) {
        try {
          const idxSnap = await getDoc(doc(db, 'memberEmailIndex', emailHash));
          if (idxSnap.exists()) {
            const idxData = idxSnap.data() as { userId10?: string };
            if (idxData.userId10 && /^[0-9]{10}$/.test(idxData.userId10)) {
              targetId = idxData.userId10;
            }
          }
        } catch {
          // Ignore lookup error
        }
      }
    }
  }

  if (!/^[0-9]{10}$/.test(targetId)) {
    throw new Error(
      'Is Email ID se koi 10-digit account nahi mila. Kripya apna 10-digit User ID bhi dalein.'
    );
  }

  let record: MemberAccountRecord | null = null;
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'memberAccounts', targetId));
      if (snap.exists()) {
        record = snap.data() as MemberAccountRecord;
      }
    } catch {
      // Fallback to local
    }
  }
  if (!record) {
    record = loadLocalMemberRecords()[targetId] || null;
  }

  if (!record) {
    throw new Error('10-digit User ID nahi mila.');
  }
  if (!record.email || !record.email.trim()) {
    throw new Error(
      'Is One-Click account me abhi Email ID link nahi hai. Kripya Customer Support se sampark karein.'
    );
  }
  if (record.email.trim().toLowerCase() !== cleanEmail) {
    throw new Error('Email ID aur User ID match nahi ho rahe.');
  }

  return {
    userId10: record.userId10,
    displayName: record.displayName || `Player ${record.userId10.slice(-4)}`,
    email: record.email.trim().toLowerCase(),
  };
}

export async function resetMemberPasswordWithEmail(params: {
  userId10: string;
  email: string;
  customNewPassword?: string;
}): Promise<{ userId10: string; newPassword: string; displayName: string }> {
  const verified = await verifyEmailForPasswordReset(params.email, params.userId10);
  const newPassword =
    params.customNewPassword && params.customNewPassword.trim()
      ? params.customNewPassword.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
      : generate10CharCapitalPassword();

  if (!/^[A-Z0-9]{10}$/.test(newPassword)) {
    throw new Error('New password must be exactly 10 CAPITAL letters/numbers.');
  }

  let record: MemberAccountRecord | null = null;
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'memberAccounts', verified.userId10));
      if (snap.exists()) {
        record = snap.data() as MemberAccountRecord;
      }
    } catch {
      // Fallback to local
    }
  }
  if (!record) {
    record = loadLocalMemberRecords()[verified.userId10] || null;
  }
  if (!record) {
    throw new Error('Account not found.');
  }

  const newSalt = generateHexSalt(16);
  const newHash = await hashMemberPassword(newPassword, newSalt);
  const nowIso = new Date().toISOString();

  saveLocalMemberRecord({
    ...record,
    salt: newSalt,
    passHash: newHash,
    updatedAt: nowIso,
  });

  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'memberAccounts', verified.userId10), {
      salt: newSalt,
      passHash: newHash,
      updatedAt: nowIso,
    });
  }

  return {
    userId10: verified.userId10,
    newPassword,
    displayName: verified.displayName,
  };
}

export function generateStrongMemberPassword(): string {
  return generate10CharCapitalPassword();
}

export async function updateFirebaseUserProfile(
  uid: string,
  params: {
    displayName: string;
    mobile?: string;
    address: string;
    city: string;
    pincode: string;
  }
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
  const cleanName = params.displayName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Name must be at least 2 characters.');
  }
  const cleanMobile = (params.mobile || '').replace(/[^0-9+]/g, '').slice(0, 16);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      mobile: cleanMobile,
      address: params.address.trim().slice(0, 240),
      city: params.city.trim().slice(0, 80),
      pincode: params.pincode.trim().slice(0, 16),
      updatedAt: serverTimestamp(),
    });
    if (auth?.currentUser && auth.currentUser.uid === uid) {
      await updateProfile(auth.currentUser, { displayName: cleanName }).catch(
        () => {}
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
