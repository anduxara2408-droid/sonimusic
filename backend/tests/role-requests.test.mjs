import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRequest, checkChannel, proofCodeFor, REQUESTABLE } from '../roleRequests.js';

const YT = 'https://youtube.com/@monnom';

const ok = { id: 1, role: 'LISTENER', emailVerified: true };

test('demande de compte : seul un auditeur confirmé peut demander', () => {
  assert.ok(checkRequest({ ...ok, role: 'ARTIST' }, { role: 'ARTIST', artistName: 'Nom', accept: true, channelUrl: YT }).error);
  assert.ok(checkRequest({ ...ok, emailVerified: false }, { role: 'ARTIST', artistName: 'Nom', accept: true, channelUrl: YT }).error);
  assert.ok(checkRequest(null, {}).error);
});

test('demande de compte : type, nom et acceptation obligatoires', () => {
  assert.deepEqual(REQUESTABLE, ['ARTIST', 'BEATMAKER', 'LABEL']);
  assert.ok(checkRequest(ok, { role: 'ADMIN', artistName: 'Nom', accept: true, channelUrl: YT }).error);
  assert.ok(checkRequest(ok, { role: 'ARTIST', artistName: 'N', accept: true, channelUrl: YT }).error);
  assert.ok(checkRequest(ok, { role: 'ARTIST', artistName: 'Nom', accept: false, channelUrl: YT }).error);
  const v = checkRequest(ok, { role: 'ARTIST', artistName: ' Nom ', accept: true, community: 'Pulaar', channelUrl: YT }).value;
  assert.equal(v.artistName, 'Nom');
  assert.equal(v.community, 'Pulaar');
});

test('demande de compte : un label doit indiquer son pays, sans communauté', () => {
  assert.ok(checkRequest(ok, { role: 'LABEL', artistName: 'Mon label', accept: true, channelUrl: 'https://monlabel.com' }).error);
  const v = checkRequest(ok, { role: 'LABEL', artistName: 'Mon label', accept: true, country: 'Mauritanie', community: 'Wolof', channelUrl: 'https://monlabel.com' }).value;
  assert.equal(v.country, 'Mauritanie');
  assert.equal(v.community, null);
});

test('preuve : un artiste doit donner une vraie chaîne YouTube, pas une vidéo ni un autre site', () => {
  assert.equal(checkChannel('ARTIST', 'https://www.youtube.com/@MonNom/').key, 'youtube.com/@monnom');
  assert.equal(checkChannel('ARTIST', 'https://youtube.com/channel/UCabc123').url, 'https://youtube.com/channel/UCabc123');
  for (const bad of ['', 'youtube.com/@x', 'http://youtube.com/@x', 'https://youtube.com/watch?v=abc', 'https://youtu.be/abc', 'https://instagram.com/x', 'https://evil.com/@x']) {
    assert.ok(checkChannel('ARTIST', bad).error, bad);
  }
});

test('preuve : beatmaker et label acceptent leurs liens, la même chaîne donne la même clé', () => {
  assert.ok(checkChannel('BEATMAKER', 'https://www.beatstars.com/monnom').url);
  assert.ok(checkChannel('BEATMAKER', 'https://example.com/x').error);
  assert.ok(checkChannel('LABEL', 'https://monlabel.com/').url);
  assert.equal(checkChannel('ARTIST', 'https://m.youtube.com/@A').key, checkChannel('ARTIST', 'https://music.youtube.com/@a/').key);
});

test('preuve : le code est stable, propre à chaque compte et dépend du secret', () => {
  assert.match(proofCodeFor('s', 5), /^DM-[0-9A-F]{6}$/);
  assert.equal(proofCodeFor('s', 5), proofCodeFor('s', 5));
  assert.notEqual(proofCodeFor('s', 5), proofCodeFor('s', 6));
  assert.notEqual(proofCodeFor('s', 5), proofCodeFor('t', 5));
});
