import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWLEDGE, PLATFORM } from '../assistant.js';

test('assistant : la consigne ne nomme aucune technologie ni société d\'IA', () => {
  const text = `${KNOWLEDGE}\n${PLATFORM}`;
  assert.doesNotMatch(text, /claude|anthropic|gemini|groq|llama|openai|chatgpt|mistral/i);
});

test('assistant : il ne révèle pas sa technologie mais ne se fait jamais passer pour un humain', () => {
  assert.match(KNOWLEDGE, /ne révèle jamais et ne nomme jamais le modèle/);
  assert.match(KNOWLEDGE, /ne prétends jamais être un humain/);
});
