import test from 'node:test';
import assert from 'node:assert/strict';
import { featuresFor, FEATURES_BY_ROLE } from '../program.js';

test('un auditeur ne voit ni publication, ni vente de beats, ni versements', () => {
  const f = Object.keys(featuresFor('LISTENER'));
  assert.deepEqual(f.sort(), ['COMMENT', 'FOLLOW', 'MESSAGES']);
});

test('chaque type de compte a ses propres fonctions', () => {
  assert.ok(featuresFor('ARTIST').PUBLISH && !featuresFor('ARTIST').BEATS);
  assert.ok(featuresFor('BEATMAKER').BEATS && !featuresFor('BEATMAKER').PUBLISH);
  assert.ok(featuresFor('LABEL').PUBLISH && featuresFor('LABEL').PAYOUTS);
  assert.deepEqual(featuresFor('ADMIN'), {});
  for (const keys of Object.values(FEATURES_BY_ROLE)) assert.ok(keys.length > 0);
});
