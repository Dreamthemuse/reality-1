// Проверки Telegram-webhook. Запуск: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { createHandler } from '../api/telegram.js';

const SECRET = 's'.repeat(40), OWNER = 4242;
const env = { TELEGRAM_BOT_TOKEN: '1:' + 'a'.repeat(30), AI_GATEWAY_API_KEY: 'k', AI_GATEWAY_MODEL: 'p/m',
  TELEGRAM_WEBHOOK_SECRET: SECRET, TELEGRAM_OWNER_ID: String(OWNER) };

async function run(headers, body) {
  const calls = [], jobs = [];
  const request = async (url) => { calls.push(url); return { ok: true, json: async () => ({ ok: true, choices: [{ message: { content: 'x' } }] }) }; };
  const h = createHandler({ env, request, defer: (p) => jobs.push(p) });
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json() { return this; } };
  h({ method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body }, res);
  await Promise.all(jobs);
  return { code: res.code, calls };
}

test('no outbound call unless secret matches and the owner writes in a private chat', async () => {
  const id = fc.oneof(fc.constant(OWNER), fc.constant(String(OWNER)), fc.integer());
  await fc.assert(fc.asyncProperty(
    fc.oneof(fc.constant(SECRET), fc.string(), fc.constant(undefined)),
    id, id, fc.constantFrom('private', 'group', 'channel'), fc.boolean(), fc.string(),
    async (secret, chat, from, type, bot, text) => {
      const { calls } = await run({ 'x-telegram-bot-api-secret-token': secret },
        { update_id: 1, message: { chat: { id: chat, type }, from: { id: from, is_bot: bot }, text } });
      if (calls.length) assert.ok(secret === SECRET && chat === OWNER && from === OWNER && type === 'private' && !bot);
    }), { numRuns: 20000, seed: 1052 });
});

test('/capcut requests a valid URL', async () => {
  const real = globalThis.fetch; let url;
  globalThis.fetch = async (u) => { url = u; return { ok: false, status: 0 }; };
  try {
    await run({ 'x-telegram-bot-api-secret-token': SECRET },
      { update_id: 1, message: { chat: { id: OWNER, type: 'private' }, from: { id: OWNER }, text: '/capcut' } });
  } finally { globalThis.fetch = real; }
  assert.equal(new URL(url).hostname.endsWith('githubusercontent.com'), true, 'requested ' + url);
});
