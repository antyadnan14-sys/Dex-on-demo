import * as webPushPkg from 'web-push';

const webPush: typeof webPushPkg = (webPushPkg as any).default || webPushPkg;

export interface VapidResolution {
  configured: boolean;
  publicKey: string;
  privateKey: string;
  subject: string;
  source: 'env' | 'sqlite' | 'unconfigured';
  error?: string;
}

export interface SecretReaderWriter {
  getSecret(key: string): Promise<string | null>;
  setSecret(key: string, value: string): Promise<void>;
}

let cachedResolution: VapidResolution | null = null;

export function resetVapidCache(): void {
  cachedResolution = null;
}

export async function getVapidConfig(secretStore?: SecretReaderWriter): Promise<VapidResolution> {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const rawSubject = (process.env.VAPID_SUBJECT || 'mailto:alerts@dexondemo.app').trim();
  const subject =
    rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')
      ? rawSubject
      : rawSubject.includes('@')
      ? `mailto:${rawSubject}`
      : 'mailto:alerts@dexondemo.app';

  if (envPublic && envPrivate) {
    try {
      webPush.setVapidDetails(subject, envPublic, envPrivate);
      cachedResolution = {
        configured: true,
        publicKey: envPublic,
        privateKey: envPrivate,
        subject,
        source: 'env',
      };
      return cachedResolution;
    } catch (err: any) {
      return {
        configured: false,
        publicKey: '',
        privateKey: '',
        subject,
        source: 'unconfigured',
        error: `Configured VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are invalid: ${err?.message || 'invalid key format'}`,
      };
    }
  }

  const isVercelOrSupabase =
    process.env.VERCEL === '1' ||
    Boolean((process.env.SUPABASE_URL || '').trim() && (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim());

  if (cachedResolution && cachedResolution.configured) {
    return cachedResolution;
  }

  if (secretStore) {
    const existingPub = await secretStore.getSecret('vapid_public_key');
    const existingPriv = await secretStore.getSecret('vapid_private_key');
    if (existingPub && existingPriv) {
      try {
        webPush.setVapidDetails(subject, existingPub, existingPriv);
        cachedResolution = {
          configured: true,
          publicKey: existingPub,
          privateKey: existingPriv,
          subject,
          source: isVercelOrSupabase ? 'env' : 'sqlite',
        };
        return cachedResolution;
      } catch {
        // Regenerate if malformed
      }
    }

    if (!isVercelOrSupabase) {
      const generated = webPush.generateVAPIDKeys();
      await secretStore.setSecret('vapid_public_key', generated.publicKey);
      await secretStore.setSecret('vapid_private_key', generated.privateKey);
      webPush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
      cachedResolution = {
        configured: true,
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
        subject,
        source: 'sqlite',
      };
      return cachedResolution;
    }
  }

  return {
    configured: false,
    publicKey: '',
    privateKey: '',
    subject,
    source: 'unconfigured',
    error: 'Missing VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY environment variables.',
  };
}

export { webPush };
