import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(
  express.json({
    limit: '64kb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

// Ephemeral fallback signing key when SESSION_SECRET is unset
const SESSION_SIGNING_KEY =
  (process.env.SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(__dirname, '.data');
const MEMBERS_FILE = path.join(DATA_DIR, 'members.json');
const CASHFREE_ORDERS_FILE = path.join(DATA_DIR, 'cashfree_orders.json');

interface StoredMember {
  userId10: string;
  email: string;
  displayName: string;
  address?: string;
  city?: string;
  pincode?: string;
  salt: string;
  hash: string;
  createdAt: string;
}

interface TrackedCashfreeOrder {
  orderId: string;
  customerId: string;
  expectedAmount: number;
  env: 'sandbox' | 'production';
  cfOrderId?: string;
  orderStatus: string;
  credited: boolean;
  bankReference?: string;
  createdAt: string;
  updatedAt: string;
}

function loadMembers(): StoredMember[] {
  try {
    if (!fs.existsSync(MEMBERS_FILE)) return [];
    const raw = fs.readFileSync(MEMBERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredMember[]) : [];
  } catch {
    return [];
  }
}

function saveMembers(members: StoredMember[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempFile = `${MEMBERS_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(members, null, 2), 'utf8');
  fs.renameSync(tempFile, MEMBERS_FILE);
}

function loadCashfreeOrders(): Record<string, TrackedCashfreeOrder> {
  try {
    if (!fs.existsSync(CASHFREE_ORDERS_FILE)) return {};
    const raw = fs.readFileSync(CASHFREE_ORDERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, TrackedCashfreeOrder>)
      : {};
  } catch {
    return {};
  }
}

function saveCashfreeOrders(orders: Record<string, TrackedCashfreeOrder>): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const entries = Object.entries(orders).slice(-500);
  const pruned = Object.fromEntries(entries);
  const tempFile = `${CASHFREE_ORDERS_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(pruned, null, 2), 'utf8');
  fs.renameSync(tempFile, CASHFREE_ORDERS_FILE);
}

function generateUnique10DigitId(existingIds: Set<string>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const id = String(crypto.randomInt(1000000000, 10000000000));
    if (!existingIds.has(id)) return id;
  }
  return String(Date.now()).slice(-10).padStart(10, '9');
}

function generate10CharCapitalPassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const chars: string[] = [];
  for (let i = 0; i < 6; i++) {
    chars.push(letters[crypto.randomInt(0, letters.length)]);
  }
  for (let i = 0; i < 4; i++) {
    chars.push(digits[crypto.randomInt(0, digits.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function signMemberToken(payload: {
  userId10: string;
  email: string;
  displayName: string;
}): string {
  const data = {
    ...payload,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyMemberToken(token: string): {
  userId10: string;
  email: string;
  displayName: string;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as { userId10: string; email: string; displayName: string; exp: number };
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return {
      userId10: parsed.userId10,
      email: parsed.email,
      displayName: parsed.displayName,
    };
  } catch {
    return null;
  }
}

app.post('/api/auth/register-id', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 120) {
      res.status(400).json({ error: 'Please enter a valid Email ID.' });
      return;
    }

    const members = loadMembers();
    const existingIds = new Set(members.map((m) => m.userId10));
    const userId10 = generateUnique10DigitId(existingIds);
    const password = generate10CharCapitalPassword();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const displayName =
      (rawName || rawEmail.split('@')[0] || 'Player').slice(0, 60);

    const member: StoredMember = {
      userId10,
      email: rawEmail,
      displayName,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };

    members.push(member);
    saveMembers(members);

    const token = signMemberToken({ userId10, email: rawEmail, displayName });
    res.json({
      userId10,
      password,
      email: rawEmail,
      displayName,
      token,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create account.',
    });
  }
});

app.post('/api/auth/login-id', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const userId10 =
      typeof body?.userId === 'string' ? body.userId.replace(/\D/g, '') : '';
    const password =
      typeof body?.password === 'string' ? body.password.trim().toUpperCase() : '';

    if (!/^[0-9]{10}$/.test(userId10)) {
      res.status(400).json({ error: 'User ID must be exactly 10 digits.' });
      return;
    }
    if (!/^[A-Z0-9]{10}$/.test(password)) {
      res
        .status(400)
        .json({ error: 'Password must be 10 capital letters/numbers.' });
      return;
    }

    const members = loadMembers();
    const member = members.find((m) => m.userId10 === userId10);
    if (!member) {
      res.status(401).json({ error: 'Invalid 10-digit User ID or Password.' });
      return;
    }

    const computed = hashPassword(password, member.salt);
    const bufA = Buffer.from(computed, 'hex');
    const bufB = Buffer.from(member.hash, 'hex');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      res.status(401).json({ error: 'Invalid 10-digit User ID or Password.' });
      return;
    }

    const token = signMemberToken({
      userId10: member.userId10,
      email: member.email,
      displayName: member.displayName,
    });

    res.json({
      userId10: member.userId10,
      email: member.email,
      displayName: member.displayName,
      address: member.address || '',
      city: member.city || '',
      pincode: member.pincode || '',
      token,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Login failed.',
    });
  }
});

app.post('/api/auth/one-click-signup', (_req: Request, res: Response) => {
  try {
    const members = loadMembers();
    const existingIds = new Set(members.map((m) => m.userId10));
    const userId10 = generateUnique10DigitId(existingIds);
    const password = generate10CharCapitalPassword();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const displayName = `Player ${userId10.slice(-4)}`;

    const member: StoredMember = {
      userId10,
      email: '',
      displayName,
      address: '',
      city: '',
      pincode: '',
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };

    members.push(member);
    saveMembers(members);

    res.json({
      userId10,
      password,
      displayName,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'One-click signup failed.',
    });
  }
});

app.post('/api/member/profile', (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const verified = token ? verifyMemberToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Unauthorized session. Please login again.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const displayName =
      typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, 60) : '';
    const address =
      typeof body?.address === 'string' ? body.address.trim().slice(0, 240) : '';
    const city =
      typeof body?.city === 'string' ? body.city.trim().slice(0, 80) : '';
    const pincode =
      typeof body?.pincode === 'string'
        ? body.pincode.replace(/[^a-zA-Z0-9 -]/g, '').trim().slice(0, 16)
        : '';

    if (displayName.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }

    const members = loadMembers();
    const idx = members.findIndex((m) => m.userId10 === verified.userId10);
    if (idx === -1) {
      res.status(404).json({ error: 'Member account not found.' });
      return;
    }

    members[idx] = {
      ...members[idx],
      displayName,
      address,
      city,
      pincode,
    };
    saveMembers(members);

    const nextToken = signMemberToken({
      userId10: members[idx].userId10,
      email: members[idx].email,
      displayName: members[idx].displayName,
    });

    res.json({
      userId10: members[idx].userId10,
      email: members[idx].email,
      displayName: members[idx].displayName,
      address: members[idx].address || '',
      city: members[idx].city || '',
      pincode: members[idx].pincode || '',
      token: nextToken,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to update profile.',
    });
  }
});

app.get('/api/auth/session', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = token ? verifyMemberToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  res.json(verified);
});

