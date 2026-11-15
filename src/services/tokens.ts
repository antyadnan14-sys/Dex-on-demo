import { TokenMarketData, TokenLivePrice } from '../types';

export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const DEFAULT_SOL_USD_PRICE = 188.50; // Reference SOL price fallback only if live API is unreachable
export let SOL_USD_PRICE = DEFAULT_SOL_USD_PRICE;

export async function fetchLiveSolPrice(): Promise<{ price: number; ok: boolean }> {
  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${SOL_MINT}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.pairs && data.pairs.length > 0) {
        const solPairs = data.pairs.filter(
          (p: any) => p.chainId === 'solana' && p.baseToken?.address === SOL_MINT
        );
        const bestPair =
          solPairs.length > 0
            ? solPairs.sort((a: any, b: any) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
            : data.pairs.find((p: any) => p.chainId === 'solana') || data.pairs[0];
        const price = parseFloat(bestPair?.priceUsd || '0');
        if (Number.isFinite(price) && price > 5 && price < 10000) {
          SOL_USD_PRICE = price;
          return { price, ok: true };
        }
      }
    }
  } catch (e) {
    // Keep last valid SOL price on transient network failure
  }
  return { price: SOL_USD_PRICE, ok: false };
}

export const POPULAR_SOLANA_TOKENS: TokenMarketData[] = [
  {
    address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    symbol: 'BONK',
    name: 'Bonk',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263.png',
    priceUsd: 0.0000284,
    priceSol: 0.0000284 / SOL_USD_PRICE,
    liquidityUsd: 28500000,
    marketCapUsd: 2150000000,
    volume24hUsd: 142000000,
    priceChange24h: 12.8,
    pairAddress: 'C3AM94c489oP2Jk1p3X7aB3C9vJbV4P1WnS8',
    dexId: 'raydium',
    ageDays: 520,
  },
  {
    address: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    symbol: 'WIF',
    name: 'dogwifhat',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
    priceUsd: 2.38,
    priceSol: 2.38 / SOL_USD_PRICE,
    liquidityUsd: 46200000,
    marketCapUsd: 2380000000,
    volume24hUsd: 310000000,
    priceChange24h: 8.4,
    pairAddress: 'EP2ib6dYdEeqDukU2tvvFaWGRMAJif7QC9DPv7YccSgn',
    dexId: 'raydium',
    ageDays: 340,
  },
  {
    address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN.png',
    priceUsd: 1.14,
    priceSol: 1.14 / SOL_USD_PRICE,
    liquidityUsd: 58000000,
    marketCapUsd: 1540000000,
    volume24hUsd: 95000000,
    priceChange24h: -3.2,
    pairAddress: 'B2XU5fRzY8349202jfkjd93jfkdf',
    dexId: 'raydium',
    ageDays: 290,
  },
  {
    address: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
    symbol: 'POPCAT',
    name: 'Popcat',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr.png',
    priceUsd: 1.48,
    priceSol: 1.48 / SOL_USD_PRICE,
    liquidityUsd: 31200000,
    marketCapUsd: 1450000000,
    volume24hUsd: 182000000,
    priceChange24h: 19.4,
    pairAddress: 'FRhB8L7YLoFRJeTcTCqGtK5MmWDvZTPCLSpD',
    dexId: 'raydium',
    ageDays: 245,
  },
  {
    address: '6p6xgHyF7AeQHyQTspWBvgzxmmGhWioD2Ghzd55618vd',
    symbol: 'TRUMP',
    name: 'Official Trump',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/6p6xgHyF7AeQHyQTspWBvgzxmmGhWioD2Ghzd55618vd.png',
    priceUsd: 14.85,
    priceSol: 14.85 / SOL_USD_PRICE,
    liquidityUsd: 49000000,
    marketCapUsd: 2970000000,
    volume24hUsd: 420000000,
    priceChange24h: 34.6,
    pairAddress: '8P1w3j5P8931294829348123',
    dexId: 'raydium',
    ageDays: 180,
  },
  {
    address: '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump',
    symbol: 'FARTCOIN',
    name: 'Fartcoin',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump.png',
    priceUsd: 0.82,
    priceSol: 0.82 / SOL_USD_PRICE,
    liquidityUsd: 18400000,
    marketCapUsd: 820000000,
    volume24hUsd: 88000000,
    priceChange24h: 22.1,
    pairAddress: 'FrtCn87498234823904',
    dexId: 'pumpfun',
    ageDays: 45,
  },
  {
    address: 'MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5',
    symbol: 'MEW',
    name: 'cat in a dogs world',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5.png',
    priceUsd: 0.0079,
    priceSol: 0.0079 / SOL_USD_PRICE,
    liquidityUsd: 21000000,
    marketCapUsd: 700000000,
    volume24hUsd: 64000000,
    priceChange24h: -5.4,
    pairAddress: 'Mew983428934789234',
    dexId: 'raydium',
    ageDays: 210,
  },
  {
    address: '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv',
    symbol: 'PENGU',
    name: 'Pudgy Penguins',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv.png',
    priceUsd: 0.038,
    priceSol: 0.038 / SOL_USD_PRICE,
    liquidityUsd: 16800000,
    marketCapUsd: 340000000,
    volume24hUsd: 52000000,
    priceChange24h: 15.3,
    pairAddress: 'Pengu834928349',
    dexId: 'raydium',
    ageDays: 32,
  },
  {
    address: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    symbol: 'RAY',
    name: 'Raydium',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R.png',
    priceUsd: 4.85,
    priceSol: 4.85 / SOL_USD_PRICE,
    liquidityUsd: 64000000,
    marketCapUsd: 1320000000,
    volume24hUsd: 110000000,
    priceChange24h: 4.1,
    pairAddress: 'Ray8942839482934',
    dexId: 'raydium',
    ageDays: 600,
  },
  {
    address: 'CzLSujWBLFsSjncfkh59rQDqJgCSwUiUiMiPrdywpump',
    symbol: 'GOAT',
    name: 'Goatseus Maximus',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/CzLSujWBLFsSjncfkh59rQDqJgCSwUiUiMiPrdywpump.png',
    priceUsd: 0.64,
    priceSol: 0.64 / SOL_USD_PRICE,
    liquidityUsd: 14500000,
    marketCapUsd: 640000000,
    volume24hUsd: 48000000,
    priceChange24h: -1.8,
    pairAddress: 'Goat934892348',
    dexId: 'pumpfun',
    ageDays: 65,
  },
  {
    address: 'HeLp6NuQkmYB4pYWo2zYs22mESHXPQYzXbB8n4V98jwC',
    symbol: 'AI16Z',
    name: 'ai16z',
    logoUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/HeLp6NuQkmYB4pYWo2zYs22mESHXPQYzXbB8n4V98jwC.png',
    priceUsd: 0.42,
    priceSol: 0.42 / SOL_USD_PRICE,
    liquidityUsd: 12200000,
    marketCapUsd: 460000000,
    volume24hUsd: 39000000,
    priceChange24h: 18.2,
    pairAddress: 'Ai16z893428934',
    dexId: 'raydium',
    ageDays: 48,
  }
];

