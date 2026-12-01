import {
  type ApiRequest,
  type ApiResponse,
  handleApiError,
  handleCorsPreflight,
  requireAuth,
  sendJson,
} from './_lib/http';
import { getStore } from './_lib/store';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const store = await getStore();
    const auth = await requireAuth(req, res, store);
    if (!auth) return;

    const payload = await store.getUserPayload(auth.user);
    sendJson(res, 200, payload);
  } catch (err) {
    handleApiError(res, err, 'Failed to load authenticated account.');
  }
}
