// An introspection question has an aspect and an ordinary subject expression.
export { ASPECTS as questionAspects } from './question-aspects.js';

export const questionKey = (aspect) => `question-${aspect}`;

export const answerKey = (aspect) => `answer-${aspect}`;
