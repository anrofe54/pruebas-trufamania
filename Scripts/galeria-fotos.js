(() => {
  const language = document.documentElement.lang.toLowerCase().split("-")[0];
  Shadowbox.init({ language: language === "en" ? "en" : "es" });

  document.addEventListener("DOMContentLoaded", () => {
    // Las fotos adicionales siguen en el visor, pero no son paradas de Tab.
    const extraPhotos = document.querySelectorAll(
      '.pagina-ficha-especie #central a[href][rel^="shadowbox["]'
    );
    for (const link of extraPhotos) {
      if (!link.children.length && !link.textContent.trim() &&
          !link.hasAttribute("aria-label") && !link.hasAttribute("aria-labelledby") &&
          !link.hasAttribute("tabindex")) {
        link.tabIndex = -1;
      }
    }
  }, { once: true });
})();
