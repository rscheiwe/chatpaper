export type MessageRole = 'user' | 'assistant' | 'system';

export type Platform = 'chatgpt' | 'claude' | 'gemini' | 'perplexity';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

export interface Chat {
  id: string;
  platform: Platform;
  title?: string;
  messages: ChatMessage[];
  createdAt?: number;
}
