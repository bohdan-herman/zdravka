// Sets the theme and contrast attributes on <html> before first paint, from the
// system settings (tokens.css reads [data-theme] and [data-contrast]). Loaded as
// a same-origin file so the CSP needs no inline-script exception for it.
(function () {
  var root = document.documentElement;
  var dark = window.matchMedia('(prefers-color-scheme: dark)');
  var more = window.matchMedia('(prefers-contrast: more)');
  function apply() {
    root.setAttribute('data-theme', dark.matches ? 'dark' : 'light');
    if (more.matches) root.setAttribute('data-contrast', 'more');
    else root.removeAttribute('data-contrast');
  }
  apply();
  dark.addEventListener('change', apply);
  more.addEventListener('change', apply);
})();