function getCashfreeCredentials(): { appId: string; secretKey: string } {
  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  return { appId, secretKey };
}

function getCashfreeBaseUrl(env: unknown): string {
  return env === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
}

function resolveAppOrigin(req: Request): string | null {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/.*)?$/i.test(envUrl)) {
    try {
      return new URL(envUrl).origin;
    } catch {
      // fall through
    }
  }
  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const host = (forwardedHost || req.get('host') || '').trim();
  if (!/^[a-zA-Z0-9.-]+(:\d+)?$/.test(host)) {
    return null;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto =
    forwardedProto === 'https' || forwardedProto === 'http'
      ? forwardedProto
      : host.includes('localhost') || host.startsWith('127.0.0.1')
        ? 'http'
        : 'https';
  return `${proto}://${host}`;
}

function detectCashfreeKeyEnv(appId: string, secretKey: string): 'sandbox' | 'production' {
  if (appId.toUpperCase().startsWith('TEST') || secretKey.includes('_test_')) {
    return 'sandbox';
  }
  return 'production';
}

app.get('/api/cashfree/status', (_req: Request, res: Response) => {
  const { appId, secretKey } = getCashfreeCredentials();
  const configured = Boolean(appId && secretKey);
  const detectedEnv = configured ? detectCashfreeKeyEnv(appId, secretKey) : 'sandbox';
  res.json({
    configured,
    appIdPreview: appId ? `${appId.slice(0, 6)}••••` : null,
    detectedEnv,
    serverAvailable: true,
  });
});

