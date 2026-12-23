'use strict';

// The film is the clock. Pausing, replaying and buffering keep the drawings in sync.
(() => {
  const film = document.getElementById('film');
  const progress = document.getElementById('progress');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const knock = document.getElementById('knock');
  const signature = document.getElementById('signature');
  const stroke = signature.querySelector('path');
  const pen = signature.querySelector('circle');
  const length = stroke.getTotalLength();
  const lights = document.getElementById('lights');
  let frame;

  // Sparse lights around the edges of the terrace, clear of the characters.
  for (let i = 0; i < 32; i++) {
    const light = document.createElement('i');
    const x = 1 + (i * 13.7) % 31;
    light.classList.toggle('inner',x > 12);
    light.style.left = (i % 2 ? x : 100 - x) + '%';
    light.style.top = (6 + i * 19.3 % 76) + '%';
    light.style.animationDelay = -(i * 1.21) + 's';
    light.style.animationDuration = (3 + i % 5 * .73) + 's';
    lights.append(light);
  }

  if ('IntersectionObserver' in window && !reduce.matches) {
    const reveal = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('arrived');
      reveal.disconnect();
    }, {threshold:.5});
    reveal.observe(document.querySelector('.portrait'));
  }

  function placeKnock() {
    // Match object-fit:cover and object-position:50% 24% for the 720 × 1280 source.
    const {width, height, left, top} = film.getBoundingClientRect();
    const hero = film.parentElement.getBoundingClientRect();
    const scale = Math.max(width / 720, height / 1280);
    knock.style.left = (left - hero.left + width * .5 + (.22 - .5) * 720 * scale) + 'px';
    knock.style.top = (top - hero.top + height * .24 + (.43 - .24) * 1280 * scale) + 'px';
    knock.style.width = 308 * scale + 'px';
  }
  if ('ResizeObserver' in window) new ResizeObserver(placeKnock).observe(film);
  window.addEventListener('resize', placeKnock);
  placeKnock();

  function draw() {
    const t = film.currentTime;
    progress.style.transform = 'scaleX(' + (film.duration ? t / film.duration : 0) + ')';
    if (reduce.matches) return;
    const age = (t - (t < 2.13 ? 1.38 : 2.13)) / .46;
    if (age >= 0 && age < 1) {
      knock.style.opacity = (1 - age) ** 1.7;
      knock.style.transform = 'translate(-50%, -50%) scale(' + (.39 + .81 * Math.sqrt(age)) + ')';
    } else {
      knock.style.opacity = 0;
    }
    // A longer greeting delays the jump by up to 36 frames. A held end pose adds no delay.
    const shift = Math.min(1.5, (film.duration || 8) - 8);
    const p = Math.min(1, Math.max(0, (t - 5.35 - shift) / 1.85));
    stroke.style.strokeDashoffset = 1 - p;
    pen.style.opacity = Math.min(1, p * 10, (1 - p) * 12);
    if (p > 0 && p < 1) {
      const point = stroke.getPointAtLength(length * p);
      pen.setAttribute('cx', point.x);
      pen.setAttribute('cy', point.y);
    }
  }

  function tick() {
    cancelAnimationFrame(frame);
    draw();
    if (!film.paused && !film.ended && film.readyState >= 3 && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }
  for (const event of ['playing','pause','seeked','ended','waiting']) film.addEventListener(event,tick);
  document.addEventListener('visibilitychange',tick);
  reduce.addEventListener?.('change',tick);
  tick();
})();
