import crypto from 'node:crypto';
import {
  type ApiRequest,
  type ApiResponse,
  getSubPathSegments,
  handleApiError,
  handleCorsPreflight,
  readJsonBody,
  requireAuth,
  sendJson,
} from '../_lib/http';
import {
  generateReferralCode,
  hashPasswordSecure,
  verifyPassword,
} from '../_lib/crypto';
import { getStore } from '../_lib/store';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;

  const segments = getSubPathSegments(req, '/api/auth');
  const route = segments[0] || '';

  try {
    const store = await getStore();

    if (route === 'signup' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const cleanUser = String(body?.username || '').trim();
      const cleanEmail = String(body?.email || '').trim().toLowerCase();
      const password = String(body?.password || '');

      if (!cleanUser || !cleanEmail || !password) {
        sendJson(res, 400, { error: 'All fields are required.' });
        return;
      }
      if (cleanUser.length < 3 || !/^[a-zA-Z0-9_]+$/.test(cleanUser)) {
        sendJson(res, 400, {
          error: 'Username must be at least 3 characters (letters, numbers, underscores).',
        });
        return;
      }
      if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
        sendJson(res, 400, { error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 6) {
        sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
        return;
      }

      if (await store.getUserByUsername(cleanUser)) {
        sendJson(res, 409, { error: 'Username is already taken. Please choose another.' });
        return;
      }
      if (await store.getUserByEmail(cleanEmail)) {
        sendJson(res, 409, { error: 'An account with this email already exists.' });
        return;
      }

      const id = 'user_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
      const now = Date.now();
      let referralCode = generateReferralCode(cleanUser);
      while (await store.isReferralCodeTaken(referralCode)) {
        referralCode = generateReferralCode(cleanUser);
      }

      const passwordHash = hashPasswordSecure(password);
      const userRow = await store.createUserWithWallet({
        id,
        username: cleanUser,
        email: cleanEmail,
        passwordHash,
        referralCode,
        createdAt: now,
      });

      const token = await store.createSession(id);
      const payload = await store.getUserPayload(userRow);
      sendJson(res, 201, { token, ...payload });
      return;
    }

    if (route === 'login' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const identifier = String(body?.identifier || '').trim().toLowerCase();
      const password = String(body?.password || '');

      if (!identifier || !password) {
        sendJson(res, 400, { error: 'Username/email and password are required.' });
        return;
      }

      const userRow = await store.getUserByUsernameOrEmail(identifier);
      if (!userRow) {
        sendJson(res, 401, { error: 'Invalid username/email or password.' });
        return;
      }

      const check = verifyPassword(password, userRow.password_hash);
      if (!check.valid) {
        sendJson(res, 401, { error: 'Invalid username/email or password.' });
        return;
      }

      if (check.needsUpgrade) {
        const upgraded = hashPasswordSecure(password);
        await store.updateUserPasswordHash(userRow.id, upgraded);
      }

      const token = await store.createSession(userRow.id);
      const payload = await store.getUserPayload(userRow);
      sendJson(res, 200, { token, ...payload });
      return;
    }

    if (route === 'reset-password' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const cleanEmail = String(body?.email || '').trim().toLowerCase();
      const newPassword = String(body?.newPassword || '');

      if (!cleanEmail || newPassword.length < 6) {
        sendJson(res, 400, { error: 'Valid email and password (min 6 chars) required.' });
        return;
      }

      const userRow = await store.getUserByEmail(cleanEmail);
      if (!userRow) {
        sendJson(res, 404, { error: 'No account registered with this email.' });
        return;
      }

      const nextHash = hashPasswordSecure(newPassword);
      await store.updateUserPasswordHash(userRow.id, nextHash);
      sendJson(res, 200, { success: true });
      return;
    }

    if (route === 'logout' && req.method === 'POST') {
      const auth = await requireAuth(req, res, store);
      if (!auth) return;
      await store.deleteSession(auth.token);
      sendJson(res, 200, { success: true });
      return;
    }

    if (route === 'migrate-local' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await store.migrateLocalAccounts({
        users: Array.isArray(body?.users) ? body.users : [],
        wallets: body?.wallets && typeof body.wallets === 'object' ? body.wallets : {},
        positions: Array.isArray(body?.positions) ? body.positions : [],
        trades: Array.isArray(body?.trades) ? body.trades : [],
        watchlists:
          body?.watchlists && typeof body.watchlists === 'object' ? body.watchlists : {},
        currentUserId: typeof body?.currentUserId === 'string' ? body.currentUserId : '',
      });

      if (result.activeUser) {
        const activeToken = await store.createSession(result.activeUser.id);
        const payload = await store.getUserPayload(result.activeUser);
        sendJson(res, 200, {
          migrated: true,
          token: activeToken,
          ...payload,
        });
        return;
      }

      sendJson(res, 200, { migrated: true, token: null });
      return;
    }

    sendJson(res, 404, { error: 'Auth endpoint not found' });
  } catch (err) {
    handleApiError(res, err, 'Authentication request failed.');
  }
}