function extractLivePairPricing(pair: any, solUsdPrice: number): TokenLivePrice | null {
  const priceUsd = parseFloat(pair?.priceUsd || '0');
  const priceNative = parseFloat(pair?.priceNative || '0');
  const effectiveSolPrice = solUsdPrice > 5 ? solUsdPrice : SOL_USD_PRICE;

  // Use priceNative when quoted in SOL; otherwise convert priceUsd using live SOL/USD
  const isQuotedInSol = pair?.quoteToken?.address === SOL_MINT || pair?.quoteToken?.symbol === 'SOL';
  const priceSol = isQuotedInSol && Number.isFinite(priceNative) && priceNative > 0
    ? priceNative
    : (Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd / effectiveSolPrice : 0);

  if (!Number.isFinite(priceSol) || priceSol <= 0 || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    return null;
  }

  return {
    priceSol,
    priceUsd,
    marketCapUsd: Number(pair.marketCap || pair.fdv || 0),
    liquidityUsd: Number(pair.liquidity?.usd || 0),
    volume24hUsd: Number(pair.volume?.h24 || 0),
    change24h: Number(pair.priceChange?.h24 || 0),
    lastUpdated: Date.now(),
    isStale: false,
  };
}

/**
 * Fetches live Solana DEX pricing & market caps for up to 30 token contract addresses at once.
 * Strictly matches pairs by exact contract address (baseToken.address) so tokens are never mixed.
 */
