import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav } from '../../frontend/src/lib/audioEncode.js';
import { parseAudioHeader, auditAudio } from '../media.js';

// Un son converti dans le navigateur doit être accepté par les contrôles du serveur.
const sine = (seconds, rate, freq = 440) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * freq * i) / rate));

test('WAV stéréo 44,1 kHz conforme aux contrôles du serveur', () => {
  const wav = Buffer.from(encodeWav([sine(40, 44100), sine(40, 44100, 660)], 44100));
  const meta = parseAudioHeader(wav, wav.length);
  assert.equal(meta.format, 'wav');
  assert.equal(meta.channels, 2);
  assert.equal(meta.sampleRate, 44100);
  assert.equal(meta.bitsPerSample, 16);
  assert.ok(Math.abs(meta.duration - 40) < 0.05);
  assert.deepEqual(auditAudio(meta, wav.length).errors, []);
});

test('WAV mono 48 kHz accepté', () => {
  const wav = Buffer.from(encodeWav([sine(35, 48000)], 48000));
  const meta = parseAudioHeader(wav, wav.length);
  assert.equal(meta.channels, 1);
  assert.equal(meta.sampleRate, 48000);
  assert.deepEqual(auditAudio(meta, wav.length).errors, []);
});

test('les valeurs hors limites sont écrêtées sans erreur', () => {
  const wav = Buffer.from(encodeWav([Float32Array.from([2, -2, 0.5, -0.5])], 44100));
  assert.equal(wav.readInt16LE(44), 32767);
  assert.equal(wav.readInt16LE(46), -32768);
});
