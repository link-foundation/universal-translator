export type QuestionApi =
  'auto' | 'model' | 'program' | 'os' | 'driver' | 'bios' | 'web';

export interface QuestionOptions {
  from?: string;
  api?: QuestionApi;
  /**
   * Bind custom wording to 2–8 dot-separated identifiers, e.g. account.owner.name.
   * Each is an ASCII letter plus up to 63 ASCII letters/digits. Dots always
   * traverse objects. Array indices and literal dots inside keys are unsupported.
   */
  path?: string;
}

export declare function translateQuestion(
  question: string,
  to: string,
  options?: QuestionOptions
): string;
