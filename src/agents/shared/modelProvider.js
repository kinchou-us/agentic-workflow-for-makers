/*
 * Adapts OpenAI and Anthropic to the bots' text-in, text-out contract.
 * The driver owns the API key and files responses for the runners.
 */
'use strict';

const PROVIDERS = {
  openai: {
    env: 'OPENAI_API_KEY',
    url: 'https://api.openai.com/v1/responses',
    // Build OpenAI authorization headers from the API key.
    headers: key => ({ Authorization: 'Bearer ' + key }),
    // Build the OpenAI request body from the model ID and prompt.
    body: (model, input) => ({ model, input, max_output_tokens: 12000, store: false }),
    // Extract text from a completed OpenAI response, or return an empty string.
    text(response) {
      if (response.status !== 'completed') return '';
      return (response.output ?? []).flatMap(item => item.content ?? [])
        .filter(part => part.type === 'output_text').map(part => part.text).join('');
    }
  },
  anthropic: {
    env: 'ANTHROPIC_API_KEY',
    url: 'https://api.anthropic.com/v1/messages',
    // Build Anthropic authorization and version headers from the API key.
    headers: key => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }),
    // Build the Anthropic request body from the model ID and prompt.
    body: (model, prompt) => ({ model, max_tokens: 12000, messages: [{ role: 'user', content: prompt }] }),
    // Extract text from an Anthropic response that ended its turn, or return an empty string.
    text(response) {
      if (response.stop_reason !== 'end_turn') return '';
      return (response.content ?? []).filter(part => part.type === 'text').map(part => part.text).join('');
    }
  }
};

/**
 * Create the text adapter for the selected model. Resolve only that provider's key.
 * @param {'openai'|'anthropic'} name - Provider to contact.
 * @param {string} model - Exact model ID recorded for the benchmark.
 * @param {object} [options] - Overrides for local tests.
 * @param {typeof fetch} [options.fetchImpl=fetch] - HTTP transport.
 * @param {NodeJS.ProcessEnv} [options.env=process.env] - Source of the provider key.
 * @returns {{name: string, model: string, answer: function(string): Promise<{answer: string, usage: object|null}>}} The configured adapter.
 * @throws {Error} If the provider is unsupported or the model or API key is missing.
 */
function createModelProvider(name, model, { fetchImpl = fetch, env = process.env } = {}) {
  if (!Object.hasOwn(PROVIDERS, name)) throw new Error('Provider must be openai or anthropic.');
  if (!model?.trim()) throw new Error('Specify the model to keep benchmark runs comparable.');
  const provider = PROVIDERS[name];
  const key = env[provider.env];
  if (!key) throw new Error('Set ' + provider.env + ' in your environment.');
  return {
    name,
    model,
    /**
     * Submit a single model call with a two-minute timeout. The driver files the
     * answer only after this method returns complete text.
     * @param {string} prompt - Contents of the parked model request.
     * @returns {Promise<{answer: string, usage: object|null}>} Text and provider-reported usage, if available.
     * @throws {Error} If the request fails, the response is invalid JSON, or no complete text is returned.
     */
    async answer(prompt) {
      const response = await fetchImpl(provider.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...provider.headers(key) },
        body: JSON.stringify(provider.body(model, prompt)),
        signal: AbortSignal.timeout(120000)
      });
      if (!response.ok) throw new Error(name + ' request failed with HTTP ' + response.status + '.');
      const data = await response.json();
      const answer = provider.text(data);
      if (!answer.trim()) throw new Error(name + ' returned no complete text answer; the call remains unanswered.');
      return { answer, usage: data.usage ?? null };
    }
  };
}

module.exports = { createModelProvider };
