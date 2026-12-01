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
import { fetchServerSolPrice } from '../_lib/market';
import { getStore } from '../_lib/store';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;

  const segments = getSubPathSegments(req, '/api/trade');
  const route = segments[0] || '';

  try {
    const store = await getStore();
    const auth = await requireAuth(req, res, store);
    if (!auth) return;

    if (route === 'buy' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const token = body?.token;
      const solAmount = Number(body?.solAmount);
      const slippagePercent = Math.max(0, Math.min(50, Number(body?.slippagePercent ?? 1.0)));
      const tpConfig = body?.tpConfig || {
        enabled: false,
        type: 'percentage',
        value: 50,
        triggerPriceSol: 0,
      };
      const slConfig = body?.slConfig || {
        enabled: false,
        type: 'percentage',
        value: 20,
        triggerPriceSol: 0,
      };

      if (!token || !token.address || !Number.isFinite(solAmount) || solAmount <= 0) {
        sendJson(res, 400, { error: 'Valid token and positive SOL amount are required.' });
        return;
      }

      const tokenAddress = String(token.address).trim();
      const clientPriceSol = Number(token.priceSol);
      if (!Number.isFinite(clientPriceSol) || clientPriceSol <= 0) {
        sendJson(res, 400, { error: 'Token price unavailable.' });
        return;
      }

      const solUsdPrice =
        Number(body?.solUsdPrice) > 5
          ? Number(body.solUsdPrice)
          : await fetchServerSolPrice();
      const priorityFee = 0.0005;
      const effectivePriceSol = clientPriceSol * (1 + (slippagePercent / 100) * 0.5);
      const tokensReceived = solAmount / effectivePriceSol;

      await store.saveCachedPrice(
        tokenAddress,
        clientPriceSol,
        Number(token.priceUsd) > 0 ? Number(token.priceUsd) : clientPriceSol * solUsdPrice,
        Number(token.marketCapUsd || 0)
      );

      const buyRes = await store.executeBuy({
        userId: auth.user.id,
        tokenAddress,
        tokenSymbol: String(token.symbol || 'TOKEN'),
        tokenName: String(token.name || 'Solana Token'),
        tokenLogo: String(token.logoUrl || ''),
        tokenMarketCapUsd: Number(token.marketCapUsd || 0),
        solAmount,
        slippagePercent,
        effectivePriceSol,
        tokensReceived,
        solUsdPrice,
        priorityFee,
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

      if (buyRes.error) {
        sendJson(res, buyRes.status || 400, { error: buyRes.error });
        return;
      }

      const payload = await store.getUserPayload(auth.user);
      sendJson(res, 200, {
        success: true,
        orderId: buyRes.orderId,
        tokensReceived,
        solAmount,
        ...payload,
      });
      return;
    }

    if (route === 'sell' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const positionId = String(body?.positionId || '');
      const sellPercent = Math.min(100, Math.max(1, Number(body?.sellPercent ?? 100)));
      const slippagePercent = Math.max(0, Math.min(50, Number(body?.slippagePercent ?? 1.0)));
      const reason =
        body?.reason === 'take_profit' || body?.reason === 'stop_loss'
          ? (String(body.reason) as 'take_profit' | 'stop_loss')
          : 'manual';

      const currentPayload = await store.getUserPayload(auth.user);
      const openPos = currentPayload.positions.find(
        (p) => p.id === positionId && p.status === 'open'
      );
      if (!openPos) {
        sendJson(res, 404, { error: 'Active position not found' });
        return;
      }

      const clientPriceSol = Number(body?.currentPriceSol);
      const cached = await store.getCachedPrice(openPos.tokenAddress);
      const currentPriceSol =
        Number.isFinite(clientPriceSol) && clientPriceSol > 0
          ? clientPriceSol
          : cached && Number(cached.price_sol) > 0
          ? Number(cached.price_sol)
          : openPos.entryPriceSol;

      const solUsdPrice =
        Number(body?.solUsdPrice) > 5
          ? Number(body.solUsdPrice)
          : await fetchServerSolPrice();

      await store.saveCachedPrice(
        openPos.tokenAddress,
        currentPriceSol,
        currentPriceSol * solUsdPrice
      );

      const sellRes = await store.executeSell({
        userId: auth.user.id,
        positionId,
        sellPercent,
        slippagePercent,
        reason,
        currentPriceSol,
        solUsdPrice,
      });

      if (sellRes.error) {
        sendJson(res, sellRes.status || 400, { error: sellRes.error });
        return;
      }

      const payload = await store.getUserPayload(auth.user);
      sendJson(res, 200, {
        success: true,
        orderId: sellRes.orderId,
        tokensToSell: sellRes.tokensToSell,
        netSol: sellRes.netSol,
        pnlSol: sellRes.pnlSol,
        pnlPercent: sellRes.pnlPercent,
        ...payload,
      });
      return;
    }

    sendJson(res, 404, { error: 'Trade endpoint not found' });
  } catch (err) {
    handleApiError(res, err, 'Failed to execute simulated trade.');
  }
}
