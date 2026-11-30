(() => {
  const widget = document.querySelector("#busqueda-interna");
  const toggle = widget.querySelector(".search-toggle");
  const openButton = widget.querySelector(".search-toggle-label");
  const form = widget.querySelector("form");
  const closeButton = form.querySelector(".search-close");
  const input = form.elements.q;
  const language = form.elements.lang;
  const status = form.querySelector(".search-status");
  const results = form.querySelector(".search-list");
  const indexUrl = new URL("indice-busqueda.json", document.currentScript.src);
  const rootUrl = new URL("../", indexUrl);
  const currentPage = location.pathname;
  let index;
  let request = 0;

  function normalize(value) {
    return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }

  function words(value) {
    return normalize(value).match(/[\p{L}\p{N}]+/gu) || [];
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
        passages: entry.text.map(text => ({text, terms: words(text)})),
        terms: new Set(words([entry.title, ...entry.text, ...entry.accessions].join(" ")))
      }))).catch(error => {
        index = undefined;
        throw error;
      });
    }
    return index;
  }

  function setOpen(open) {
    toggle.checked = open;
    openButton.setAttribute("aria-expanded", String(open));
    (open ? input : openButton).focus();
  }

  function rank(entry, terms) {
    if (entry.nameWords.join(" ") === terms.join(" ")) return 3;
    if (terms.every(term => entry.nameWords.includes(term))) return 2;
    return terms.every(term => entry.terms.has(term)) ? 1 : 0;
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
    const normalized = normalize(best);
    const first = Math.min(...terms.map(term => normalized.indexOf(term)).filter(position => position >= 0));
    const start = Math.max(0, first - 55);
    return (start ? "…" : "") + best.slice(start, start + 175) +
      (start + 175 < best.length ? "…" : "");
  }

  async function search() {
    const id = ++request;
    const terms = words(input.value);
    const lang = language.value;
    results.replaceChildren();
    if (!terms.length) {
      status.textContent = "Escribe un término para buscar.";
      return;
    }
    status.textContent = "Cargando resultados…";

    try {
      const entries = await loadIndex();
      if (id !== request) return;
      const matches = entries.filter(entry => entry.lang === lang)
        .map(entry => ({entry, score: rank(entry, terms)}))
        .filter(match => match.score)
        .sort((a, b) => b.score - a.score ||
          Number(b.entry.url.pathname === currentPage) - Number(a.entry.url.pathname === currentPage) ||
          a.entry.title.localeCompare(b.entry.title, lang));

      status.textContent = matches.length === 0 ? "No se encontraron resultados." :
        matches.length === 1 ? "1 resultado" : `${matches.length} resultados`;

      for (const {entry} of matches) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = entry.url.href;
        link.lang = entry.lang;
        link.textContent = entry.title;
        item.append(link);
        const excerpt = snippet(entry, terms);
        if (excerpt) {
          const paragraph = document.createElement("p");
          paragraph.lang = entry.lang;
          paragraph.textContent = excerpt;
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
  language.addEventListener("change", () => {
    if (input.value.trim()) search();
  });
  results.addEventListener("click", event => {
    if (event.target.closest("a")) setOpen(false);
  });
  widget.addEventListener("keydown", event => {
    if (event.key === "Escape" && toggle.checked) {
      event.preventDefault();
      setOpen(false);
    }
  });
  widget.hidden = false;
})();
