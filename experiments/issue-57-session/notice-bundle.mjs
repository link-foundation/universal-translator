// Preserve exact bytes (including an absent final newline) while sharing
// repeated notices among grammar sources. Labels identify provenance in the
// catalog and native registry. They are never used as filesystem paths.
const header =
  'Third-party notices for the Universal Translator grammar sources\n';
const separator = '\n===== ';

export function readNotices(text) {
  const [title, ...sections] = text.split(separator);
  if (title !== header) {
    throw new Error('Unknown grammar notice header');
  }
  const notices = new Map();
  for (const section of sections) {
    const end = section.indexOf(' =====\n');
    if (end < 1) {
      throw new Error('Invalid grammar notice');
    }
    const notice = section.slice(end + ' =====\n'.length);
    for (const id of section.slice(0, end).split(', ')) {
      if (!id || !notice || notices.has(id)) {
        throw new Error(`Invalid or duplicate notice for ${id}`);
      }
      notices.set(id, notice);
    }
  }
  return notices;
}

export function renderNotices(notices) {
  const groups = new Map();
  for (const id of [...notices.keys()].sort()) {
    const notice = notices.get(id);
    if (!groups.has(notice)) {
      groups.set(notice, []);
    }
    groups.get(notice).push(id);
  }
  return (
    header +
    [...groups]
      .map(([notice, ids]) => `${separator}${ids.join(', ')} =====\n${notice}`)
      .join('')
  );
}
