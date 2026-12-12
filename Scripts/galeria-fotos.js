(() => {
  const language = document.documentElement.lang.toLowerCase().split("-")[0];
  Shadowbox.init({ language: language === "en" ? "en" : "es" });
})();
