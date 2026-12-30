export const $ = (selector) => document.querySelector(selector);
export const icon = (id) => `<svg aria-hidden="true"><use href="assets/icons.svg#i-${id}"/></svg>`;
export const escape = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function modelLabel(sample) {
  const brand = sample.brandInfo;
  const logo = brand?.modelLogo || brand?.companyLogo;
  if (!logo) return escape(sample.name);
  const title = brand.modelLogo ? sample.name : brand.company;
  const fallback =
    brand.modelLogo && brand.companyLogo
      ? `data-fallback="${escape(brand.companyLogo)}" data-company="${escape(brand.company)}"`
      : "";
  return `<span class="model"><img alt="" class="model-logo" title="${escape(title)}" src="assets/brands/${escape(logo)}" ${fallback}>${escape(sample.name)}</span>`;
}

document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (!img.matches?.(".model-logo")) return;
    if (img.dataset.fallback) {
      img.src = "assets/brands/" + img.dataset.fallback;
      img.title = img.dataset.company;
      delete img.dataset.fallback;
    } else img.remove();
  },
  true,
);
