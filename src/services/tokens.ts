import { TokenMarketData } from '../types';

export const DEFAULT_SOL_USD_PRICE = 188.50; // Reference SOL price in USD/USDT
export let SOL_USD_PRICE = DEFAULT_SOL_USD_PRICE;

export async function fetchLiveSolPrice(): Promise<number> {
  try {
    const res = await fetch('https://api.dexscreener.com/latest/dex/tokens/So11111111111111111111111111111111111111112');
    if (res.ok) {
      const data = await res.json();
      if (data.pairs && data.pairs.length > 0) {
        const solPairs = data.pairs.filter((p: any) => p.chainId === 'solana');
        const bestPair = solPairs.length > 0
          ? solPairs.sort((a: any, b: any) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
          : data.pairs[0];
        const price = parseFloat(bestPair.priceUsd || '0');
        if (price > 10 && price < 10000) {
          SOL_USD_PRICE = price;
          return price;
        }
      }
    }
  } catch (e) {
    // Graceful fallback to cached / micro-fluctuated price
  }
  return SOL_USD_PRICE;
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

export async function fetchTokenByAddress(address: string): Promise<TokenMarketData | null> {
  const cleanAddress = address.trim();
  if (!cleanAddress || cleanAddress.length < 20) return null;

  // Check preloaded first for instant detection
  const existing = POPULAR_SOLANA_TOKENS.find(
    t => t.address.toLowerCase() === cleanAddress.toLowerCase() ||
         t.symbol.toLowerCase() === cleanAddress.toLowerCase()
  );

  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${cleanAddress}`, {
      headers: { 'Accept': 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.pairs && data.pairs.length > 0) {
        // Prioritize Solana chain pairs
        const solanaPairs = data.pairs.filter((p: any) => p.chainId === 'solana');
        const bestPair = solanaPairs.length > 0
          ? solanaPairs.sort((a: any, b: any) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
          : data.pairs[0];

        const priceUsd = parseFloat(bestPair.priceUsd || '0');
        const priceNative = parseFloat(bestPair.priceNative || '0');
        const priceSol = priceNative > 0 ? priceNative : (priceUsd / SOL_USD_PRICE);

        return {
          address: bestPair.baseToken?.address || cleanAddress,
          symbol: bestPair.baseToken?.symbol || existing?.symbol || 'UNKNOWN',
          name: bestPair.baseToken?.name || existing?.name || 'Solana Token',
          logoUrl: bestPair.info?.imageUrl || existing?.logoUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${cleanAddress}`,
          priceUsd: priceUsd || (existing?.priceUsd ?? 0.001),
          priceSol: priceSol || (existing?.priceSol ?? 0.00001),
          liquidityUsd: bestPair.liquidity?.usd || existing?.liquidityUsd || 100000,
          marketCapUsd: bestPair.marketCap || bestPair.fdv || existing?.marketCapUsd || 1000000,
          volume24hUsd: bestPair.volume?.h24 || existing?.volume24hUsd || 50000,
          priceChange24h: bestPair.priceChange?.h24 || existing?.priceChange24h || 0,
          pairAddress: bestPair.pairAddress,
          dexId: bestPair.dexId || 'raydium',
          pairCreatedAt: bestPair.pairCreatedAt,
          ageDays: bestPair.pairCreatedAt ? Math.floor((Date.now() - bestPair.pairCreatedAt) / (1000 * 60 * 60 * 24)) : (existing?.ageDays || 30),
        };
      }
    }
  } catch (err) {
    console.warn('DexScreener fetch fallback triggered:', err);
  }

  // If live API is blocked or token not found on live dexscreener, use preloaded if available
  if (existing) {
    return existing;
  }

  // If user entered an arbitrary Solana base58 address, generate realistic token specs for simulation
  if (cleanAddress.length >= 32 && cleanAddress.length <= 44) {
    const mockHash = cleanAddress.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const mockPriceUsd = (mockHash % 10000) / 1000 + 0.005;
    const mockMcap = mockPriceUsd * 100000000;
    return {
      address: cleanAddress,
      symbol: cleanAddress.slice(0, 4).toUpperCase() + 'COIN',
      name: `Solana Token ${cleanAddress.slice(0, 4)}`,
      logoUrl: `https://api.dicebear.com/7.x/identicon/svg?seed=${cleanAddress}`,
      priceUsd: mockPriceUsd,
      priceSol: mockPriceUsd / SOL_USD_PRICE,
      liquidityUsd: mockMcap * 0.08,
      marketCapUsd: mockMcap,
      volume24hUsd: mockMcap * 0.25,
      priceChange24h: ((mockHash % 60) - 20) * 1.5,
      dexId: 'raydium',
      ageDays: (mockHash % 90) + 1,
    };
  }

  return null;
}

export async function searchSolanaTokens(query: string): Promise<TokenMarketData[]> {
  const clean = query.trim().toLowerCase();
  if (!clean) return POPULAR_SOLANA_TOKENS;

  // Search local preloaded first
  const localMatches = POPULAR_SOLANA_TOKENS.filter(
    t => t.symbol.toLowerCase().includes(clean) ||
         t.name.toLowerCase().includes(clean) ||
         t.address.toLowerCase().includes(clean)
  );

  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.pairs && data.pairs.length > 0) {
        const solanaPairs = data.pairs.filter((p: any) => p.chainId === 'solana');
        const liveTokens: TokenMarketData[] = solanaPairs.slice(0, 8).map((p: any) => {
          const priceUsd = parseFloat(p.priceUsd || '0');
          const priceNative = parseFloat(p.priceNative || '0');
          const priceSol = priceNative > 0 ? priceNative : (priceUsd / SOL_USD_PRICE);
          return {
            address: p.baseToken?.address || '',
            symbol: p.baseToken?.symbol || 'UNKNOWN',
            name: p.baseToken?.name || 'Solana Token',
            logoUrl: p.info?.imageUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${p.baseToken?.address}`,
            priceUsd,
            priceSol,
            liquidityUsd: p.liquidity?.usd || 0,
            marketCapUsd: p.marketCap || p.fdv || 0,
            volume24hUsd: p.volume?.h24 || 0,
            priceChange24h: p.priceChange?.h24 || 0,
            pairAddress: p.pairAddress,
            dexId: p.dexId || 'raydium',
            pairCreatedAt: p.pairCreatedAt,
            ageDays: p.pairCreatedAt ? Math.floor((Date.now() - p.pairCreatedAt) / (1000 * 60 * 60 * 24)) : 10,
          };
        });

        const seen = new Set<string>();
        const merged = [...liveTokens, ...localMatches].filter(t => {
          if (seen.has(t.address)) return false;
          seen.add(t.address);
          return true;
        });
        return merged;
      }
    }
  } catch (err) {
    console.warn('DexScreener search error:', err);
  }

  return localMatches;
}
