const params = new URLSearchParams(location.search);
let lang = params.get("lang");
try {
  if (["zh", "en"].includes(lang)) localStorage.setItem("messi-cat-bench.language", lang);
  else lang = localStorage.getItem("messi-cat-bench.language");
} catch {
  // The URL switch still works when a browser disables local storage.
}

export const english = lang === "en";
export const t = (zh, en) => (english ? en : zh);
export const language = t("zh", "en");
document.documentElement.lang = t("zh-CN", "en");

export function translatePage() {
  if (english) {
    document.title = "Messi Cat Bench · AI Video Benchmark";
    for (const el of document.querySelectorAll("[data-en]")) el.textContent = el.dataset.en;
    for (const el of document.querySelectorAll("[data-label]")) {
      el.setAttribute("aria-label", el.dataset.label);
      if (el.title) el.title = el.dataset.label;
    }
    document.querySelector('meta[name="description"]').content =
      "Compare AI video models on the same cat video tasks with original clips, scores and detailed reviews.";
  }
  document.querySelector("#language").onclick = () => {
    const url = new URL(location.href);
    url.searchParams.set("lang", t("en", "zh"));
    location.assign(url);
  };
}

export function translateTask(data, translation) {
  data.originalPrompt = data.prompt;
  data.prompt = translation.prompt;
  data.title = translation.title;
  data.rubric = translation.rubric;
  for (const dim of data.method.dimensions) {
    for (const metric of [dim, ...dim.subitems]) {
      metric.name = translation.metrics[metric.id];
      metric.short_name = translation.short_names?.[metric.id];
    }
  }
  for (const sample of data.samples) sample.comment = translation.comments[sample.id];
}
