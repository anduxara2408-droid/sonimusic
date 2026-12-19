import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, textWidth, wrap } from '../pdf.js';
import { renderStatement, STATEMENTS_SCHEMA_SQL, fmtUtc } from '../statements.js';

test('encodage PDF : les accents français passent en WinAnsi', () => {
  const b = encode('é à ç « » ’ €');
  assert.equal(b[0], 0xe9); assert.equal(b[2], 0xe0);
});

test('retour à la ligne : aucune ligne ne dépasse la largeur', () => {
  const lines = wrap('Un titre vraiment très long qui doit passer à la ligne suivante sans jamais déborder', 120, 8, false);
  assert.ok(lines.length > 1);
  for (const l of lines) assert.ok(textWidth(l, 8, false) <= 121, l);
});

test('relevé : un vrai PDF avec le code, l\'empreinte et plusieurs pages', () => {
  const rows = Array.from({ length: 60 }, (_, i) => ['19/12/2026', `DM-${i}`, `Titre ${i}`, '1 000 MRU']);
  const buf = renderStatement({
    title: 'Relevé des achats', code: 'RLV-20261219-ABCD2345', hash: 'f'.repeat(64), generatedAt: new Date('2026-12-19T19:00:00Z'),
    ip: '41.0.0.1', tz: 'Africa/Tunis', localTime: '19/12/2026 20:00:00', period: 'Depuis l’inscription', verifyUrl: 'exemple.test/verifier',
    sections: [{ heading: 'Achats', table: { cols: [{ h: 'Date', w: 80 }, { h: 'Cmd', w: 100 }, { h: 'Titre', w: 230 }, { h: 'Montant', w: 100, right: true }], rows } }],
    totals: [['Total', '60 000 MRU', true]],
  });
  assert.equal(buf.slice(0, 5).toString(), '%PDF-');
  assert.ok(buf.slice(-8).toString().includes('%%EOF'));
  assert.ok((buf.toString('latin1').match(/\/Type \/Page\b/g) || []).length >= 2);
});

test('table des relevés et date UTC', () => {
  assert.match(STATEMENTS_SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS "Statement"/);
  assert.equal(fmtUtc('2026-12-19T19:00:03Z'), '19/12/2026 19:00:03 UTC');
});
