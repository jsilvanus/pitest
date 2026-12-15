// Unit tests for the sim gateway guard rules. No gateway is started and no socket is opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findViolations } from './_sim-gateway.mjs';

const allowed = new Set([40001, 40002, 40003, 41000]);

test('inbound client of a test listener is allowed', () => {
  const lines = ['ESTAB 0 0 127.0.0.1:40001 127.0.0.1:48588 users:(("node",pid=1,fd=3))'];
  assert.deepEqual(findViolations(lines, allowed), []);
});

test('outbound UDP send socket on an ephemeral port is allowed', () => {
  const lines = ['UNCONN 0 0 0.0.0.0:37811 0.0.0.0:* users:(("node",pid=1,fd=9))'];
  assert.deepEqual(findViolations(lines, allowed), []);
});

test('outbound call to a test service is allowed', () => {
  const lines = ['ESTAB 0 0 127.0.0.1:32774 127.0.0.1:41000 users:(("node",pid=1,fd=12))'];
  assert.deepEqual(findViolations(lines, allowed), []);
});

test('connection to a live port (80) is a violation', () => {
  const lines = ['ESTAB 0 0 127.0.0.1:32774 127.0.0.1:80 users:(("node",pid=1,fd=12))'];
  assert.deepEqual(findViolations(lines, allowed), ['peer 127.0.0.1:80']);
});

test('connection to a non-loopback address is a violation', () => {
  const lines = ['ESTAB 0 0 192.168.1.78:32774 192.168.1.99:80 users:(("node",pid=1,fd=12))'];
  assert.equal(findViolations(lines, allowed).length, 1);
});

test('a TCP listener on a non-test port is a violation', () => {
  const lines = ['LISTEN 0 511 0.0.0.0:3000 0.0.0.0:* users:(("node",pid=1,fd=5))'];
  assert.deepEqual(findViolations(lines, allowed), ['listen 0.0.0.0:3000']);
});