export async function fetchLiveTokenPricesBatch(
  addresses: string[],
  solUsdPrice: number
): Promise<{
  prices: Record<string, TokenLivePrice>;
  metadata: Record<string, { symbol: string; name: string; logoUrl?: string }>;
  apiAvailable: boolean;
}> {
  const uniqueAddresses = Array.from(new Set(addresses.map(a => a.trim()).filter(a => a.length >= 20)));
  const prices: Record<string, TokenLivePrice> = {};
  const metadata: Record<string, { symbol: string; name: string; logoUrl?: string }> = {};

  if (uniqueAddresses.length === 0) {
    return { prices, metadata, apiAvailable: true };
  }

  let anyRequestSucceeded = false;

  // DexScreener supports up to 30 addresses per comma-separated batch
  for (let i = 0; i < uniqueAddresses.length; i += 30) {
    const chunk = uniqueAddresses.slice(i, i + 30);
    try {
      const res = await fetch(
        `https://api.dexscreener.com/latest/dex/tokens/${chunk.join(',')}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) continue;

      const data = await res.json();
      anyRequestSucceeded = true;
      const pairs: any[] = Array.isArray(data?.pairs) ? data.pairs : [];

      for (const requestedAddr of chunk) {
        // Strict Solana contract address match on baseToken.address
        let matchingPairs = pairs.filter(
          (p: any) => p.chainId === 'solana' && p.baseToken?.address === requestedAddr
        );

        // Fallback if legacy record was saved with case mismatch
        if (matchingPairs.length === 0) {
          matchingPairs = pairs.filter(
            (p: any) =>
              p.chainId === 'solana' &&
              p.baseToken?.address?.toLowerCase() === requestedAddr.toLowerCase()
          );
        }

        if (matchingPairs.length === 0) continue;

        // Pick highest liquidity Solana pool for reliable valuation
        const bestPair = matchingPairs.sort(
          (a: any, b: any) => (Number(b.liquidity?.usd) || 0) - (Number(a.liquidity?.usd) || 0)
        )[0];

        const extracted = extractLivePairPricing(bestPair, solUsdPrice);
        if (extracted) {
          prices[requestedAddr] = extracted;
          if (bestPair.baseToken?.address && bestPair.baseToken.address !== requestedAddr) {
            prices[bestPair.baseToken.address] = extracted;
          }
          metadata[requestedAddr] = {
            symbol: bestPair.baseToken?.symbol || '',
            name: bestPair.baseToken?.name || '',
            logoUrl: bestPair.info?.imageUrl,
          };
        }
      }
    } catch (err) {
      console.warn('DexScreener batch fetch error:', err);
    }
  }

  return { prices, metadata, apiAvailable: anyRequestSucceeded };
}

export async function fetchTokenByAddress(address: string): Promise<TokenMarketData | null> {
  const cleanAddress = address.trim();
  if (!cleanAddress || cleanAddress.length < 20) return null;

  // Allow symbol shortcut match only for curated popular list
  const existing = POPULAR_SOLANA_TOKENS.find(
    t => t.address === cleanAddress || t.address.toLowerCase() === cleanAddress.toLowerCase()
  );
  const queryAddress = existing ? existing.address : cleanAddress;

  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${queryAddress}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.pairs && data.pairs.length > 0) {
        const solanaPairs = data.pairs.filter(
          (p: any) => p.chainId === 'solana' && p.baseToken?.address === queryAddress
        );
        const fallbackSolanaPairs =
          solanaPairs.length > 0
            ? solanaPairs
            : data.pairs.filter((p: any) => p.chainId === 'solana');

        if (fallbackSolanaPairs.length > 0) {
          const bestPair = fallbackSolanaPairs.sort(
            (a: any, b: any) => (Number(b.liquidity?.usd) || 0) - (Number(a.liquidity?.usd) || 0)
          )[0];

          const extracted = extractLivePairPricing(bestPair, SOL_USD_PRICE);
          if (extracted) {
            return {
              address: bestPair.baseToken?.address || queryAddress,
              symbol: bestPair.baseToken?.symbol || existing?.symbol || 'UNKNOWN',
              name: bestPair.baseToken?.name || existing?.name || 'Solana Token',
              logoUrl:
                bestPair.info?.imageUrl ||
                existing?.logoUrl ||
                `https://api.dicebear.com/7.x/identicon/svg?seed=${queryAddress}`,
              priceUsd: extracted.priceUsd,
              priceSol: extracted.priceSol,
              liquidityUsd: extracted.liquidityUsd || existing?.liquidityUsd || 0,
              marketCapUsd: extracted.marketCapUsd || existing?.marketCapUsd || 0,
              volume24hUsd: extracted.volume24hUsd || existing?.volume24hUsd || 0,
              priceChange24h: extracted.change24h ?? existing?.priceChange24h ?? 0,
              pairAddress: bestPair.pairAddress,
              dexId: bestPair.dexId || 'raydium',
              pairCreatedAt: bestPair.pairCreatedAt,
              ageDays: bestPair.pairCreatedAt
                ? Math.floor((Date.now() - bestPair.pairCreatedAt) / (1000 * 60 * 60 * 24))
                : existing?.ageDays || 0,
            };
          }
        }
      }
    }
  } catch (err) {
    console.warn('DexScreener token fetch error:', err);
  }

  // If live API is temporarily unavailable for a known popular token, return last known reference
  // (Context will mark price as delayed/stale)
  if (existing) {
    return existing;
  }

  // Never invent fake prices for unknown tokens when market data is unavailable
  return null;
}

