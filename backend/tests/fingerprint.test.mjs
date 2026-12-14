import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLandmarks, packLandmarks } from '../../frontend/src/lib/fingerprint.js';
import { PrintIndex, decodePacked } from '../fingerprint.js';

// Musique fabriquée : suites de notes (avec harmoniques et un peu de bruit), reproductible grâce à la graine.
const RATE = 44100;
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const song = (seed, seconds) => {
  const r = rng(seed);
  const out = new Float32Array(Math.round(seconds * RATE));
  let t = 0;
  while (t < out.length) {
    const len = Math.round((0.15 + r() * 0.35) * RATE);
    const f = 110 * 2 ** (r() * 3.5);
    const g = 110 * 2 ** (r() * 3.5);
    for (let i = 0; i < len && t + i < out.length; i += 1) {
      const env = Math.min(1, i / 400) * Math.exp(-i / (RATE * 0.3));
      const x = i / RATE;
      out[t + i] = env * (0.4 * Math.sin(2 * Math.PI * f * x) + 0.2 * Math.sin(4 * Math.PI * f * x) + 0.3 * Math.sin(2 * Math.PI * g * x) + 0.1 * (r() - 0.5));
    }
    t += len;
  }
  return out;
};
const prints = (pcm) => computeLandmarks([pcm], RATE);
const via = (pcm) => decodePacked(packLandmarks(prints(pcm)));

test('le format transmis au serveur se relit sans perte', () => {
  const p = prints(song(1, 20));
  const back = decodePacked(packLandmarks(p));
  assert.equal(back.hashes.length, p.hashes.length);
  assert.deepEqual([...back.hashes.slice(0, 50)], [...p.hashes.slice(0, 50)]);
  assert.deepEqual([...back.times.slice(0, 50)], [...p.times.slice(0, 50)]);
});

test('un passage repris dans un autre titre est retrouvé, avec sa position', () => {
  const a = song(11, 70);
  const b = song(22, 70);
  // b contient les secondes 20 à 40 de a, placées à 5 s.
  b.set(a.subarray(20 * RATE, 40 * RATE), 5 * RATE);
  const index = new PrintIndex();
  index.add(1, via(a));
  index.add(2, via(song(33, 70)));
  const found = index.match(via(b));
  assert.equal(found.length, 1);
  assert.equal(found[0].uploadId, 1);
  assert.ok(Math.abs(found[0].atNew - 5) < 3, `position dans le nouveau titre : ${found[0].atNew}`);
  assert.ok(Math.abs(found[0].atOld - 20) < 3, `position dans l'ancien titre : ${found[0].atOld}`);
  assert.ok(found[0].span >= 12, `durée du passage : ${found[0].span}`);
});

test('deux titres différents ne sont pas confondus', () => {
  const index = new PrintIndex();
  index.add(1, via(song(101, 90)));
  index.add(2, via(song(102, 90)));
  assert.deepEqual(index.match(via(song(103, 90))), []);
});

test('un titre ne se retrouve pas lui-même quand on l’exclut', () => {
  const a = song(7, 40);
  const index = new PrintIndex();
  index.add(5, via(a));
  assert.equal(index.match(via(a), { excludeId: 5 }).length, 0);
  assert.equal(index.match(via(a)).length, 1);
});

test('données reçues invalides : ignorées', () => {
  assert.equal(decodePacked('abc'), null);
  assert.equal(decodePacked(Buffer.from([1, 2, 3, 4]).toString('base64').padEnd(12, 'A')), null);
  assert.equal(decodePacked(null), null);
});
