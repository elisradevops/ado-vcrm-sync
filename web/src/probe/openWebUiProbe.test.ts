// Probe check 4 sends each model family the parameters it accepts (F-2).
import { describe, expect, it } from 'vitest';
import { runOpenWebUiProbe } from './relayProbes';

describe('runOpenWebUiProbe', () => {
  it('uses max_completion_tokens for GPT-5 and max_tokens for Claude, temperature 1 for both', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      if (url.endsWith('/llm/models')) return new Response(JSON.stringify({ data: [] }), { status: 200 });
      bodies.push(JSON.parse(String(init!.body)));
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"answer":"ok"}' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const out = await runOpenWebUiProbe({ relayUrl: 'https://relay', userKey: 'k', models: ['claude-opus-5-5', 'OpenAI/gpt-5.6-terra'], fetchFn });
    expect(bodies[0]).toMatchObject({ model: 'claude-opus-5-5', max_tokens: 200, temperature: 1 });
    expect(bodies[0]).not.toHaveProperty('max_completion_tokens');
    expect(bodies[1]).toMatchObject({ model: 'OpenAI/gpt-5.6-terra', max_completion_tokens: 200, temperature: 1 });
    expect(bodies[1]).not.toHaveProperty('max_tokens');
    expect(out.verdict).toBe('works');
  });
});
