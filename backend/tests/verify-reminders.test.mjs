import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyReminderTpl, verifyNudgeTpl } from '../emails.js';

const url = 'https://sonimusic.online/verify?token=abc&email=a%40b.c';
const inHtml = url.replace(/&/g, '&amp;'); // l'adresse est échappée dans le HTML

test('rappel de 60 secondes : lien, nom et ton doux', () => {
  const m = verifyReminderTpl({ name: 'Awa', role: 'ARTIST', url });
  assert.match(m.subject, /DANBE MUSIC/);
  assert.ok(m.html.includes('Awa') && m.html.includes(inHtml));
});

test('relance de 3 jours : nouveautés échappées, lien et désinscription', () => {
  const items = [{ title: '<b>Titre</b>', artist: 'Moi', cover: null, url: 'x' }];
  const m = verifyNudgeTpl({ name: 'Awa', to: 'a@b.c', url, items, unsubscribeUrl: 'https://api/unsub' });
  assert.ok(m.html.includes(inHtml) && m.html.includes('https://api/unsub'));
  assert.ok(!m.html.includes('<b>Titre</b>'), 'le titre doit être échappé');
  const empty = verifyNudgeTpl({ name: 'Awa', to: 'a@b.c', url, items: [] });
  assert.match(empty.subject, /t’attend/);
});
