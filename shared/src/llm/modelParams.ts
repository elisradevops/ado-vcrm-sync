// Request parameters each production model family accepts (F-2). Ported, not
// re-researched, from req2ado's capability table, which was proven on the
// production route: req2ado/orchestrator/src/modules/llm/model-capabilities.ts
// (families, match patterns, tokenParam, temperature). Only what a request
// needs is ported; req2ado's negotiation and limits stay there until P2.

export type ModelFamily = 'claude-4-and-5' | 'gpt-5-reasoning' | 'gpt-chat-latest' | 'gpt-chat-alias' | 'gpt-oss' | 'unknown';

interface FamilyRule {
  family: ModelFamily;
  match: RegExp;
  tokenParam: 'max_tokens' | 'max_completion_tokens' | 'none';
  temperature?: number;
}

const FAMILIES: FamilyRule[] = [
  { family: 'claude-4-and-5', match: /(^|\/)claude-(opus|sonnet|haiku|fable|mythos)-\d/i, tokenParam: 'max_tokens', temperature: 1 },
  { family: 'gpt-5-reasoning', match: /^(?:.*\/)?gpt-[56](?:\.\d+)?(?!-chat)(?:-.*)?$/i, tokenParam: 'max_completion_tokens', temperature: 1 },
  { family: 'gpt-chat-latest', match: /(^|\/)gpt-chat-latest$/i, tokenParam: 'none', temperature: 1 },
  { family: 'gpt-chat-alias', match: /(^|\/)gpt-\d+(\.\d+)?-chat/i, tokenParam: 'none' },
  { family: 'gpt-oss', match: /(^|\/)gpt-oss/i, tokenParam: 'max_completion_tokens' },
];

const ruleFor = (model: string) => FAMILIES.find((f) => f.match.test(model));

export function modelFamily(model: string): ModelFamily {
  return ruleFor(model)?.family ?? 'unknown';
}

/** The token limit and temperature fields to put in a chat request for this model. */
export function requestParams(model: string, maxOutputTokens: number): Record<string, number> {
  const rule = ruleFor(model);
  if (!rule) return { max_tokens: maxOutputTokens };
  return {
    ...(rule.tokenParam === 'none' ? {} : { [rule.tokenParam]: maxOutputTokens }),
    ...(rule.temperature === undefined ? {} : { temperature: rule.temperature }),
  };
}
