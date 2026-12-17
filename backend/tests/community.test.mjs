import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCommunity, COMMUNITIES } from '../community.js';

test('communauté : seules les valeurs de la liste sont acceptées, le reste reste vide', () => {
  for (const c of COMMUNITIES) assert.equal(cleanCommunity(c), c);
  assert.equal(cleanCommunity(' Soninké '), 'Soninké');
  for (const bad of ['', null, undefined, 'soninké', 'Inconnue', '<b>x</b>', 42]) assert.equal(cleanCommunity(bad), null, String(bad));
});
