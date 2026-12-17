import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRequest, REQUESTABLE } from '../roleRequests.js';

const ok = { id: 1, role: 'LISTENER', emailVerified: true };

test('demande de compte : seul un auditeur confirmé peut demander', () => {
  assert.ok(checkRequest({ ...ok, role: 'ARTIST' }, { role: 'ARTIST', artistName: 'Nom', accept: true }).error);
  assert.ok(checkRequest({ ...ok, emailVerified: false }, { role: 'ARTIST', artistName: 'Nom', accept: true }).error);
  assert.ok(checkRequest(null, {}).error);
});

test('demande de compte : type, nom et acceptation obligatoires', () => {
  assert.deepEqual(REQUESTABLE, ['ARTIST', 'BEATMAKER', 'LABEL']);
  assert.ok(checkRequest(ok, { role: 'ADMIN', artistName: 'Nom', accept: true }).error);
  assert.ok(checkRequest(ok, { role: 'ARTIST', artistName: 'N', accept: true }).error);
  assert.ok(checkRequest(ok, { role: 'ARTIST', artistName: 'Nom', accept: false }).error);
  const v = checkRequest(ok, { role: 'ARTIST', artistName: ' Nom ', accept: true, community: 'Pulaar' }).value;
  assert.equal(v.artistName, 'Nom');
  assert.equal(v.community, 'Pulaar');
});

test('demande de compte : un label doit indiquer son pays, sans communauté', () => {
  assert.ok(checkRequest(ok, { role: 'LABEL', artistName: 'Mon label', accept: true }).error);
  const v = checkRequest(ok, { role: 'LABEL', artistName: 'Mon label', accept: true, country: 'Mauritanie', community: 'Wolof' }).value;
  assert.equal(v.country, 'Mauritanie');
  assert.equal(v.community, null);
});
