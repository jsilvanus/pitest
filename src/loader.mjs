/**
 * Venue manifest loader.
 *
 * Reads venue-profile.yaml from VENUE_PROFILE_PATH env var.
 * Returns { manifest, hash } — manifest is null if no path is set.
 */
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';

let _yaml;
async function getYaml() {
  if (!_yaml) _yaml = (await import('yaml')).default;
  return _yaml;
}

/**
 * Load the venue manifest.
 * @param {string|undefined} filePath  Defaults to process.env.VENUE_PROFILE_PATH
 * @returns {Promise<{ manifest: any|null, hash: string|null }>}
 */
export async function loadManifest(filePath = process.env.VENUE_PROFILE_PATH) {
  if (!filePath) return { manifest: null, hash: null };
  const raw = await fs.readFile(filePath, 'utf8');
  const hash = createHash('sha256').update(raw).digest('hex').slice(0, 12);
  const yaml = await getYaml();
  const manifest = yaml.parse(raw);
  return { manifest, hash };
}

/**
 * Resolve a service base URL.
 * Priority: PISIM_TARGET_<SERVICE> env var → manifest services[].port → null
 */
export function serviceUrl(manifest, serviceId, env = process.env) {
  const envKey = `PISIM_TARGET_${serviceId.toUpperCase().replace(/-/g, '_')}`;
  if (env[envKey]) return env[envKey];

  const svc = manifest?.services?.find((s) => s.id === serviceId);
  if (!svc) return null;

  const device = manifest?.devices?.find((d) => d.id === svc.host);
  const host = device?.ip ?? '127.0.0.1';
  return `http://${host}:${svc.port}`;
}

/**
 * Return a service's health URL, or null if not in manifest.
 */
export function healthUrl(manifest, serviceId, env = process.env) {
  const base = serviceUrl(manifest, serviceId, env);
  if (!base) return null;
  const svc = manifest?.services?.find((s) => s.id === serviceId);
  return base + (svc?.health_path ?? '/health');
}
