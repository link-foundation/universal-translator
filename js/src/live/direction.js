// The options a translation is asked with: only those chosen.
export function languageOptions(state) {
  const options = {};
  for (const key of [
    'commentFrom',
    'commentLanguage',
    'identifierFrom',
    'identifierLanguage',
  ]) {
    if (state[key]) {
      options[key] = state[key];
    }
  }
  return options;
}

// After a swap the source is the old translation: what was chosen for the
// translation is now said of the source, and the other way round.
export function swappedLanguages(state) {
  return {
    commentFrom: state.commentLanguage ?? '',
    commentLanguage: state.commentFrom ?? '',
    identifierFrom: state.identifierLanguage ?? '',
    identifierLanguage: state.identifierFrom ?? '',
  };
}

// The pickers stay in visual order even when the right pane is edited.
export function direction({ from, to, reverse, autoLanguage, ...languages }) {
  const left = from === 'auto' && reverse ? autoLanguage : from;
  return {
    from: reverse ? to : left,
    to: reverse ? left : to,
    ...languageOptions(reverse ? swappedLanguages(languages) : languages),
  };
}
