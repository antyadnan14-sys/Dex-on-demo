import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DbUserRow } from './types.js';

export class MissingConfigError extends Error {
  public readonly missingEnv: string[];
  constructor(missingEnv: string[], message?: string) {
    super(message || `Missing required environment variables: ${missingEnv.join(', ')}`);
    this.name = 'MissingConfigError';
    this.missingEnv = missingEnv;
  }
}

export class SchemaNotReadyError extends Error {
  public readonly hint: string;
  constructor(message?: string) {
    super(
      message ||
        'Supabase database tables are not initialized. Execute /supabase/schema.sql in your Supabase SQL Editor.'
    );
    this.name = 'SchemaNotReadyError';
    this.hint = 'Open Supabase Dashboard → SQL Editor → paste and run supabase/schema.sql';
  }
}

export interface ApiRequest extends IncomingMessage {
  body?: any;
  query?: Record<string, string | string[] | undefined>;
  originalUrl?: string;
}

export type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (data: any) => void;
};

export function setApiHeaders(res: ApiResponse): void {
  res.setHeader('X-DexOnDemo-Api', '1');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  setApiHeaders(res);
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export function handleCorsPreflight(req: ApiRequest, res: ApiResponse): boolean {
  if (req.method === 'OPTIONS') {
    setApiHeaders(res);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export function handleApiError(res: ApiResponse, err: any, fallbackMessage: string): void {
  if (err instanceof MissingConfigError) {
    sendJson(res, 503, {
      ok: false,
      error: err.message,
      missingEnv: err.missingEnv,
      schemaReady: false,
    });
    return;
  }
  if (err instanceof SchemaNotReadyError) {
    sendJson(res, 503, {
      ok: false,
      error: err.message,
      schemaReady: false,
      hint: err.hint,
    });
    return;
  }
  console.error(fallbackMessage, err);
  sendJson(res, 500, { ok: false, error: fallbackMessage });
}

export async function readJsonBody(req: ApiRequest): Promise<any> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return req.body.trim() ? JSON.parse(req.body) : {};
      } catch {
        return {};
      }
    }
    if (typeof req.body === 'object') {
      return req.body;
    }
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const maxBytes = 4 * 1024 * 1024;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        settled = true;
        resolve({});
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolve({});
    });
  });
}

export function getBearerToken(req: ApiRequest): string | null {
  const authHeader = req.headers.authorization;
  const headerStr = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!headerStr || !headerStr.startsWith('Bearer ')) return null;
  const token = headerStr.slice(7).trim();
  return token || null;
}

export function getQueryParam(req: ApiRequest, key: string): string {
  if (req.query && req.query[key] !== undefined) {
    const val = req.query[key];
    return Array.isArray(val) ? String(val[0] || '') : String(val || '');
  }
  try {
    const rawUrl = String(req.originalUrl || req.url || '/');
    const url = new URL(rawUrl, 'https://dexondemo.local');
    return String(url.searchParams.get(key) || '');
  } catch {
    return '';
  }
}

/**
 * Resolves full /api/<segments> path cleanly under both:
 * 1) Vercel non-Next.js rewrite `/api/(.*)` -> `/api/index?__api_path=$1`
 * 2) Local Express `app.use('/api', ...)` where `req.originalUrl` is `/api/...`
 */
export function getApiPathSegments(req: ApiRequest): string[] {
  const forwardedPath = getQueryParam(req, '__api_path').trim();
  if (forwardedPath) {
    return forwardedPath
      .split('/')
      .map((s) => {
        try {
          return decodeURIComponent(s).trim();
        } catch {
          return s.trim();
        }
      })
      .filter(Boolean);
  }

  const rawUrl = String(req.originalUrl || req.url || '/');
  const pathname = rawUrl.split('?')[0];
  let tail = pathname;
  if (pathname === '/api' || pathname === '/api/') {
    tail = '';
  } else if (pathname.startsWith('/api/')) {
    tail = pathname.slice(5);
  }
  return tail
    .split('/')
    .map((s) => {
      try {
        return decodeURIComponent(s).trim();
      } catch {
        return s.trim();
      }
    })
    .filter(Boolean);
}

export interface AuthSessionLookup {
  getUserBySessionToken(token: string): Promise<DbUserRow | null>;
}

export async function requireAuth(
  req: ApiRequest,
  res: ApiResponse,
  store: AuthSessionLookup
): Promise<{ user: DbUserRow; token: string } | null> {
  const token = getBearerToken(req);
  if (!token) {
    sendJson(res, 401, { error: 'Authentication required' });
    return null;
  }
  const user = await store.getUserBySessionToken(token);
  if (!user) {
    sendJson(res, 401, { error: 'Session expired or invalid' });
    return null;
  }
  return { user, token };
}
