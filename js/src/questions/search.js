// Fixed public endpoints, no forwarded request credentials or source code.
// The search terms must be chosen by the caller, independently of the prompt.
const resultLimit = 5;
const byteLimit = 512 * 1024;

async function responseJson(fetcher, endpoint, parameters) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(parameters);
  const response = await fetcher(url.href, {
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const decoder = new globalThis.TextDecoder();
  let text = '';
  let bytes = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      bytes += value.byteLength;
      if (bytes > byteLimit) {
        throw new Error('Search result too large');
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    await reader.cancel();
  }
}

async function github(fetcher, terms) {
  const data = await responseJson(
    fetcher,
    'https://api.github.com/search/issues',
    {
      q: `${terms} is:issue in:title,body`,
      per_page: resultLimit,
    }
  );
  return data.items.map((item) => ({
    url: item.html_url,
    text: [item.title, item.body].join(' '),
    votes: item.reactions?.['+1'] ?? 0,
  }));
}

async function stackOverflow(fetcher, terms) {
  const base = 'https://api.stackexchange.com/2.3/';
  const query = {
    site: 'stackoverflow',
    pagesize: resultLimit,
    sort: 'votes',
    order: 'desc',
  };
  const data = await responseJson(fetcher, `${base}search/advanced`, {
    ...query,
    q: terms,
    answers: 1,
  });
  if (data.backoff || data.quota_remaining === 0) {
    throw new Error('Stack Exchange backoff requested');
  }
  const ids = data.items
    .slice(0, resultLimit)
    .map((item) => item.question_id)
    .filter(Number.isSafeInteger);
  if (!ids.length) {
    return [];
  }
  const answers = await responseJson(
    fetcher,
    `${base}questions/${ids.join(';')}/answers`,
    { ...query, filter: 'withbody' }
  );
  return answers.items.map((item) => ({
    url: `https://stackoverflow.com/a/${item.answer_id}`,
    text: item.body,
    votes: item.score,
    accepted: item.is_accepted,
  }));
}

async function registry(fetcher, terms) {
  const data = await responseJson(
    fetcher,
    'https://registry.npmjs.org/-/v1/search',
    { text: terms, size: resultLimit }
  );
  return data.objects.map(({ package: item }) => ({
    url: item.links.npm,
    text: [item.name, item.description].join(' '),
  }));
}

export async function searchPublic(terms, fetcher = globalThis.fetch, signal) {
  if (
    typeof terms !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9. #+-]{0,119}$/u.test(terms)
  ) {
    throw new Error('Expected short public search terms');
  }
  signal?.throwIfAborted();
  const request = signal
    ? (url, options) =>
        fetcher(url, {
          ...options,
          signal: AbortSignal.any([options.signal, signal]),
        })
    : fetcher;
  const providers = { github, stackOverflow, registry };
  const results = await Promise.allSettled(
    Object.values(providers).map((search) => search(request, terms))
  );
  const evidence = [];
  const errors = [];
  for (const [index, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      evidence.push(...result.value.slice(0, resultLimit));
    } else {
      errors.push({
        provider: Object.keys(providers)[index],
        message: result.reason.message,
      });
    }
  }
  return { evidence, errors };
}
