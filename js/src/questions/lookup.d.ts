export type QuestionApi =
  | 'auto'
  | 'model'
  | 'program'
  | 'os'
  | 'driver'
  | 'bios'
  | 'web';
export interface QuestionOptions {
  from?: string;
  api?: QuestionApi;
  /** A validated binding for application-specific wording. */
  path?: string;
}
export declare function translateQuestion(
  question: string,
  to: string,
  options?: QuestionOptions
): string;
