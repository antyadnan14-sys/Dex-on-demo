import type { AlertDirection, MarketCapSource } from './types.js';

export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const DEFAULT_SOL_USD_PRICE = 188.5;

export interface TrackerMarketSnapshot {
  tokenAddress: string;
  name: string;
  symbol: string;
  logoUrl: string;
  priceUsd: number;
  priceSol: number;
  marketCapUsd: number;
  fdvUsd: number;
  marketCapSource: MarketCapSource;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24h: number;
  fetchedAt: number;
}

export interface TrackerFetchResult {
  snapshots: Map<string, TrackerMarketSnapshot>;
  rateLimited: boolean;
  apiError: boolean;
}

let cachedSolUsdPrice = DEFAULT_SOL_USD_PRICE;
let lastSolFetchAt = 0;

export async function fetchServerSolPrice(): Promise<number> {
  const now = Date.now();
  if (now - lastSolFetchAt < 8000) return cachedSolUsdPrice;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${SOL_MINT}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data: any = await res.json();
      const pairs: any[] = Array.isArray(data?.pairs) ? data.pairs : [];
      const solPairs = pairs.filter((p: any) => p.chainId === 'solana' && p.baseToken?.address === SOL_MINT);
      const best =
        solPairs.length > 0
          ? solPairs.sort((a: any, b: any) => (Number(b.liquidity?.usd) || 0) - (Number(a.liquidity?.usd) || 0))[0]
          : pairs.find((p: any) => p.chainId === 'solana') || pairs[0];
      const price = parseFloat(best?.priceUsd || '0');
      if (Number.isFinite(price) && price > 5 && price < 10000) {
        cachedSolUsdPrice = price;
        lastSolFetchAt = now;
      }
    }
  } catch {
    // Keep last valid cached SOL price
  }
  return cachedSolUsdPrice;
}

export interface PriceCacheSink {
  saveCachedPrice(
    tokenAddress: string,
    priceSol: number,
    priceUsd: number,
    marketCapUsd?: number
  ): Promise<void>;
}

export async function fetchTrackerMarketSnapshots(
  addresses: string[],
  cacheSink?: PriceCacheSink
): Promise<TrackerFetchResult> {
  const unique = Array.from(new Set(addresses.map(a => a.trim()).filter(a => a.length >= 20)));
  const snapshots = new Map<string, TrackerMarketSnapshot>();
  let rateLimited = false;
  let apiError = false;

  if (unique.length === 0) {
    return { snapshots, rateLimited, apiError };
  }

  const solUsd = await fetchServerSolPrice();

  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${chunk.join(',')}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429) {
        rateLimited = true;
        apiError = true;
        continue;
      }
      if (!res.ok) {
        apiError = true;
        continue;
      }

      const data: any = await res.json();
      const pairs: any[] = Array.isArray(data?.pairs) ? data.pairs : [];
      const fetchedAt = Date.now();

      for (const reqAddr of chunk) {
        let matching = pairs.filter((p: any) => p.chainId === 'solana' && p.baseToken?.address === reqAddr);
        if (matching.length === 0) {
          matching = pairs.filter(
            (p: any) => p.chainId === 'solana' && p.baseToken?.address?.toLowerCase() === reqAddr.toLowerCase()
          );
        }
        if (matching.length === 0) continue;

        const best = matching.sort(
          (a: any, b: any) => (Number(b.liquidity?.usd) || 0) - (Number(a.liquidity?.usd) || 0)
        )[0];

        const priceUsd = parseFloat(best?.priceUsd || '0');
        const priceNative = parseFloat(best?.priceNative || '0');
        const isQuotedSol = best?.quoteToken?.address === SOL_MINT || best?.quoteToken?.symbol === 'SOL';
        const priceSol =
          isQuotedSol && Number.isFinite(priceNative) && priceNative > 0
            ? priceNative
            : Number.isFinite(priceUsd) && priceUsd > 0
            ? priceUsd / solUsd
            : 0;

        const rawMc = Number(best?.marketCap);
        const rawFdv = Number(best?.fdv);
        const marketCapUsd = Number.isFinite(rawMc) && rawMc > 0 ? rawMc : 0;
        const fdvUsd = Number.isFinite(rawFdv) && rawFdv > 0 ? rawFdv : 0;
        const marketCapSource: MarketCapSource =
          marketCapUsd > 0 ? 'marketCap' : fdvUsd > 0 ? 'fdv' : 'unavailable';

        const canonicalAddr = String(best?.baseToken?.address || reqAddr);
        const snap: TrackerMarketSnapshot = {
          tokenAddress: canonicalAddr,
          name: String(best?.baseToken?.name || 'Solana Token'),
          symbol: String(best?.baseToken?.symbol || canonicalAddr.slice(0, 4).toUpperCase()),
          logoUrl: String(
            best?.info?.imageUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${canonicalAddr}`
          ),
          priceUsd: Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : 0,
          priceSol: Number.isFinite(priceSol) && priceSol > 0 ? priceSol : 0,
          marketCapUsd,
          fdvUsd,
          marketCapSource,
          liquidityUsd: Number(best?.liquidity?.usd || 0) || 0,
          volume24hUsd: Number(best?.volume?.h24 || 0) || 0,
          priceChange24h: Number(best?.priceChange?.h24 || 0) || 0,
          fetchedAt,
        };
        snapshots.set(reqAddr.toLowerCase(), snap);

        if (cacheSink && snap.priceSol > 0 && snap.priceUsd > 0) {
          await cacheSink
            .saveCachedPrice(canonicalAddr, snap.priceSol, snap.priceUsd, snap.marketCapUsd)
            .catch(() => undefined);
        }
      }
    } catch {
      apiError = true;
    }
  }

  return { snapshots, rateLimited, apiError };
}

export function formatCompactUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2).replace(/\.00$/, '')}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2).replace(/\.00$/, '')}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(value >= 10000 ? 1 : 2).replace(/\.00?$/, '')}K`;
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

export function formatFullUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

export type { AlertDirection };
