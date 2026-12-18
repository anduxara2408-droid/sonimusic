import test from 'node:test';
import assert from 'node:assert/strict';
import { readWishes } from '../assistant.js';
import { codeFromText, frName } from '../countries.js';
import { cleanThemes } from '../themes.js';

test('assistant : lit la langue et les thèmes dans la question', () => {
  const w = readWishes('Trouve-moi des chansons soninké qui parlent d’amour et de nostalgie.');
  assert.deepEqual(w.languages, ['Soninké']);
  assert.deepEqual(w.themes.sort(), ['Amour', 'Nostalgie']);
  assert.equal(w.asks, true);
});

test('assistant : reconnaît genre, pays et ignore les questions sans souhait', () => {
  const w = readWishes('Du rap en pulaar de Mauritanie ou du Sénégal ?');
  assert.deepEqual(w.genres, ['Rap / Hip-hop']);
  assert.deepEqual(w.languages, ['Pulaar']);
  assert.deepEqual(w.countries.sort(), ['MRT', 'SEN']);
  const none = readWishes('Comment je change mon mot de passe ?');
  assert.deepEqual([none.languages, none.themes, none.genres, none.countries], [[], [], [], []]);
  assert.equal(none.asks, false);
});

test('pays : lecture du pays écrit à la main', () => {
  assert.equal(codeFromText('mauritanie'), 'MRT');
  assert.equal(codeFromText('Nouakchott, Mauritanie'), 'MRT');
  assert.equal(codeFromText('Côte d’Ivoire'), 'CIV');
  assert.equal(codeFromText('nulle part'), null);
  assert.equal(frName('GMB'), 'Gambie');
});

test('thèmes : liste fermée, 3 au maximum, sans doublon', () => {
  assert.deepEqual(cleanThemes(['Amour', 'Amour', 'Nostalgie', 'Famille', 'Mariage', 'Pirate']), ['Amour', 'Nostalgie', 'Famille']);
  assert.deepEqual(cleanThemes('Amour'), []);
});
