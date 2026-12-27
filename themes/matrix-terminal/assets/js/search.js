// The terminal can browse the catalogue without loading Hugo's search module.
const {index: catalogURL, search: clientURL} = document.body.dataset;
async function readJSON(url) {
  const response = await fetch(url, {mode:'same-origin', cache:'no-cache'});
  if (!response.ok) throw Error(labels.failed);
  return response.json();
}
function lazy(load) {
  let pending;
  return () => pending ??= load().catch(error => {
    pending = undefined;
    throw error;
  });
}
const catalog = lazy(() => readJSON(catalogURL));
const symbols = lazy(async () => readJSON((await catalog()).symbols));
const engine = lazy(async () => {
  const {createSearch} = await import(clientURL);
  const search = createSearch();
  await search.init();
  return search;
});

function fold(text) {
  return text.normalize('NFC').toLowerCase().replace(/\s+/gu,' ').trim();
}
// Keep this grammar aligned with the symbol table in home.json. Hugo's
// tokenizer otherwise treats C++ as a prefix search for the letter c.
const symbol = /^(?:[\p{L}\p{N}_]+\+\+[\p{L}\p{N}_]*|[\p{L}\p{N}_]+(?:::[\p{L}\p{N}_]+)+|--?[\p{L}\p{N}_-]+=[\p{L}\p{N}_-]+)$/u;
function containsTerm(text, term) {
  let at = text.indexOf(term);
  while (at !== -1) {
    const end = at + term.length;
    if (!/[\p{L}\p{N}_]/u.test(text.charAt(at-1)) &&
        !/[\p{L}\p{N}_+]/u.test(text.charAt(end))) return true;
    at = text.indexOf(term,at+1);
  }
  return false;
}

async function ranked(input, grep = false) {
  const query = fold(input);
  if (!query) return [];
  const [data, search] = await Promise.all([catalog(),engine()]);
  const articles = data.files.filter(file => file.body);
  const terms = grep ? [query] : [...query.matchAll(/"([^"]+)"|([^"\s]+)/gu)].map(m => m[1] || m[2]);
  if (!terms.length) return [];

  // Use native weighted full-text ranking and positional phrase matching.
  // Verify literals locally, since stemming and typo tolerance are lossy.
  const literals = grep ? terms : terms.filter(t => /[^\p{L}\p{N}\p{M}\u200c]/u.test(t) || query.includes('"'+t+'"'));
  const {results} = await search.search(query,{limit:data.files.length});
  const scores = new Map(results.map(hit => [hit.pageUrl,hit.score]));
  const table = literals.some(t => symbol.test(t)) ? await symbols() : null;
  const hits = [];
  for (const file of articles) {
    const score = scores.get(file.url);
    if (score === undefined && (literals.length !== terms.length || !literals.length)) continue;
    const metadata = [file.title,...file.tags,file.summary].map(fold);
    let valid = true, body;
    for (const term of literals) {
      const technical = symbol.test(term);
      const matches = text => technical ? containsTerm(text,term) : text.includes(term);
      if (!grep && metadata.some(matches)) continue;
      if (technical) {
        if (table[file.path]?.includes(term)) continue;
      } else if (score !== undefined || !search.tokenize(term).length) {
        // Only fetch candidate texts for phrases or other punctuation.
        body ??= await readJSON(file.body);
        if (matches(fold(body.text)) || (!grep && matches(fold(body.summary)))) continue;
      }
      valid = false;
      break;
    }
    if (valid) hits.push({file,score:score || 0});
  }
  return hits.sort((a,b) => b.score-a.score).map(hit => hit.file);
}

const searchForm = byId('search');
if (searchForm) {
  searchForm.hidden = false;
  const status = searchForm.querySelector('p');
  const list = searchForm.querySelector('ol');
  let generation = 0;
  searchForm.onsubmit = async event => {
    event.preventDefault();
    const current = ++generation;
    list.replaceChildren();
    const query = byId('query').value.trim();
    if (!query) { status.textContent = labels.empty; return; }
    status.textContent = labels.loading;
    try {
      const hits = await ranked(query);
      if (generation !== current) return;
      status.textContent = hits.length || labels.empty;
      for (const file of hits) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = file.url;
        link.textContent = file.title;
        row.append(link, document.createElement('br'), file.date + ' · ' + file.summary);
        list.append(row);
      }
    } catch { if (generation === current) status.textContent = labels.failed; }
  };
}
