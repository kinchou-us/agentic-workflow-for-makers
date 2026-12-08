'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createModelProvider } = require('../modelProvider');

test('OpenAI extracts text from a complete response and disables storage', async () => {
  const provider = createModelProvider('openai', 'pinned-model', {
    env: { OPENAI_API_KEY: 'fake' },
    async fetchImpl(url, options) {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      assert.equal(options.headers.Authorization, 'Bearer fake');
      assert.equal(JSON.parse(options.body).store, false);
      return { ok: true, json: async () => ({
        status: 'completed', output: [{ type: 'reasoning' }, { content: [{ type: 'output_text', text: 'answer' }] }],
        usage: { input_tokens: 10 }
      }) };
    }
  });
  assert.deepEqual(await provider.answer('prompt'), { answer: 'answer', usage: { input_tokens: 10 } });
});

test('Anthropic sends a user message and extracts text blocks', async () => {
  const provider = createModelProvider('anthropic', 'pinned-model', {
    env: { ANTHROPIC_API_KEY: 'fake' },
    async fetchImpl(url, options) {
      assert.equal(url, 'https://api.anthropic.com/v1/messages');
      assert.equal(options.headers['x-api-key'], 'fake');
      assert.deepEqual(JSON.parse(options.body).messages, [{ role: 'user', content: 'prompt' }]);
      return { ok: true, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'answer' }] }) };
    }
  });
  assert.deepEqual(await provider.answer('prompt'), { answer: 'answer', usage: null });
});

test('missing configuration, HTTP failure, and incomplete output fail explicitly', async () => {
  assert.throws(() => createModelProvider('unknown', 'model'), /Provider must be/);
  assert.throws(() => createModelProvider('openai', 'model', { env: {} }), /OPENAI_API_KEY/);
  const env = { OPENAI_API_KEY: 'fake' };
  await assert.rejects(createModelProvider('openai', 'model', {
    env, fetchImpl: async () => ({ ok: false, status: 429 })
  }).answer('prompt'), /HTTP 429/);
  await assert.rejects(createModelProvider('openai', 'model', {
    env, fetchImpl: async () => ({ ok: true, json: async () => ({ status: 'incomplete' }) })
  }).answer('prompt'), /no complete text/);
});
