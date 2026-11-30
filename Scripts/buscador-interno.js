(() => {
  const widget = document.querySelector("#busqueda-interna");
  const toggle = widget.querySelector(".search-toggle");
  const openButton = widget.querySelector(".search-toggle-label");
  const form = widget.querySelector("form");
  const closeButton = form.querySelector(".search-close");
  const input = form.elements.q;
  const language = form.elements.lang;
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
      index = fetch(indexUrl).then(response => {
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

  function rank(entry, terms, query) {
    if (!terms.every(term => entry.terms.has(term))) return 0;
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

  function findSuggestion(entries, terms, query) {
    if (terms.length !== 2 || !terms.every(term => /^\p{L}{1,40}$/u.test(term)) ||
        entries.some(entry => entry.nameKey === query)) return null;

    let best = null;
    let bestScore = Infinity;
    const [genus, epithet] = terms;
    for (const entry of entries) {
      if (entry.nameWords.length !== 2) continue;
      const [candidateGenus, candidateEpithet] = entry.nameWords;
      let score;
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

  function snippet(entry, terms) {
    let best;
    let score = 0;
    for (const passage of entry.passages) {
      if (passage.text === entry.title) continue;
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
    const start = best.lastIndexOf(" ", Math.max(0, first.index - 55)) + 1;
    const limit = Math.max(start + 175, Math.min(last.index + last[0].length, start + 220));
    const end = best.indexOf(" ", limit);
    return (start ? "…" : "") + best.slice(start, end === -1 ? undefined : end) +
      (end === -1 ? "" : "…");
  }

  function appendDescription(parent, description, terms, binomials) {
    const tokens = [...wordMatches(description)];
    let start = 0;
    for (let index = 0; index + 1 < tokens.length; index++) {
      const genus = tokens[index];
      const epithet = tokens[index + 1];
      const genusEnd = genus.index + genus[0].length;
      if (!binomials.has(normalize(`${genus[0]} ${epithet[0]}`)) ||
          !/^\s+$/u.test(description.slice(genusEnd, epithet.index))) continue;
      appendHighlighted(parent, description.slice(start, genus.index), terms);
      const italic = document.createElement("i");
      start = epithet.index + epithet[0].length;
      appendHighlighted(italic, description.slice(genus.index, start), terms);
      parent.append(italic);
      index++;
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
    const terms = words(input.value);
    const lang = language.value;
    const query = terms.join(" ");
    suggestion.hidden = true;
    results.replaceChildren();
    if (!terms.length) {
      status.textContent = "Escribe un término para buscar.";
      return;
    }
    status.textContent = "Cargando resultados…";

    try {
      const entries = (await loadIndex()).filter(entry => entry.lang === lang);
      if (id !== request) return;
      const matches = entries.map(entry => ({entry, score: rank(entry, terms, query)}))
        .filter(match => match.score)
        .sort((a, b) => b.score - a.score ||
          Number(b.entry.url.pathname === currentPage) - Number(a.entry.url.pathname === currentPage) ||
          a.entry.title.localeCompare(b.entry.title, lang));

      status.textContent = matches.length === 0 ? "No se encontraron resultados." :
        matches.length === 1 ? "1 resultado" : `${matches.length} resultados`;

      const similar = findSuggestion(entries, terms, query);
      if (similar) {
        suggestedName = similar.name;
        alternative.querySelector("i").textContent = suggestedName;
        suggestion.hidden = false;
      }

      const binomials = new Set(entries.filter(entry => entry.nameWords.length >= 2 && entry.nameWords[1] !== "sp")
        .map(entry => entry.nameWords.slice(0, 2).join(" ")));
      for (const {entry} of matches) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = entry.url.href;
        link.lang = entry.lang;
        appendTitle(link, entry);
        item.append(link);
        const excerpt = snippet(entry, terms);
        if (excerpt) {
          const paragraph = document.createElement("p");
          paragraph.lang = entry.lang;
          appendDescription(paragraph, excerpt, terms, binomials);
          item.append(paragraph);
        }
        results.append(item);
      }
    } catch {
      if (id === request) status.textContent = "No se pudo cargar el índice. Vuelve a pulsar Buscar.";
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
