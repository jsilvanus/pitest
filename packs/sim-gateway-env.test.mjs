// Env-completeness check for the sim gateway launcher.
//
// Every address-like PIGATEWAY_* variable that pigateway reads must be set (or switched off)
// by packs/_sim-gateway.mjs. An unset variable falls back to the Pi's live default and can
// make the test gateway reach live services, which the guard then reports as a violation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { coveredEnvVars, GATEWAY_DIR } from './_sim-gateway.mjs';

const CONFIG = path.join(GATEWAY_DIR, 'src', 'config.ts');
const ADDRESS_VAR = /^PIGATEWAY_[A-Z0-9_]*(_URL|_HOST|_HOSTS|_PORT)$/;

test('sim gateway launcher covers every address-like PIGATEWAY_* variable', { skip: !existsSync(CONFIG) && 'pigateway checkout not present' }, () => {
  const src = readFileSync(CONFIG, 'utf8');
  const names = new Set(src.match(/PIGATEWAY_[A-Z0-9_]+/g) ?? []);
  const address = [...names].filter((n) => ADDRESS_VAR.test(n)).sort();
  assert.ok(address.length > 0, 'found no address-like variables in config.ts');
  const covered = coveredEnvVars();
  const missing = address.filter((n) => !covered.has(n));
  assert.deepEqual(missing, [], `launcher does not set: ${missing.join(', ')}`);
});
