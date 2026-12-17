import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRequest, checkChannel, proofCodeFor, normName, REQUESTABLE } from '../roleRequests.js';

const YT = 'https://youtube.com/@monnom';

const ok = { id: 1, role: 'LISTENER', emailVerified: true };

test('demande de compte : seul un auditeur confirmé peut demander', () => {
  assert.ok(checkRequest({ ...ok, role: 'ARTIST' }, { role: 'ARTIST', artistName: 'Nom', accept: true, channelUrl: YT, channelName: 'Nom' }).error);
  assert.ok(checkRequest({ ...ok, emailVerified: false }, { role: 'ARTIST', artistName: 'Nom', accept: true, channelUrl: YT, channelName: 'Nom' }).error);
  assert.ok(checkRequest(null, {}).error);
});

test('demande de compte : type, nom et acceptation obligatoires', () => {
  assert.deepEqual(REQUESTABLE, ['ARTIST', 'BEATMAKER', 'LABEL']);
  assert.ok(checkRequest(ok, { role: 'ADMIN', artistName: 'Nom', accept: true, channelUrl: YT, channelName: 'Nom' }).error);
  assert.ok(checkRequest(ok, { role: 'ARTIST', artistName: 'N', accept: true, channelUrl: YT, channelName: 'Nom' }).error);
  assert.ok(checkRequest(ok, { role: 'ARTIST', artistName: 'Nom', accept: false, channelUrl: YT, channelName: 'Nom' }).error);
  const v = checkRequest(ok, { role: 'ARTIST', artistName: ' Nom ', accept: true, community: 'Pulaar', channelUrl: YT, channelName: 'nom' }).value;
  assert.equal(v.artistName, 'Nom');
  assert.equal(v.community, 'Pulaar');
});

test('demande de compte : un label doit indiquer son pays, sans communauté', () => {
  assert.ok(checkRequest(ok, { role: 'LABEL', artistName: 'Mon label', accept: true, channelUrl: 'https://monlabel.com', channelName: 'Mon label', partnerName: 'Artiste', partnerUrl: 'https://youtube.com/@artiste' }, { proofCount: 1 }).error);
  const v = checkRequest(ok, { role: 'LABEL', artistName: 'Mon label', accept: true, country: 'Mauritanie', community: 'Wolof', channelUrl: 'https://instagram.com/monlabel', channelName: 'Mon Label', partnerName: 'Artiste', partnerUrl: 'https://youtube.com/@artiste' }, { proofCount: 2 }).value;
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

test('nom : le nom du compte doit être le même que celui de la chaîne (accents, majuscules et signes ignorés)', () => {
  assert.equal(normName('Xara-Motion Label'), normName('XARA MOTION  label'));
  assert.equal(normName('Éliane'), normName('eliane'));
  const body = { role: 'ARTIST', artistName: 'Xara Motion', accept: true, channelUrl: YT };
  assert.ok(checkRequest(ok, { ...body, channelName: '' }).error);
  assert.match(checkRequest(ok, { ...body, channelName: 'Xara Studio' }).error, /identique/);
  assert.ok(checkRequest(ok, { ...body, channelName: 'XARA-motion' }).value);
});

test('label : lien du site non obligatoire, mais artiste partenaire et capture obligatoires', () => {
  const body = { role: 'LABEL', artistName: 'Mon label', country: 'Mauritanie', accept: true, channelUrl: 'https://instagram.com/monlabel', channelName: 'Mon label' };
  assert.match(checkRequest(ok, body, { proofCount: 1 }).error, /artiste/);
  const full = { ...body, partnerName: 'Artiste', partnerUrl: 'https://youtube.com/@artiste' };
  assert.match(checkRequest(ok, full, { proofCount: 0 }).error, /capture/);
  assert.ok(checkRequest(ok, { ...full, partnerUrl: 'artiste' }, { proofCount: 1 }).error);
  assert.ok(checkRequest(ok, full, { proofCount: 1 }).value);
});
