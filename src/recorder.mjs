/**
 * Recorder tool (P5): captures gateway SSE events and pivoice UDP packets
 * to JSONL files for T0 replay.
 *
 * Usage from bin/pitest.mjs:
 *   pitest record --out ./recordings --duration 300
 *
 * Recorded files:
 *   gateway-events.jsonl    — SSE events from pigateway /api/v1/events
 *   pivoice-udp.jsonl       — UDP packets from pivoice telemetry port
 *   manifest-snapshot.json  — manifest hash + service git refs at recording time
 */
import fs from 'node:fs';
import { createWriteStream } from 'node:fs';
import fsp from 'node:fs/promises';
import dgram from 'node:dgram';
import path from 'node:path';
import { createHash } from 'node:crypto';

/**
 * Record gateway SSE events to a JSONL file.
 *
 * @param {object} opts
 * @param {string}   opts.gatewayUrl   e.g. 'http://127.0.0.1:3000'
 * @param {string}   opts.outFile      path to output .jsonl
 * @param {number}   [opts.durationMs] stop after this many ms (0 = run until abort)
 * @param {AbortSignal} [opts.signal]
 * @param {string}   [opts.apiKey]     X-Api-Key header value
 * @param {Function} [opts.log]
 * @returns {Promise<number>}  number of events written
 */
export async function recordGatewayEvents({
  gatewayUrl = 'http://127.0.0.1:3000',
  outFile,
  durationMs = 0,
  signal: externalSignal,
  apiKey,
  log = () => {},
}) {
  await fsp.mkdir(path.dirname(outFile), { recursive: true });
  const writer = createWriteStream(outFile, { flags: 'w' });

  const controller = new AbortController();
  if (externalSignal) externalSignal.addEventListener('abort', () => controller.abort());
  if (durationMs > 0) setTimeout(() => controller.abort(), durationMs);

  let count = 0;
  const url = `${gatewayUrl}/api/v1/events`;
  const headers = { Accept: 'text/event-stream' };
  if (apiKey) headers['X-Api-Key'] = apiKey;

  log(`[recorder:events] → ${url}`);

  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) throw new Error(`${url} returned ${res.status}`);

    const decoder = new TextDecoder();
    let buf = '';
    let cur = {};

    for await (const chunk of res.body) {
      buf += decoder.decode(chunk, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';

      for (const line of lines) {
        if (line.startsWith('data:')) {
          try { cur.data = JSON.parse(line.slice(5).trim()); } catch { cur.data = line.slice(5).trim(); }
        } else if (line.startsWith('event:')) {
          cur.type = line.slice(6).trim();
        } else if (line === '' && (cur.data !== undefined || cur.type)) {
          const record = { ts: Date.now(), type: cur.type, data: cur.data };
          writer.write(JSON.stringify(record) + '\n');
          count++;
          log(`[recorder:events] #${count} ${cur.type ?? 'data'}`);
          cur = {};
        }
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
  } finally {
    writer.end();
    await new Promise((r) => writer.once('finish', r));
  }

  log(`[recorder:events] done — ${count} events written to ${outFile}`);
  return count;
}

/**
 * Record UDP packets (pivoice telemetry) to a JSONL file.
 *
 * Each line: { ts, src, raw (hex), parsed? }
 *
 * @param {object} opts
 * @param {number}   opts.port         UDP port to listen on (default 3101)
 * @param {string}   opts.outFile
 * @param {number}   [opts.durationMs]
 * @param {AbortSignal} [opts.signal]
 * @param {Function} [opts.log]
 * @returns {Promise<number>}  number of packets written
 */
export function recordUdpPackets({
  port = 3101,
  host = '0.0.0.0',
  outFile,
  durationMs = 0,
  signal: externalSignal,
  log = () => {},
}) {
  return new Promise(async (resolve, reject) => {
    await fsp.mkdir(path.dirname(outFile), { recursive: true });
    const writer = createWriteStream(outFile, { flags: 'w' });
    const sock = dgram.createSocket('udp4');
    let count = 0;

    const stop = () => {
      sock.close();
      writer.end();
    };

    if (externalSignal) externalSignal.addEventListener('abort', stop);
    if (durationMs > 0) setTimeout(stop, durationMs);

    sock.on('message', (msg, rinfo) => {
      const record = {
        ts: Date.now(),
        src: `${rinfo.address}:${rinfo.port}`,
        raw: msg.toString('hex'),
        len: msg.length,
      };
      // Attempt to parse pivoice v1 packet (42 bytes: 20-byte header + 22-byte payload)
      if (msg.length === 42 && msg.slice(0, 2).toString() === 'PV') {
        try {
          record.parsed = {
            magic: msg.slice(0, 2).toString(),
            version: msg[2],
            type: msg[3],
            seq: msg.readUInt32BE(4),
            ts_us: Number(msg.readBigUInt64BE(8)),
          };
        } catch {}
      }
      writer.write(JSON.stringify(record) + '\n');
      count++;
      log(`[recorder:udp] #${count} from ${rinfo.address} (${msg.length}B)`);
    });

    sock.on('error', (e) => { writer.end(); reject(e); });
    sock.on('close', () => {
      writer.end();
      writer.once('finish', () => {
        log(`[recorder:udp] done — ${count} packets written to ${outFile}`);
        resolve(count);
      });
    });

    sock.bind(port, host, () => log(`[recorder:udp] listening on ${host}:${port}`));
  });
}

/**
 * Write a manifest snapshot (versions + manifest hash).
 */
export async function writeManifestSnapshot(outFile, { manifest, manifestHash, env = process.env } = {}) {
  await fsp.mkdir(path.dirname(outFile), { recursive: true });
  const snapshot = {
    recordedAt: new Date().toISOString(),
    manifestHash,
    services: {},
  };

  // Try to get version from each service's /health endpoint
  for (const svc of manifest?.services ?? []) {
    const envKey = `PISIM_TARGET_${svc.id.toUpperCase().replace(/-/g, '_')}`;
    const base = env[envKey] ?? null;
    if (!base) continue;
    try {
      const res = await fetch(`${base}${svc.health_path ?? '/health'}`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const body = await res.json().catch(() => null);
        snapshot.services[svc.id] = { status: res.status, version: body?.version ?? body?.gitRef };
      }
    } catch {
      snapshot.services[svc.id] = { status: 'unreachable' };
    }
  }

  await fsp.writeFile(outFile, JSON.stringify(snapshot, null, 2));
}
