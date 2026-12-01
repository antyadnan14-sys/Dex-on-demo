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
import { getStore } from '../_lib/store';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;

  const segments = getSubPathSegments(req, '/api/watchlist');
  const route = segments[0] || '';

  if (route !== 'toggle' || req.method !== 'POST') {
    sendJson(res, 404, { error: 'Watchlist endpoint not found' });
    return;
  }

  try {
    const store = await getStore();
    const auth = await requireAuth(req, res, store);
    if (!auth) return;

    const body = await readJsonBody(req);
    const cleanAddress = String(body?.address || '').trim();
    if (!cleanAddress) {
      sendJson(res, 400, { error: 'Token contract address is required.' });
      return;
    }

    const result = await store.toggleWatchlist({
      userId: auth.user.id,
      address: cleanAddress,
      name: String(body?.name || body?.symbol || 'Solana Token'),
      symbol: String(body?.symbol || 'TOKEN'),
      logoUrl: String(body?.logoUrl || ''),
    });

    sendJson(res, 200, result);
  } catch (err) {
    handleApiError(res, err, 'Failed to update watchlist.');
  }
}
