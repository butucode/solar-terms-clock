// Both players place live type, the hand and the photograph in the same
// 1920 × 1080 coordinate system. Measure the styled surface, not its bitmap.
(() => {
  'use strict';
  const stage = document.getElementById('theatre');
  const arm = document.getElementById('hand');
  const layer = document.getElementById('labels');
  const words = Array.from({length: 12}, () => layer.appendChild(document.createElement('span')));
  let scale = 0;

  function label(k, name, x, y, light) {
    const word = words[k];
    if (word.textContent === name && word.light === light && word.scale === scale) return;
    if (word.textContent !== name) word.textContent = name;
    word.light = light;
    word.scale = scale;
    word.classList.toggle('lit', light > .35);
    const style = word.style;
    style.left = 'calc(50% + ' + x * scale + 'px)';
    style.top = 'calc(50% + ' + y * scale + 'px)';
    style.fontSize = Math.max(11 + 4 * light, (23 + 10 * light) * scale) + 'px';
    const dim = .405 + .145 * Math.min(1, Math.max(0, (.6 - scale) / .18));
    style.opacity = dim + (1 - dim) * light;
  }

  // WebKit can execute deferred scripts while an external stylesheet is
  // still in flight. At that point a canvas reports its intrinsic 1920×1080.
  const styles = Promise.all(Array.from(document.querySelectorAll('link[rel="stylesheet"]'), link =>
    link.sheet ? Promise.resolve() : new Promise(resolve => {
      link.addEventListener('load', resolve, {once: true});
      link.addEventListener('error', resolve, {once: true});
      // Also cover a stylesheet that failed before the script ran.
      if (document.readyState === 'complete') resolve();
      else window.addEventListener('load', resolve, {once: true});
    })
  ));

  async function observe(surface, onSize) {
    await styles;
    let previous;
    function measure() {
      const view = stage.getBoundingClientRect();
      const box = surface.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const ratio = window.devicePixelRatio || 1;
      // A cached MediaQueryList can still describe the old orientation here.
      const cover = getComputedStyle(surface).objectFit === 'cover';
      const size = [view.width, view.height, box.width, box.height, ratio, cover].join('/');
      if (size === previous) return;
      previous = size;
      scale = (cover ? Math.max : Math.min)(box.width / SolarClock.width, box.height / SolarClock.height);
      arm.style.setProperty('--hand-length', 349 * scale + 'px');
      arm.style.setProperty('--hand-width', Math.max(.7, 1.15 * scale) + 'px');
      const compact = matchMedia('(pointer:coarse)').matches && Math.min(box.width, box.height) < 600;
      const physicalWidth = Math.min(box.width, SolarClock.width * scale) * ratio;
      const use4K = !compact && box.width >= 900 && physicalWidth > 2304;
      const units = Math.min(use4K ? 240 : 120, Math.max(1, Math.ceil(scale * ratio * SolarClock.height / 9)));
      onSize({view, box, scale, units, use4K});
    }
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(measure);
      observer.observe(stage);
      observer.observe(surface);
    }
    window.addEventListener('resize', measure);
    window.addEventListener('pageshow', measure);
    measure();
  }
  window.SolarLayout = {observe, label};
})();
