/**
 * The Elsewhere server this install talks to. Chosen on the welcome screen,
 * kept in app storage, and swappable from the sign-in screen.
 */

export interface ServerInfo {
  /** Base URL without a trailing slash or /api suffix, e.g. http://192.168.1.20:8000 */
  url: string;
  /** The instance's display name from /api/v1/health/, e.g. "The Commons". */
  name: string;
}

export class ServerUrlError extends Error {
  override name = 'ServerUrlError';
}

/**
 * Turn what someone typed into a base URL. A bare host gets `http://` (self-hosted
 * and LAN servers often have no TLS); a pasted `/api` or `/api/v1` suffix is dropped.
 */
export function normalizeServerUrl(input: string): string {
  let raw = input.trim();
  if (!raw) throw new ServerUrlError('Enter your server’s address.');
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(raw)) raw = `http://${raw}`;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ServerUrlError('That doesn’t look like a web address.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ServerUrlError('Use an http:// or https:// address.');
  }
  if (!parsed.hostname) throw new ServerUrlError('That doesn’t look like a web address.');
  const path = parsed.pathname.replace(/\/+$/, '').replace(/\/api(\/v1)?$/i, '');
  return `${parsed.protocol}//${parsed.host}${path}`;
}

/** Ask the server's health endpoint who it is. Rejects with a message fit to show. */
export async function probeServer(url: string, fetchImpl: typeof fetch = fetch, timeoutMs = 10_000): Promise<ServerInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(`${url}/api/v1/health/`, { headers: { Accept: 'application/json' }, signal: controller.signal });
  } catch {
    throw new ServerUrlError(`Couldn’t reach ${url}. Check the address and that the server is running.`);
  } finally {
    clearTimeout(timer);
  }
  const body = (await res.json().catch(() => null)) as { status?: unknown; instance?: unknown } | null;
  if (!res.ok || body?.status !== 'ok') {
    throw new ServerUrlError(`${url} doesn’t look like an Elsewhere server.`);
  }
  return { url, name: typeof body.instance === 'string' && body.instance ? body.instance : 'Elsewhere' };
}

const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

/** True for localhost / 127.x / ::1, which on a phone or emulator means the device itself. */
export function isLoopback(url: string): boolean {
  try {
    return LOOPBACK.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * On a device, `localhost` is the device. In development, swap it for the machine
 * that served the JS bundle (Expo's `hostUri`, e.g. "192.168.1.10:8081"), keeping the port.
 */
export function rewriteLoopback(url: string, devHostUri: string | null | undefined): string {
  const devHost = devHostUri?.split(':')[0];
  if (!url || !devHost || LOOPBACK.test(devHost) || !isLoopback(url)) return url;
  const parsed = new URL(url);
  parsed.hostname = devHost;
  return parsed.toString().replace(/\/$/, '');
}

/** Host and port for display: "http://192.168.1.20:8000" → "192.168.1.20:8000". */
export const displayHost = (url: string) => url.replace(/^https?:\/\//, '');
