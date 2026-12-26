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