export async function searchSolanaTokens(query: string): Promise<TokenMarketData[]> {
  const clean = query.trim().toLowerCase();
  if (!clean) return POPULAR_SOLANA_TOKENS;

  const localMatches = POPULAR_SOLANA_TOKENS.filter(
    t =>
      t.symbol.toLowerCase().includes(clean) ||
      t.name.toLowerCase().includes(clean) ||
      t.address.toLowerCase().includes(clean)
  );

  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.pairs && data.pairs.length > 0) {
        const solanaPairs = data.pairs.filter((p: any) => p.chainId === 'solana');
        const liveTokens: TokenMarketData[] = solanaPairs
          .slice(0, 8)
          .map((p: any) => {
            const extracted = extractLivePairPricing(p, SOL_USD_PRICE);
            if (!extracted) return null;
            return {
              address: p.baseToken?.address || '',
              symbol: p.baseToken?.symbol || 'UNKNOWN',
              name: p.baseToken?.name || 'Solana Token',
              logoUrl: p.info?.imageUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${p.baseToken?.address}`,
              priceUsd: extracted.priceUsd,
              priceSol: extracted.priceSol,
              liquidityUsd: extracted.liquidityUsd,
              marketCapUsd: extracted.marketCapUsd,
              volume24hUsd: extracted.volume24hUsd,
              priceChange24h: extracted.change24h,
              pairAddress: p.pairAddress,
              dexId: p.dexId || 'raydium',
              pairCreatedAt: p.pairCreatedAt,
              ageDays: p.pairCreatedAt ? Math.floor((Date.now() - p.pairCreatedAt) / (1000 * 60 * 60 * 24)) : 10,
            } as TokenMarketData;
          })
          .filter((t: TokenMarketData | null): t is TokenMarketData => Boolean(t && t.address));

        const seen = new Set<string>();
        return [...liveTokens, ...localMatches].filter(t => {
          if (seen.has(t.address)) return false;
          seen.add(t.address);
          return true;
        });
      }
    }
  } catch (err) {
    console.warn('DexScreener search error:', err);
  }

  return localMatches;
}
