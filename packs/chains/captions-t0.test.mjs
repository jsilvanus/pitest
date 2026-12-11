/**
 * Caption chain — T0 synthetic test
 *
 * Verifies the caption chain definition (pivoice → pigateway → pitube)
 * has the expected structure and that the synthetic event fixture
 * contains the event types used by the caption chain.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { register, shouldRun } from '../../src/registry.mjs';
import { loadManifest } from '../../src/loader.mjs';
import { coverage } from '../../src/coverage.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

const meta = {
  id: 'chain.captions.t0',
  tier: 't0',
  touches: [],
  restores: false,
  needsHuman: false,
  description: 'Caption chain in manifest has valid structure; fixture covers caption events',
};
register(meta);

async function getManifest() {
  const { manifest } = await loadManifest();
  if (manifest) return manifest;
  try {
    const { default: yaml } = await import('yaml');
    return yaml.parse(await fs.readFile(
      join(__dirname, '../../fixtures/synthetic/venue-profile-example.yaml'), 'utf8',
    ));
  } catch {
    return null;
  }
}

describe('caption chain (T0)', { skip: !shouldRun(meta) }, () => {
  test('manifest has captions chain', async () => {
    const manifest = await getManifest();
    if (!manifest) return;
    const chain = manifest.chains?.find((c) => c.id === 'captions');
    assert.ok(chain, 'manifest must define a captions chain');
    assert.ok(Array.isArray(chain.hops) && chain.hops.length >= 2);
    coverage.manifest('chain', 'captions', meta.id);
  });

  test('captions chain hops: pivoice → pigateway → pitube', async () => {
    const manifest = await getManifest();
    if (!manifest) return;
    const chain = manifest.chains?.find((c) => c.id === 'captions');
    if (!chain) return;
    const hopIds = chain.hops.map((h) => h.id);
    assert.ok(hopIds.includes('pivoice'), 'captions chain must include pivoice');
    assert.ok(hopIds.includes('pigateway'), 'captions chain must include pigateway');
    assert.ok(hopIds.includes('pitube'), 'captions chain must include pitube');
    // Order: pivoice must come before pigateway, pigateway before pitube
    assert.ok(hopIds.indexOf('pivoice') < hopIds.indexOf('pigateway'), 'pivoice must precede pigateway');
    assert.ok(hopIds.indexOf('pigateway') < hopIds.indexOf('pitube'), 'pigateway must precede pitube');
  });

  test('synthetic fixture contains transcript event', async () => {
    const raw = await fs.readFile(
      join(__dirname, '../../fixtures/synthetic/gateway-events.jsonl'), 'utf8',
    );
    const events = raw.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const types = new Set(events.map((e) => e.type));
    assert.ok(types.has('transcript'), 'fixture must contain transcript events for caption chain testing');
    assert.ok(types.has('pivoice'), 'fixture must contain pivoice events');
    coverage.event('transcript', meta.id);
    coverage.event('pivoice', meta.id);
  });

  test('all services in captions chain are defined in manifest', async () => {
    const manifest = await getManifest();
    if (!manifest) return;
    const serviceIds = new Set((manifest.services ?? []).map((s) => s.id));
    const chain = manifest.chains?.find((c) => c.id === 'captions');
    if (!chain) return;
    for (const hop of chain.hops) {
      if (hop.kind === 'service') {
        assert.ok(serviceIds.has(hop.id), `captions chain hop "${hop.id}" not in services`);
      }
    }
  });
});