app.post('/api/cashfree/test-connection', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const env = body?.env === 'production' ? 'production' : 'sandbox';
    const { appId, secretKey } = getCashfreeCredentials();
    if (!appId || !secretKey) {
      res.json({
        ok: false,
        configured: false,
        env,
        message:
          'CASHFREE_APP_ID and CASHFREE_SECRET_KEY are not set in AI Studio Secrets.',
      });
      return;
    }

    const probeOrderId = `probe_${Date.now()}`;
    const cfRes = await fetch(
      `${getCashfreeBaseUrl(env)}/orders/${probeOrderId}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-api-version': '2023-08-01',
          'x-client-id': appId,
          'x-client-secret': secretKey,
        },
      }
    );

    const cfData = (await cfRes.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    if (cfRes.status === 404 || cfRes.ok) {
      res.json({
        ok: true,
        configured: true,
        env,
        message: `Connected cleanly to Cashfree ${env.toUpperCase()} API.`,
      });
      return;
    }

    res.json({
      ok: false,
      configured: true,
      env,
      message:
        typeof cfData.message === 'string'
          ? `Cashfree rejected credentials (${cfRes.status}): ${cfData.message}`
          : `Cashfree returned status ${cfRes.status}. Verify Sandbox vs Production keys.`,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      configured: false,
      message:
        err instanceof Error ? err.message : 'Failed to reach Cashfree API.',
    });
  }
});

app.post('/api/cashfree/create-order', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawAmount = Number(body?.amount);
    const customerId =
      typeof body?.customerId === 'string' &&
      /^[a-zA-Z0-9_-]{1,50}$/.test(body.customerId)
        ? body.customerId
        : 'guest_player';
    const customerName =
      typeof body?.customerName === 'string' && body.customerName.trim()
        ? body.customerName
            .replace(/[^a-zA-Z0-9 ._-]/g, '')
            .trim()
            .slice(0, 60) || 'ArkingWin Player'
        : 'ArkingWin Player';
    const customerEmail =
      typeof body?.customerEmail === 'string' &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail.trim()) &&
      body.customerEmail.length <= 120
        ? body.customerEmail.trim()
        : `${customerId}@arkingwin.app`;
    const cleanPhone =
      typeof body?.customerPhone === 'string'
        ? body.customerPhone.replace(/\D/g, '')
        : '';
    const customerPhone = /^[6-9][0-9]{9}$/.test(cleanPhone)
      ? cleanPhone
      : '9876543210';
    const requestedEnv = body?.env === 'production' ? 'production' : 'sandbox';

    if (!Number.isFinite(rawAmount) || rawAmount < 100 || rawAmount > 50000) {
      res.status(400).json({
        error: 'Amount must be between ₹100 and ₹50,000.',
      });
      return;
    }

    const amount = Math.round(rawAmount * 100) / 100;
    const orderId = `cf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const { appId, secretKey } = getCashfreeCredentials();

    if (!appId || !secretKey) {
      res.json({
        configured: false,
        orderId,
        amount,
        env: requestedEnv,
        message:
          'Cashfree API keys (CASHFREE_APP_ID & CASHFREE_SECRET_KEY) are not set in server Secrets.',
      });
      return;
    }

    const env = detectCashfreeKeyEnv(appId, secretKey);

    const origin = resolveAppOrigin(req);
    const isHttpsOrigin = Boolean(origin && origin.startsWith('https://'));
    const returnUrl = origin
      ? `${isHttpsOrigin || env === 'sandbox' ? origin : origin.replace(/^http:\/\//i, 'https://')}/?cf_order_id={order_id}&cf_env=${env}`
      : undefined;
    const notifyUrl = isHttpsOrigin
      ? `${origin}/api/cashfree/webhook`
      : undefined;

    const payload: Record<string, unknown> = {
      order_id: orderId,
      order_amount: amount,
      order_currency: 'INR',
      customer_details: {
        customer_id: customerId,
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
      },
      order_note: `ArkingWin Wallet Recharge ${orderId}`,
    };

    if (returnUrl || notifyUrl) {
      payload.order_meta = {
        ...(returnUrl ? { return_url: returnUrl } : {}),
        ...(notifyUrl ? { notify_url: notifyUrl } : {}),
      };
    }

    const cfRes = await fetch(`${getCashfreeBaseUrl(env)}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-version': '2023-08-01',
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
      body: JSON.stringify(payload),
    });

    const cfData = (await cfRes.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!cfRes.ok) {
      res.status(cfRes.status).json({
        configured: true,
        error:
          typeof cfData.message === 'string'
            ? cfData.message
            : 'Cashfree order creation failed.',
      });
      return;
    }

    const createdOrderId = String(cfData.order_id || orderId);
    const nowIso = new Date().toISOString();
    const orders = loadCashfreeOrders();
    orders[createdOrderId] = {
      orderId: createdOrderId,
      customerId,
      expectedAmount: amount,
      env,
      cfOrderId: cfData.cf_order_id ? String(cfData.cf_order_id) : undefined,
      orderStatus: String(cfData.order_status || 'ACTIVE'),
      credited: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    saveCashfreeOrders(orders);

    res.json({
      configured: true,
      orderId: createdOrderId,
      cfOrderId: cfData.cf_order_id ? String(cfData.cf_order_id) : '',
      paymentSessionId: cfData.payment_session_id,
      orderStatus: cfData.order_status,
      amount,
      env,
    });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected error creating Cashfree order.',
    });
  }
});

app.post('/api/cashfree/verify-order', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const orderId =
      typeof body?.orderId === 'string' ? body.orderId.trim() : '';
    const env = body?.env === 'production' ? 'production' : 'sandbox';

    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(orderId)) {
      res.status(400).json({ error: 'Invalid Cashfree order ID.' });
      return;
    }

    const { appId, secretKey } = getCashfreeCredentials();
    if (!appId || !secretKey) {
      res.status(400).json({
        configured: false,
        verified: false,
        error: 'Cashfree credentials are not configured on the server.',
      });
      return;
    }

    const effectiveEnv = detectCashfreeKeyEnv(appId, secretKey);
    const baseUrl = getCashfreeBaseUrl(effectiveEnv);
    const headers = {
      Accept: 'application/json',
      'x-api-version': '2023-08-01',
      'x-client-id': appId,
      'x-client-secret': secretKey,
    };

    const cfRes = await fetch(
      `${baseUrl}/orders/${encodeURIComponent(orderId)}`,
      { method: 'GET', headers }
    );

    const cfData = (await cfRes.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!cfRes.ok) {
      res.status(cfRes.status).json({
        verified: false,
        error:
          typeof cfData.message === 'string'
            ? cfData.message
            : 'Failed to verify Cashfree order.',
      });
      return;
    }

    // Also inspect /payments to capture UTR / bank_reference and confirm SUCCESS
    let bankReference = '';
    let paymentSuccess = false;
    try {
      const payRes = await fetch(
        `${baseUrl}/orders/${encodeURIComponent(orderId)}/payments`,
        { method: 'GET', headers }
      );
      if (payRes.ok) {
        const payments = (await payRes.json().catch(() => [])) as Array<
          Record<string, unknown>
        >;
        if (Array.isArray(payments)) {
          const successTx = payments.find(
            (p) => String(p.payment_status || '').toUpperCase() === 'SUCCESS'
          );
          if (successTx) {
            paymentSuccess = true;
            bankReference = String(
              successTx.bank_reference || successTx.cf_payment_id || ''
            );
          }
        }
      }
    } catch {
      // Keep order-level status as fallback
    }

    const orderStatus = String(cfData.order_status || 'UNKNOWN').toUpperCase();
    const orderAmount = Number(cfData.order_amount || 0);
    const isPaid = orderStatus === 'PAID' || paymentSuccess;

    const orders = loadCashfreeOrders();
    const tracked = orders[orderId];
    const amountMatches =
      !tracked || orderAmount >= Math.max(0, tracked.expectedAmount - 0.01);
    const verified = Boolean(isPaid && amountMatches);

    let alreadyCredited = false;
    let newlyCredited = false;

    if (verified) {
      if (tracked?.credited) {
        alreadyCredited = true;
      } else {
        newlyCredited = true;
        const nowIso = new Date().toISOString();
        orders[orderId] = {
          orderId,
          customerId: tracked?.customerId || String(
            (cfData.customer_details as Record<string, unknown> | undefined)
              ?.customer_id || 'player'
          ),
          expectedAmount: tracked?.expectedAmount || orderAmount,
          env: effectiveEnv,
          cfOrderId: String(cfData.cf_order_id || tracked?.cfOrderId || ''),
          orderStatus: 'PAID',
          credited: true,
          bankReference: bankReference || tracked?.bankReference || '',
          createdAt: tracked?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        saveCashfreeOrders(orders);
      }
    }

    res.json({
      configured: true,
      verified,
      newlyCredited,
      alreadyCredited,
      orderId: String(cfData.order_id || orderId),
      cfOrderId: String(cfData.cf_order_id || ''),
      orderStatus: isPaid ? 'PAID' : orderStatus,
      orderAmount,
      bankReference,
    });
  } catch (err) {
    res.status(500).json({
      verified: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected error verifying Cashfree order.',
    });
  }
});

app.post('/api/cashfree/webhook', (req: Request, res: Response) => {
  try {
    const { secretKey } = getCashfreeCredentials();
    if (!secretKey) {
      res.status(503).json({ error: 'Cashfree webhook secret not configured.' });
      return;
    }

    const signature = String(req.headers['x-webhook-signature'] || '');
    const timestamp = String(req.headers['x-webhook-timestamp'] || '');
    const rawBuf = (req as Request & { rawBody?: Buffer }).rawBody;
    const rawBody = rawBuf ? rawBuf.toString('utf8') : JSON.stringify(req.body || {});

    if (!signature || !timestamp) {
      res.status(400).json({ error: 'Missing webhook signature headers.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', secretKey)
      .update(`${timestamp}${rawBody}`)
      .digest('base64');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const payload = (req.body || {}) as Record<string, unknown>;
    const dataObj = (payload.data || {}) as Record<string, unknown>;
    const orderObj = (dataObj.order || {}) as Record<string, unknown>;
    const paymentObj = (dataObj.payment || {}) as Record<string, unknown>;
    const orderId = String(orderObj.order_id || '');

    if (orderId) {
      const orders = loadCashfreeOrders();
      const existing = orders[orderId];
      const paymentStatus = String(paymentObj.payment_status || '').toUpperCase();
      if (existing) {
        orders[orderId] = {
          ...existing,
          orderStatus: paymentStatus === 'SUCCESS' ? 'PAID' : paymentStatus || existing.orderStatus,
          bankReference: String(
            paymentObj.bank_reference ||
              paymentObj.cf_payment_id ||
              existing.bankReference ||
              ''
          ),
          updatedAt: new Date().toISOString(),
        };
        saveCashfreeOrders(orders);
      }
    }

    res.json({ received: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Webhook processing failed.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ArkingWin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
