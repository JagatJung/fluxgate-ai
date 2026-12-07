import type { ChatCompletionRequest } from '@fluxgate/shared';

export function estimatePromptTokens(messages: ChatCompletionRequest['messages']): number {
  let chars = 0;
  for (const msg of messages) {
    chars += msg.role.length;
    chars += msg.content?.length ?? 0;
    chars += msg.name?.length ?? 0;
  }
  return Math.max(1, Math.ceil(chars / 4) + messages.length * 4 + 3);
}

export function estimateTextTokens(text: string): number {
  if (text.length === 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateRequestTokensForLimit(req: ChatCompletionRequest): number {
  const promptTokens = estimatePromptTokens(req.messages);
  const completionAllowance = req.max_tokens !== undefined ? Math.min(req.max_tokens, 4096) : 16;
  return promptTokens + completionAllowance;
}
