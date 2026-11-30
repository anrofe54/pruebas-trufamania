(() => {
  const widget = document.querySelector("#busqueda-interna");
  if (!widget) return;
  const pageLanguage = document.documentElement.lang.toLowerCase().split("-")[0] === "en" ? "en" : "es";
  const ui = pageLanguage === "en" ? {
    search: "Search",
    close: "Close search",
    placeholder: "Search this site",
    label: "Search Trufamania",
    language: "Result language",
    suggestion: "Did you mean",
    empty: "Enter a search term.",
    loading: "Loading results…",
    noResults: "No results found.",
    count: count => count === 1 ? "1 result" : `${count} results`,
    error: "Could not load the search index. Press Search to try again."
  } : {
    search: "Buscar",
    close: "Cerrar búsqueda",
    placeholder: "Buscar en esta web",
    label: "Buscar en Trufamania",
    language: "Idioma de las fichas",
    suggestion: "¿Quisiste decir",
    empty: "Escribe un término para buscar.",
    loading: "Cargando resultados…",
    noResults: "No se encontraron resultados.",
    count: count => count === 1 ? "1 resultado" : `${count} resultados`,
    error: "No se pudo cargar el índice. Vuelve a pulsar Buscar."
  };
  widget.innerHTML = `
    <input type="checkbox" id="search-toggle" class="search-toggle" aria-hidden="true">
    <button type="button" class="search-toggle-label" aria-label="${ui.search}" title="${ui.search}"
            aria-expanded="false" aria-controls="formulario-busqueda">
      <span class="icono-lupa" aria-hidden="true"></span>
    </button>
    <form class="buscador-web" id="formulario-busqueda" role="search">
      <button type="button" class="search-close" aria-label="${ui.close}" title="${ui.close}">&#8592;</button>
      <input type="text" name="q" placeholder="${ui.placeholder}" aria-label="${ui.label}" required>
      <button type="submit" class="search-submit">${ui.search}</button>
      <div class="search-results">
        <label>${ui.language}
          <select name="lang">
            <option value="es" lang="es">Castellano</option>
            <option value="en" lang="en">English</option>
          </select>
        </label>
        <p class="search-status" role="status"></p>
        <p class="search-suggestion" hidden>${ui.suggestion}
          <button type="button"><i></i></button>?
        </p>
        <ol class="search-list"></ol>
      </div>
    </form>`;
  const toggle = widget.querySelector(".search-toggle");
  const openButton = widget.querySelector(".search-toggle-label");
  const form = widget.querySelector("form");
  const closeButton = form.querySelector(".search-close");
  const input = form.elements.q;
  const language = form.elements.lang;
  language.value = pageLanguage;
  const status = form.querySelector(".search-status");
  const suggestion = form.querySelector(".search-suggestion");
  const alternative = suggestion.querySelector("button");
  const results = form.querySelector(".search-list");
  const scriptUrl = new URL(document.currentScript.src);
  const indexUrl = new URL("indice-busqueda.json", scriptUrl);
  indexUrl.search = scriptUrl.search;
  const rootUrl = new URL("../", indexUrl);
  const currentPage = location.pathname;
  let index;
  let request = 0;
  let timer;
  let suggestedName;

  function normalize(value) {
    return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }

  function words(value) {
    return Array.from(wordMatches(value), match => normalize(match[0]));
  }

  function loadIndex() {
    if (!index) {
      index = fetch(indexUrl, {cache: "no-cache"}).then(response => {
        if (!response.ok) throw new Error("Error al cargar el índice");
        return response.json();
      }).then(entries => entries.map(entry => ({
        ...entry,
        url: new URL(entry.url, rootUrl),
        nameWords: words(entry.name),
        nameKey: words(entry.name).join(" "),
        passages: entry.text.map(text => ({text, terms: words(text)})),
        terms: new Set(words([entry.title, ...entry.text, ...entry.accessions].join(" ")))
      }))).catch(error => {
        index = undefined;
        throw error;
      });
    }
    return index;
  }

  function setOpen(open, restoreFocus = true) {
    toggle.checked = open;
    openButton.setAttribute("aria-expanded", String(open));
    if (open) {
      input.focus();
      if (input.value.trim()) search();
    } else {
      clearTimeout(timer);
      request++;
      if (restoreFocus) openButton.focus();
    }
  }

  function rank(entry, terms, query, binomial) {
    if (!terms.every(term => entry.terms.has(term))) return 0;
    if (binomial && ![entry.title, ...entry.text].some(text => findBinomial(text, query))) return 0;
    if (entry.nameKey === query) return 3;
    return terms.every(term => entry.nameWords.includes(term)) ? 2 : 1;
  }

  function editDistance(first, second) {
    let row = Array.from({length: second.length + 1}, (_, index) => index);
    for (const [index, letter] of [...first].entries()) {
      const next = [index + 1];
      for (let column = 0; column < second.length; column++) {
        next.push(Math.min(row[column + 1] + 1, next[column] + 1,
          row[column] + Number(letter !== second[column])));
      }
      row = next;
    }
    return row[second.length];
  }

  function findSuggestion(entries, terms) {
    let best = null;
    let bestScore = Infinity;
    const [genus, epithet] = terms;
    for (const entry of entries) {
      if (entry.nameWords.length !== 2) continue;
      const [candidateGenus, candidateEpithet] = entry.nameWords;
      let score;
      if (genus === candidateGenus && epithet === candidateEpithet) continue;
      if (epithet === candidateEpithet) {
        score = editDistance(genus, candidateGenus);
      } else if (genus === candidateGenus) {
        const distance = editDistance(epithet, candidateEpithet);
        if (distance > (epithet.length >= 8 ? 2 : 1)) continue;
        score = distance;
      } else {
        continue;
      }
      if (score < bestScore) {
        best = entry;
        bestScore = score;
      }
    }
    return best;
  }

  function wordMatches(text) {
    return text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu);
  }

  function* binomialPairs(text) {
    let previous;
    for (const token of wordMatches(text)) {
      if (previous && /^\s+$/u.test(text.slice(previous.index + previous[0].length, token.index))) {
        yield {
          key: normalize(`${previous[0]} ${token[0]}`),
          start: previous.index,
          end: token.index + token[0].length
        };
      }
      previous = token;
    }
  }

  function findBinomial(text, query) {
    for (const pair of binomialPairs(text)) {
      if (pair.key === query) return pair;
    }
  }

  function snippet(entry, terms, binomialQuery) {
    let best;
    let phrase;
    let score = 0;
    for (const passage of entry.passages) {
      if (passage.text === entry.title) continue;
      if (binomialQuery) {
        phrase = findBinomial(passage.text, binomialQuery);
        if (!phrase) continue;
        best = passage.text;
        break;
      }
      const matches = terms.filter(term => passage.terms.includes(term)).length;
      if (matches > score) {
        best = passage.text;
        score = matches;
      }
    }
    if (!best) return "";
    const tokens = [...wordMatches(best)];
    const first = tokens.find(token => terms.includes(normalize(token[0])));
    const last = tokens.findLast(token => terms.includes(normalize(token[0])));
    const start = best.lastIndexOf(" ", Math.max(0, (phrase?.start ?? first.index) - 55)) + 1;
    const matchEnd = phrase?.end ?? last.index + last[0].length;
    const limit = Math.max(start + 175, phrase ? matchEnd : Math.min(matchEnd, start + 220));
    const end = best.indexOf(" ", limit);
    return (start ? "…" : "") + best.slice(start, end === -1 ? undefined : end) +
      (end === -1 ? "" : "…");
  }

  function appendDescription(parent, description, terms, binomials) {
    let start = 0;
    for (const pair of binomialPairs(description)) {
      if (pair.start < start || !binomials.has(pair.key)) continue;
      appendHighlighted(parent, description.slice(start, pair.start), terms);
      const italic = document.createElement("i");
      appendHighlighted(italic, description.slice(pair.start, pair.end), terms);
      parent.append(italic);
      start = pair.end;
    }
    appendHighlighted(parent, description.slice(start), terms);
  }

  function appendHighlighted(parent, description, terms) {
    let start = 0;
    for (const match of wordMatches(description)) {
      if (!terms.includes(normalize(match[0]))) continue;
      parent.append(description.slice(start, match.index));
      const highlight = document.createElement("strong");
      highlight.textContent = match[0];
      parent.append(highlight);
      start = match.index + match[0].length;
    }
    parent.append(description.slice(start));
  }

  function appendTitle(link, entry) {
    if (!entry.titleParts) {
      const name = document.createElement("i");
      if (entry.name && entry.title.startsWith(entry.name)) {
        name.textContent = entry.name;
        link.append(name, entry.title.slice(entry.name.length));
      } else {
        link.textContent = entry.title;
      }
      return;
    }
    for (const [text, italic] of entry.titleParts) {
      if (italic) {
        const name = document.createElement("i");
        name.textContent = text;
        link.append(name);
      } else {
        link.append(text);
      }
    }
  }

  async function search() {
    clearTimeout(timer);
    const id = ++request;
    const value = input.value.trim();
    const terms = words(value);
    const lang = language.value;
    const query = terms.join(" ");
    suggestion.hidden = true;
    results.replaceChildren();
    if (!terms.length) {
      status.textContent = ui.empty;
      return;
    }
    status.textContent = ui.loading;

    try {
      const allEntries = await loadIndex();
      if (id !== request) return;
      const entries = allEntries.filter(entry => entry.lang === lang);
      const binomials = new Set(allEntries.filter(entry => entry.nameWords.length >= 2 && entry.nameWords[1] !== "sp")
        .map(entry => entry.nameWords.slice(0, 2).join(" ")));
      const looksBinomial = /^\p{L}[\p{L}\p{M}]{0,39}\s+\p{L}[\p{L}\p{M}]{0,39}$/u.test(value);
      const binomial = looksBinomial && (binomials.has(query) ||
        findSuggestion(allEntries, terms));
      const matches = entries.map(entry => ({entry, score: rank(entry, terms, query, binomial)}))
        .filter(match => match.score)
        .sort((a, b) => b.score - a.score ||
          Number(b.entry.url.pathname === currentPage) - Number(a.entry.url.pathname === currentPage) ||
          a.entry.title.localeCompare(b.entry.title, lang));

      status.textContent = matches.length ? ui.count(matches.length) : ui.noResults;

      const similar = binomial && !matches.length && findSuggestion(entries, terms);
      if (similar) {
        suggestedName = similar.name;
        alternative.querySelector("i").textContent = suggestedName;
        suggestion.hidden = false;
      }

      for (const {entry} of matches) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = entry.url.href;
        link.lang = entry.lang;
        appendTitle(link, entry);
        item.append(link);
        const excerpt = snippet(entry, terms, binomial ? query : null);
        if (excerpt) {
          const paragraph = document.createElement("p");
          paragraph.lang = entry.lang;
          appendDescription(paragraph, excerpt, terms, binomials);
          item.append(paragraph);
        }
        results.append(item);
      }
    } catch {
      if (id === request) status.textContent = ui.error;
    }
  }

  openButton.addEventListener("click", () => setOpen(!toggle.checked));
  closeButton.addEventListener("click", () => setOpen(false));
  form.addEventListener("submit", event => {
    event.preventDefault();
    search();
  });
  input.addEventListener("input", event => {
    clearTimeout(timer);
    request++;
    results.replaceChildren();
    suggestion.hidden = true;
    status.textContent = "";
    if (!event.isComposing && input.value.trim()) timer = setTimeout(search, 250);
  });
  alternative.addEventListener("click", () => {
    input.value = suggestedName;
    input.focus();
    search();
  });
  language.addEventListener("change", () => {
    if (input.value.trim()) search();
  });
  results.addEventListener("click", event => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("click", event => {
    if (toggle.checked && !widget.contains(event.target)) {
      setOpen(false, widget.contains(document.activeElement));
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && toggle.checked) {
      event.preventDefault();
      setOpen(false);
    }
  });
  widget.hidden = false;
})();
