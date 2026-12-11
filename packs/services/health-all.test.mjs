/**
 * All services: T1 health checks
 *
 * Checks GET <health_path> for every service defined in the venue manifest.
 * Falls back to the synthetic fixture when VENUE_PROFILE_PATH is not set.
 * Services with `untestable` set are skipped.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { register, shouldRun } from '../../src/registry.mjs';
import { loadManifest, serviceUrl } from '../../src/loader.mjs';
import { coverage } from '../../src/coverage.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(__dirname, '../../fixtures/synthetic/venue-profile-example.yaml');

const meta = {
  id: 'services.health-all',
  tier: 't1',
  touches: [], // filled from manifest at runtime
  restores: false,
  needsHuman: false,
  description: 'T1: GET <health_path> for every service in the manifest',
};
register(meta);

async function getManifest() {
  const { manifest } = await loadManifest();
  if (manifest) return manifest;
  // Fall back to synthetic fixture (yaml only needed for T0 fixture tests)
  try {
    const { default: yaml } = await import('yaml');
    return yaml.parse(await fs.readFile(FIXTURE, 'utf8'));
  } catch {
    return null;
  }
}

describe('all services health', { skip: !shouldRun(meta) }, async () => {
  const manifest = await getManifest();
  const services = (manifest?.services ?? []).filter((s) => !s.untestable);

  if (services.length === 0) {
    test('no services in manifest — nothing to check', () => {});
    return;
  }

  for (const svc of services) {
    const healthPath = svc.health_path ?? '/health';
    const url =
      serviceUrl(manifest, svc.id) ??
      process.env[`PISIM_TARGET_${svc.id.toUpperCase().replace(/-/g, '_')}`] ??
      null;

    if (!url) {
      test(`${svc.id}: no URL — skipped (VENUE_PROFILE_PATH not set or device has no IP)`, () => {});
      continue;
    }

    test(`${svc.id} GET ${healthPath} → 200`, async () => {
      const fullUrl = url + healthPath;
      const res = await fetch(fullUrl, { signal: AbortSignal.timeout(5000) });
      assert.equal(
        res.status, 200,
        `${svc.id} health check failed: ${fullUrl} returned ${res.status}`,
      );
      coverage.manifest('service', svc.id, meta.id);
    });
  }
});
