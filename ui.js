export const $ = (selector) => document.querySelector(selector);
export const icon = (id) => `<svg aria-hidden="true"><use href="assets/icons.svg#i-${id}"/></svg>`;
export const escape = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
