import {
  type ApiRequest,
  type ApiResponse,
  getSubPathSegments,
  handleApiError,
  handleCorsPreflight,
  requireAuth,
  sendJson,
} from '../_lib/http';
import { getStore } from '../_lib/store';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;

  const segments = getSubPathSegments(req, '/api/wallet');
  const route = segments[0] || '';

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const store = await getStore();
    const auth = await requireAuth(req, res, store);
    if (!auth) return;

    if (route === 'faucet') {
      await store.claimFaucet(auth.user.id);
      const payload = await store.getUserPayload(auth.user);
      sendJson(res, 200, payload);
      return;
    }

    if (route === 'reset') {
      await store.resetWallet(auth.user.id);
      const payload = await store.getUserPayload(auth.user);
      sendJson(res, 200, payload);
      return;
    }

    sendJson(res, 404, { error: 'Wallet endpoint not found' });
  } catch (err) {
    handleApiError(res, err, 'Failed to update demo wallet.');
  }
}
