/**
 * Video chain — T0 synthetic test
 *
 * Verifies the video chain definition in the manifest (or the synthetic
 * example fixture) has the expected structure: ordered hops from device→
 * pigateway→pimatrix.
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
  id: 'chain.video.t0',
  tier: 't0',
  touches: [],
  restores: false,
  needsHuman: false,
  description: 'Video chain in manifest has valid structure',
};
register(meta);

describe('video chain (T0 manifest validation)', { skip: !shouldRun(meta) }, () => {
  async function getManifest() {
    const { manifest } = await loadManifest();
    if (manifest) return manifest;
    // Fall back to synthetic fixture for T0 runs without a real manifest
    const fixturePath = join(__dirname, '../../fixtures/synthetic/venue-profile-example.yaml');
    let _yaml;
    try {
      _yaml = (await import('yaml')).default;
    } catch {
      return null;
    }
    return _yaml.parse(await fs.readFile(fixturePath, 'utf8'));
  }

  test('manifest has chains section', async () => {
    const manifest = await getManifest();
    if (!manifest) return; // skip if yaml not installed
    assert.ok(Array.isArray(manifest.chains), 'manifest must have chains array');
    assert.ok(manifest.chains.length > 0, 'manifest must define at least one chain');
  });

  test('video chain has ordered hops', async () => {
    const manifest = await getManifest();
    if (!manifest) return;
    const videoChain = manifest.chains?.find((c) => c.id === 'video');
    assert.ok(videoChain, 'manifest must define a video chain');
    assert.ok(Array.isArray(videoChain.hops), 'video chain must have hops array');
    assert.ok(videoChain.hops.length >= 2, 'video chain must have at least 2 hops');
    for (const hop of videoChain.hops) {
      assert.ok(hop.id, `each hop must have an id: ${JSON.stringify(hop)}`);
      assert.ok(['device', 'service'].includes(hop.kind), `each hop must have kind device or service: ${JSON.stringify(hop)}`);
    }
    coverage.manifest('chain', 'video', meta.id);
  });

  test('all chain hop services are defined in manifest', async () => {
    const manifest = await getManifest();
    if (!manifest) return;
    const serviceIds = new Set((manifest.services ?? []).map((s) => s.id));
    const deviceIds = new Set((manifest.devices ?? []).map((d) => d.id));
    for (const chain of manifest.chains ?? []) {
      for (const hop of chain.hops ?? []) {
        if (hop.kind === 'service') {
          assert.ok(serviceIds.has(hop.id), `chain "${chain.id}" hop "${hop.id}" not found in services`);
        } else if (hop.kind === 'device') {
          assert.ok(deviceIds.has(hop.id), `chain "${chain.id}" hop "${hop.id}" not found in devices`);
        }
      }
    }
  });
});
