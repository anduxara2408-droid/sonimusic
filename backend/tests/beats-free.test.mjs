import test from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, BEATS_SCHEMA_SQL } from '../beats.js';

test('la licence gratuite autorise YouTube et réseaux, mais pas le streaming', () => {
  assert.equal(TIERS.FREE.use.youtube, true);
  assert.equal(TIERS.FREE.use.streaming, false);
  assert.equal(TIERS.FREE.free, true);
});

test('les licences payantes autorisent le streaming ; Basic sans concert ni radio', () => {
  assert.equal(TIERS.BASIC.use.streaming, true);
  assert.equal(TIERS.BASIC.use.live, false);
  assert.equal(TIERS.PREMIUM.use.radio, true);
  assert.equal(TIERS.EXCLUSIVE.exclusive, true);
});

test('le schéma ajoute le fichier gratuit et la réponse aux invitations', () => {
  assert.match(BEATS_SCHEMA_SQL, /"freeUploadId"/);
  assert.match(BEATS_SCHEMA_SQL, /"BeatInvite" ADD COLUMN IF NOT EXISTS status/);
});

import { normalizeRights, describeLicense, defaultRights } from '../beats.js';

test('droits par défaut : Basic = Spotify oui, concerts non, 10 000 écoutes', () => {
  const d = describeLicense('BASIC', null);
  assert.equal(d.use.streaming, true);
  assert.equal(d.use.live, false);
  assert.equal(d.streams, 10000);
  assert.equal(d.clips, 1);
  assert.ok(d.terms.some((t) => t.includes('10')));
});

test('gratuit sans distribution : Spotify interdit ; gratuit avec distribution : permis', () => {
  const a = describeLicense('FREE', {});
  assert.equal(a.use.streaming, false);
  assert.ok(a.terms.some((t) => t.startsWith('Interdit : distribuer')));
  const b = describeLicense('FREE', { streaming: true });
  assert.equal(b.use.streaming, true);
  assert.ok(b.terms.some((t) => t.startsWith('Distribution autorisée')));
});

test('le beatmaker peut cocher ses droits ; les valeurs invalides sont ignorées', () => {
  const r = normalizeRights('BASIC', { streaming: false, live: true, streams: 'abc', clips: 5 });
  assert.equal(r.streaming, false);
  assert.equal(r.streams, 0);
  assert.equal(r.live, true);
  assert.equal(r.clips, 5);
  const p = normalizeRights('PREMIUM', { streams: 500000 });
  assert.equal(p.streams, 500000);
  assert.equal(normalizeRights('PREMIUM', { streams: 5 }).streams, defaultRights('PREMIUM').streams);
});

test('Illimitée et Exclusive restent sans limite ; Exclusive mentionne le retrait du beat', () => {
  assert.equal(normalizeRights('UNLIMITED', { streams: 10 }).streams, null);
  const e = describeLicense('EXCLUSIVE', { streaming: false });
  assert.equal(e.use.streaming, true);
  assert.ok(e.terms.some((t) => t.includes('retiré')));
});
