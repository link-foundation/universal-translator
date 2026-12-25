import type { QuestionApi } from './lookup.js';
export interface QuestionEvidence {
  text: string;
  url?: string;
  votes?: number;
  accepted?: boolean;
}
export interface QuestionTrial {
  code: string;
  meta: Record<string, unknown>;
  path: string;
}
export interface DiscoveryOptions {
  api?: QuestionApi;
  signal?: AbortSignal;
  examples?: { data: unknown; expected: unknown }[];
  verify?: (trial: QuestionTrial) => boolean | Promise<boolean>;
  evidence?: QuestionEvidence[];
  publicSearch?: string;
  fetch?: typeof globalThis.fetch;
}
export declare function discoverQuestion(
  question: string,
  to: string,
  options: DiscoveryOptions
): Promise<
  QuestionTrial & {
    attempts: {
      path: string;
      passed: boolean;
      url?: string;
      votes?: number;
      relevance?: number;
      accepted?: boolean;
      reason?: string;
    }[];
    errors: { provider: string; message: string }[];
  }
>;
