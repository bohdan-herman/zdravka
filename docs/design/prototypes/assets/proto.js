// Prototype runtime: ?platform=ios|android  ?theme=light|dark  ?state=<name>
// Sets attributes on <html> before paint, draws Lucide icons and body maps.
(function () {
  const q = new URLSearchParams(location.search);
  const html = document.documentElement;
  const platform = q.get('platform') || html.dataset.platform || 'ios';
  const theme = q.get('theme') || html.dataset.theme || 'light';
  html.dataset.platform = platform;
  html.dataset.theme = theme;
  html.dataset.state = q.get('state') || html.dataset.state || 'default';
  if (q.get('contrast')) html.dataset.contrast = q.get('contrast');
  if (q.get('full')) html.dataset.capture = 'full'; // full-page capture: sticky footers render in flow

  function body(svg) {
    const view = svg.dataset.view || 'front';
    const pins = (svg.dataset.pins || '').split(';').filter(Boolean).map((p) => p.split(','));
    let inner = `<path class="outline" d="${window.ZD_BODY_PATH}"/>`;
    if (view === 'back') inner += `<path class="spine" d="M100 84 L100 236"/>`;
    for (const [x, y, sel, label] of pins) {
      if (sel === 's') inner += `<circle class="halo" cx="${x}" cy="${y}" r="14"/>`;
      if (label) {
        inner += `<circle class="pin" cx="${x}" cy="${y}" r="11"/><text class="pin-num" x="${x}" y="${+y + 4.5}" text-anchor="middle">${label}</text>`;
      } else {
        inner += `<circle class="pin${sel === 's' ? ' sel' : ''}" cx="${x}" cy="${y}" r="${sel === 's' ? 6.5 : 5.5}"/>`;
      }
    }
    svg.setAttribute('viewBox', '0 0 200 430');
    svg.innerHTML = inner;
  }

  function ready() {
    document.querySelectorAll('svg[data-body]').forEach(body);
    if (html.dataset.theme === 'dark') document.querySelectorAll('img[data-dark-src]').forEach((img) => { img.src = img.dataset.darkSrc; });
    document.querySelectorAll('[data-show-state]').forEach((el) => {
      const states = el.dataset.showState.split(' ');
      if (!states.includes(html.dataset.state)) el.remove();
    });
    if (window.lucide) window.lucide.createIcons({ attrs: { 'stroke-width': 2 } });
    document.title = (document.title || 'Prototype') + ' — ready';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
