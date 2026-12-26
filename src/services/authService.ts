import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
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
const pendingWalletInit = new Map<string, Promise<void>>();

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
  displayName: string;
  address: string;
  city: string;
  pincode: string;
}): Promise<MemberSession> {
  const cleanName = params.displayName.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('Name must be at least 2 characters.');
  }
  const cleanAddress = params.address.trim().slice(0, 240);
  const cleanCity = params.city.trim().slice(0, 80);
  const cleanPincode = params.pincode
    .replace(/[^a-zA-Z0-9 -]/g, '')
    .trim()
    .slice(0, 16);

  // Try Express server update if session uses a server-issued JWT-like token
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

  if (resolvedId) {
    const localAll = loadLocalMemberRecords();
    const existingLocal = localAll[resolvedId];
    if (existingLocal) {
      saveLocalMemberRecord({
        ...existingLocal,
        displayName: cleanName,
        address: cleanAddress,
        city: cleanCity,
        pincode: cleanPincode,
        updatedAt: nowIso,
      });
    }

    if (isFirebaseConfigured && db) {
      try {
        await updateDoc(doc(db, 'memberAccounts', resolvedId), {
          displayName: cleanName,
          address: cleanAddress,
          city: cleanCity,
          pincode: cleanPincode,
          updatedAt: nowIso,
        });
      } catch (err) {
        console.warn('Firestore memberAccount profile update skipped:', err);
      }
    }
  }

  if (apiRes?.ok) {
    return {
      userId10: String(apiRes.data.userId10 || resolvedId),
      email: String(apiRes.data.email || params.email || ''),
      displayName: String(apiRes.data.displayName || cleanName),
      address: cleanAddress,
      city: cleanCity,
      pincode: cleanPincode,
      token: String(apiRes.data.token || params.token),
    };
  }

  return {
    userId10: resolvedId,
    email: params.email || '',
    displayName: cleanName,
    address: cleanAddress,
    city: cleanCity,
    pincode: cleanPincode,
    token: params.token,
  };
}

export async function updateFirebaseUserProfile(
  uid: string,
  params: {
    displayName: string;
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
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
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
