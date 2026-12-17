import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPhone } from '../phone.js';

test('numéro : champ vide accepté, format international pour les pays proposés', () => {
  assert.equal(cleanPhone('MR', '', true).value, null);
  assert.deepEqual(cleanPhone('MR', '36 12 34 56', true).value, { phone: '+22236123456', phoneCountry: 'MR', phoneContactOk: true });
  assert.equal(cleanPhone('SN', '77 123 45 67', false).value.phone, '+221771234567');
  assert.equal(cleanPhone('FR', '06 12 34 56 78', true).value.phone, '+33612345678');
  assert.equal(cleanPhone('US', '(415) 555-2671', true).value.phone, '+14155552671');
});

test('numéro : longueur fausse, lettres, pays inconnu refusés', () => {
  assert.ok(cleanPhone('MR', '123', true).error);
  assert.ok(cleanPhone('ML', '12ab5678', true).error);
  assert.ok(cleanPhone('XX', '12345678', true).error);
  assert.ok(cleanPhone('', '12345678', true).error);
});

test('numéro : autre pays avec indicatif, consentement faux par défaut', () => {
  assert.equal(cleanPhone('OTHER', '+34 612 345 678', true).value.phone, '+34612345678');
  assert.ok(cleanPhone('OTHER', '612345678', true).error);
  assert.equal(cleanPhone('MR', '36123456', undefined).value.phoneContactOk, false);
});
