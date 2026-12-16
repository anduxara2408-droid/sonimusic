import test from 'node:test';
import assert from 'node:assert/strict';
import { gateView } from '../../frontend/src/lib/launchGate.js';

const base = { gate: true, loading: false, isAuthenticated: false, role: undefined, pathname: '/' };

test('page d’attente : désactivée, tout est ouvert', () => {
  assert.equal(gateView({ ...base, gate: false, pathname: '/discover' }), 'open');
});
test('page d’attente : état inconnu, on attend', () => {
  assert.equal(gateView({ ...base, gate: null }), 'wait');
});
test('page d’attente : un visiteur voit accueil, inscription, connexion', () => {
  for (const p of ['/', '/register', '/login', '/forgot-password', '/cgu']) assert.equal(gateView({ ...base, pathname: p }), 'open', p);
});
test('page d’attente : un visiteur ne voit rien d’autre', () => {
  for (const p of ['/discover', '/radio', '/song/3', '/boutique', '/admin']) assert.equal(gateView({ ...base, pathname: p }), 'soon', p);
});
test('page d’attente : un auditeur connecté est retenu, un créateur passe', () => {
  assert.equal(gateView({ ...base, isAuthenticated: true, role: 'LISTENER' }), 'soon');
  for (const role of ['ARTIST', 'BEATMAKER', 'LABEL', 'ADMIN']) assert.equal(gateView({ ...base, isAuthenticated: true, role, pathname: '/radio' }), 'open', role);
});

test('quand les créateurs sont refusés, seul l’admin entre', () => {
  const base = { gate: true, loading: false, isAuthenticated: true, pathname: '/radio', creators: false };
  for (const role of ['ARTIST', 'BEATMAKER', 'LABEL', 'LISTENER']) assert.equal(gateView({ ...base, role }), 'soon', role);
  assert.equal(gateView({ ...base, role: 'ADMIN' }), 'open');
});
