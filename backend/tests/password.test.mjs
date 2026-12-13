import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem } from '../password.js';
import { passwordProblem as front } from '../../frontend/src/lib/password.js';

test('mot de passe solide : refus des mots de passe faibles', () => {
  for (const p of ['court1A', 'motdepassetrèslong', 'MOTDEPASSE12345', 'abcdefghij', 'Password1234', 'Sonimusic2026', 'AAAAAAAAAAAA', 'a'.repeat(80) + 'A1']) {
    assert.ok(passwordProblem(p), p);
  }
});
test('mot de passe solide : acceptation d’un bon mot de passe', () => {
  for (const p of ['Tr0ubadour-Soleil', 'Zebre4Lune9Fleuve', 'jUsteUnBonMdp7']) assert.equal(passwordProblem(p), null, p);
});
test('mot de passe solide : même règle côté site et côté serveur', () => {
  for (const p of ['court1A', 'Zebre4Lune9Fleuve', 'Password1234', 'abcdefghij12']) assert.equal(front(p), passwordProblem(p), p);
});
