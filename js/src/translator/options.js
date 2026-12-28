import { naturalLanguage } from '../natural/catalog.js';

// A comment or identifier language that does not exist is a wrong option,
// not a part of the text that could not be read. A translator of one's own
// may know more.
export function checkCommentLanguages({
  commentLanguage,
  commentFrom,
  identifierLanguage,
  identifierFrom,
  translateComment,
}) {
  if (translateComment) {
    return;
  }
  for (const id of [
    commentLanguage,
    commentFrom,
    identifierLanguage,
    identifierFrom,
  ]) {
    if (id) {
      naturalLanguage(id);
    }
  }
}
