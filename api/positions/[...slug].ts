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

  const segments = getSubPathSegments(req, '/api/positions');
  const posId = segments[0] || '';
  const action = segments[1] || '';

  if (action !== 'tpsl' || req.method !== 'PATCH' || !posId) {
    sendJson(res, 404, { error: 'Position endpoint not found' });
    return;
  }

  try {
    const store = await getStore();
    const auth = await requireAuth(req, res, store);
    if (!auth) return;

    const body = await readJsonBody(req);
    const tpConfig = body?.tpConfig || {};
    const slConfig = body?.slConfig || {};

    const updated = await store.updatePositionTpSl({
      userId: auth.user.id,
      positionId: posId,
      tpConfig: {
        enabled: Boolean(tpConfig.enabled),
        type: tpConfig.type === 'marketCap' ? 'marketCap' : 'percentage',
        value: Number(tpConfig.value || 50),
        triggerPriceSol: Number(tpConfig.triggerPriceSol || 0),
      },
      slConfig: {
        enabled: Boolean(slConfig.enabled),
        type: slConfig.type === 'marketCap' ? 'marketCap' : 'percentage',
        value: Number(slConfig.value || 20),
        triggerPriceSol: Number(slConfig.triggerPriceSol || 0),
      },
    });

    if (!updated) {
      sendJson(res, 404, { error: 'Position not found' });
      return;
    }

    const payload = await store.getUserPayload(auth.user);
    sendJson(res, 200, payload);
  } catch (err) {
    handleApiError(res, err, 'Failed to update TP/SL targets.');
  }
}
