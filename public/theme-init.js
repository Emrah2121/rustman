// Applies the stored theme before first paint to avoid a light/dark flash.
// Kept as an external classic script so it is allowed by the strict CSP.
try {
  var t = localStorage.getItem("rustman.theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch (_) {}
