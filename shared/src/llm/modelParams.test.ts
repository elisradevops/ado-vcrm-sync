// Request parameters per production model family (F-2). The families and
// their rules come from req2ado's capability table, proven on the production
// route (req2ado/orchestrator/src/modules/llm/model-capabilities.ts).
import { describe, expect, it } from 'vitest';
import { modelFamily, requestParams } from './modelParams';

describe('requestParams', () => {
  it('Claude 4 and 5: max_tokens, temperature 1', () => {
    expect(requestParams('claude-opus-5-5', 200)).toEqual({ max_tokens: 200, temperature: 1 });
    expect(modelFamily('claude-sonnet-4-6')).toBe('claude-4-and-5');
  });
  it('GPT-5 reasoning models: max_completion_tokens, temperature 1', () => {
    expect(requestParams('OpenAI/gpt-5.6-terra', 200)).toEqual({ max_completion_tokens: 200, temperature: 1 });
    expect(requestParams('OpenAI/gpt-5.4', 200)).toEqual({ max_completion_tokens: 200, temperature: 1 });
  });
  it('gpt-chat-latest: no token parameter, temperature 1', () => {
    expect(requestParams('OpenAI/gpt-chat-latest', 200)).toEqual({ temperature: 1 });
  });
  it('gpt-N-chat aliases: no token parameter, any temperature', () => {
    expect(requestParams('OpenAI/gpt-5.1-chat', 200)).toEqual({});
  });
  it('gpt-oss: max_completion_tokens', () => {
    expect(requestParams('OpenAI/gpt-oss-120b', 200)).toEqual({ max_completion_tokens: 200 });
  });
  it('an unknown model gets plain max_tokens and no temperature', () => {
    expect(requestParams('llama3.1:8b', 200)).toEqual({ max_tokens: 200 });
    expect(modelFamily('llama3.1:8b')).toBe('unknown');
  });
});
