/**
 * Media codec simulation T0 test pack.
 *
 * Tests synthetic media generation infrastructure:
 * - H.264 video frame generation (IDR, P-frames, GOPs)
 * - WAV audio generation with valid RIFF headers
 * - Stream simulation (video/audio timing)
 * - Codec state tracking for realistic simulation
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import {
  generateH264SPS,
  generateH264IDRFrame,
  generateH264NonIDRFrame,
  generateH264GOP,
  generateWAVData,
  parseWAVHeader,
  simulateVideoStream,
  simulateAudioStream,
  H264_NAL_TYPES,
} from '../../../pisim/src/media-codec.mjs';

const meta = {
  id: 'media.codec.t0',
  tier: 't0',
  touches: ['pisim'],
  restores: false,
  needsHuman: false,
  description: 'Synthetic media codec generation for testing',
};
register(meta);

describe('Media Codec Simulation (T0)', { skip: !shouldRun(meta) }, () => {
  test('generates H.264 SPS (Sequence Parameter Set)', () => {
    const sps = generateH264SPS({
      width: 1920,
      height: 1080,
      level: 30,
    });

    assert.ok(sps instanceof Uint8Array, 'Returns Uint8Array');
    assert.ok(sps.length > 0, 'Has payload');
    assert.strictEqual(sps[0], 0x42, 'Profile IDC is correct');

    coverage.op('pisim.media.h264-sps', meta.id);
  });

  test('generates H.264 IDR (keyframe) NAL units', () => {
    const idr = generateH264IDRFrame(1024);

    assert.strictEqual(idr.length, 1024, 'Frame has requested size');
    assert.ok(idr instanceof Uint8Array, 'Returns Uint8Array');
    // IDR should have NAL type 5
    assert.ok((idr[0] & 0x1f) === 0x05 || idr[0] === 0x65, 'NAL type is IDR (5)');

    coverage.op('pisim.media.h264-idr', meta.id);
  });

  test('generates H.264 P-frame NAL units', () => {
    const pframe = generateH264NonIDRFrame(256);

    assert.strictEqual(pframe.length, 256, 'Frame has requested size');
    assert.ok(pframe instanceof Uint8Array, 'Returns Uint8Array');
    // Non-IDR should have NAL type 1
    assert.ok((pframe[0] & 0x1f) === 0x01 || pframe[0] === 0x41, 'NAL type is non-IDR (1)');

    coverage.op('pisim.media.h264-p-frame', meta.id);
  });

  test('generates H.264 GOPs (Groups of Pictures)', () => {
    const gop = generateH264GOP({
      keyframeInterval: 30,
      gopSize: 30,
      idrSize: 1024,
      pframeSize: 256,
    });

    assert.strictEqual(gop.length, 30, 'GOP has correct frame count');
    assert.strictEqual(gop[0].length, 1024, 'First frame (IDR) has correct size');
    for (let i = 1; i < gop.length; i++) {
      assert.strictEqual(gop[i].length, 256, `P-frame ${i} has correct size`);
    }

    coverage.op('pisim.media.h264-gop', meta.id);
  });

  test('generates valid RIFF/WAV audio data', () => {
    const wav = generateWAVData({
      sampleRate: 48000,
      channels: 2,
      duration: 1,
      frequency: 1000,
    });

    // Check RIFF signature
    assert.strictEqual(wav[0], 0x52, "WAV starts with 'R'");
    assert.strictEqual(wav[1], 0x49, "WAV has 'I'");
    assert.strictEqual(wav[2], 0x46, "WAV has 'F'");
    assert.strictEqual(wav[3], 0x46, "WAV has 'F'");

    // Check WAVE signature
    assert.strictEqual(wav[8], 0x57, "WAV has 'W'");
    assert.strictEqual(wav[9], 0x41, "WAV has 'A'");
    assert.strictEqual(wav[10], 0x56, "WAV has 'V'");
    assert.strictEqual(wav[11], 0x45, "WAV has 'E'");

    coverage.op('pisim.media.wav-generation', meta.id);
  });

  test('WAV header is parseable and valid', () => {
    const wav = generateWAVData({
      sampleRate: 44100,
      channels: 1,
      duration: 2,
      frequency: 500,
    });

    const info = parseWAVHeader(wav);
    assert.ok(info !== null, 'WAV header parses successfully');
    assert.strictEqual(info.format, 1, 'Format is PCM (1)');
    assert.strictEqual(info.channels, 1, 'Channels match');
    assert.strictEqual(info.sampleRate, 44100, 'Sample rate matches');
    assert.strictEqual(info.bitsPerSample, 16, 'Bits per sample is 16');

    coverage.op('pisim.media.wav-parsing', meta.id);
  });

  test('WAV parser rejects invalid data', () => {
    const invalid = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00]);
    const info = parseWAVHeader(invalid);
    assert.strictEqual(info, null, 'Returns null for invalid data');

    // Missing WAVE signature
    const badWave = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const info2 = parseWAVHeader(badWave);
    assert.strictEqual(info2, null, 'Returns null without WAVE signature');

    coverage.op('pisim.media.validation', meta.id);
  });

  test('simulates video stream with realistic GOP structure', () => {
    const stream = simulateVideoStream({
      gopCount: 3,
      gopSize: 30,
      fps: 30,
    });

    assert.strictEqual(stream.length, 90, '3 GOPs × 30 frames = 90 total frames');

    // Check keyframes are at GOP boundaries
    for (let gop = 0; gop < 3; gop++) {
      const gopStart = gop * 30;
      assert.strictEqual(
        stream[gopStart].isKeyframe,
        true,
        `Frame ${gopStart} is a keyframe`
      );
      assert.strictEqual(stream[gopStart].nalType, H264_NAL_TYPES.SLICE_IDR);

      // Other frames in GOP should not be keyframes
      for (let i = 1; i < 30; i++) {
        const frameIdx = gopStart + i;
        assert.strictEqual(
          stream[frameIdx].isKeyframe,
          false,
          `Frame ${frameIdx} is not a keyframe`
        );
      }
    }

    // Check timing (should be ~33.33ms per frame @ 30fps)
    for (let i = 1; i < stream.length; i++) {
      const delta = stream[i].timestamp - stream[i - 1].timestamp;
      assert.ok(delta > 32 && delta < 35, `Frame delta ${delta}ms is correct`);
    }

    coverage.op('pisim.media.video-stream', meta.id);
  });

  test('simulates audio stream with correct packet timing', () => {
    const stream = simulateAudioStream({
      sampleRate: 48000,
      channels: 2,
      duration: 2,
    });

    assert.ok(stream.length > 0, 'Has audio packets');

    // At 48kHz with 960 samples per packet, 2 seconds = 100 packets
    assert.strictEqual(stream.length, 100, '2s @ 48kHz with 960-sample packets = 100 packets');

    // Check packet structure
    for (const pkt of stream) {
      assert.strictEqual(pkt.samples, 960, 'Packet has 960 samples');
      assert.strictEqual(pkt.channels, 2, 'Channels match');
      assert.strictEqual(pkt.byteLength, 960 * 2 * 2, 'Byte length is correct');
    }

    // Check timing (20ms between packets @ 48kHz)
    for (let i = 1; i < stream.length; i++) {
      const delta = stream[i].timestamp - stream[i - 1].timestamp;
      assert.ok(delta > 19 && delta < 21, `Audio packet delta ${delta}ms is correct`);
    }

    coverage.op('pisim.media.audio-stream', meta.id);
  });

  test('video and audio streams can be synchronized', () => {
    const video = simulateVideoStream({
      gopCount: 2,
      gopSize: 30,
      fps: 30,
    });

    const audio = simulateAudioStream({
      sampleRate: 48000,
      channels: 2,
      duration: 2,
    });

    // Interleave by timestamp
    const merged = [];
    let vIdx = 0;
    let aIdx = 0;

    while (vIdx < video.length || aIdx < audio.length) {
      if (vIdx >= video.length) {
        merged.push({ ...audio[aIdx], type: 'audio' });
        aIdx++;
      } else if (aIdx >= audio.length) {
        merged.push({ ...video[vIdx], type: 'video' });
        vIdx++;
      } else if (video[vIdx].timestamp <= audio[aIdx].timestamp) {
        merged.push({ ...video[vIdx], type: 'video' });
        vIdx++;
      } else {
        merged.push({ ...audio[aIdx], type: 'audio' });
        aIdx++;
      }
    }

    assert.ok(merged.length > 0, 'Merged stream created');
    // Rough check: ~60 video frames + ~100 audio packets
    assert.ok(merged.length > 150, 'Merged contains both video and audio');

    coverage.manifest('service', 'pisim', meta.id);
  });

  test('media codec simulation supports realistic bitrates', () => {
    // Synthetic frames (1KB IDR, 256B P-frames)
    const video = simulateVideoStream({
      gopCount: 10,
      gopSize: 30,
      fps: 30,
    });

    let totalBytes = 0;
    for (const frame of video) {
      totalBytes += frame.size;
    }

    // 10 GOPs × 30 frames = 300 frames
    // Average frame size should be reasonable
    const avgFrameSize = totalBytes / 300;
    assert.ok(avgFrameSize > 100, 'Average frame size is reasonable');
    assert.ok(avgFrameSize < 10000, 'Average frame size is not huge');

    // Estimate bitrate (theoretical)
    const durationSeconds = 300 / 30; // 10 seconds
    const bitrate = (totalBytes * 8) / durationSeconds / 1000000; // Mbps
    assert.ok(bitrate > 0.01, `Estimated bitrate ${bitrate.toFixed(2)} Mbps is reasonable`);
    assert.ok(bitrate < 100, 'Bitrate is not insanely high');

    coverage.op('pisim.media.bitrate', meta.id);
  });
});
