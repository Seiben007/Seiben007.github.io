// La Terre de Vigie : projection orthographique dessinée sur un canvas, sans bibliothèque.
// Un point orange par lieu de visite (sa taille suit le nombre de visites), un halo qui
// respire pour les visites de la dernière heure. On la fait tourner au doigt ou à la souris.
// Contours : Natural Earth (domaine public), en dixièmes de degré, repris du globe du portfolio.
const D = Math.PI / 180;
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export function makeGlobe(canvas, onPick) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let world = [], points = [], lon = -10, lat = 25, vlon = still ? 0 : 0.06, drag = null, w = 0, h = 0, dpr = 1, hover = null, raf = 0, shown = true;
  fetch(new URL('world.json', document.baseURI)).then((r) => r.json()).then((d) => {
    world = d.map((ring) => { const o = []; for (let i = 0; i < ring.length; i += 2) o.push([ring[i] / 10, ring[i + 1] / 10]); return o; });
  }).catch(() => {});

  function size() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) loop(); }).observe(canvas);

  // [x, y, z] sur la sphère tournée ; z > 0 : face visible
  function proj(lo, la) {
    const l = (lo + lon) * D, p = la * D, c0 = Math.cos(lat * D), s0 = Math.sin(lat * D);
    const x = Math.cos(p) * Math.sin(l), y = Math.sin(p) * c0 - Math.cos(p) * Math.cos(l) * s0;
    const z = Math.sin(p) * s0 + Math.cos(p) * Math.cos(l) * c0;
    return [x, -y, z];
  }

  function draw(now) {
    const R = Math.min(w, h) * 0.46, cx = w / 2, cy = h / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    sea.addColorStop(0, css('--sea-hi')); sea.addColorStop(1, css('--sea'));
    ctx.fillStyle = sea; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    // terres : les sommets cachés sont ramenés sur le bord du disque
    ctx.fillStyle = css('--land'); ctx.strokeStyle = css('--coast'); ctx.lineWidth = 0.6;
    for (const ring of world) {
      let front = false;
      ctx.beginPath();
      ring.forEach(([lo, la], i) => {
        let [x, y, z] = proj(lo, la);
        if (z > 0) front = true; else { const n = Math.hypot(x, y) || 1; x /= n; y /= n; }
        i ? ctx.lineTo(cx + x * R, cy + y * R) : ctx.moveTo(cx + x * R, cy + y * R);
      });
      if (front) { ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
    ctx.strokeStyle = css('--rim'); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    // visites
    const orange = css('--orange'), ring = css('--bg');
    const max = Math.max(1, ...points.map((p) => p.n));
    hover = null;
    for (const p of points) {
      const [x, y, z] = proj(p.lo, p.la);
      if (z <= 0.02) continue;
      const px = cx + x * R, py = cy + y * R, r = 3 + 7 * Math.sqrt(p.n / max);
      p.sx = px; p.sy = py; p.sr = r + 6;
      if (p.live && !still) {
        const k = (now / 1600 + p.la) % 1;
        ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = orange;
        ctx.beginPath(); ctx.arc(px, py, r + k * 16, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 0.35 + 0.65 * z;
      ctx.fillStyle = orange; ctx.strokeStyle = ring; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  function loop(now = performance.now()) {
    cancelAnimationFrame(raf);
    if (!shown) return;
    if (!drag) lon += vlon;
    if (w) draw(now);
    raf = requestAnimationFrame(loop);
  }
  loop();

  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, lon, lat, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const R = Math.min(w, h) * 0.46, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
      lon = drag.lon + dx / R * 57; lat = Math.max(-70, Math.min(70, drag.lat + dy / R * 57));
      if (still) draw(performance.now());
      return;
    }
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const p = points.find((q) => q.sx != null && Math.hypot(q.sx - x, q.sy - y) < q.sr);
    canvas.style.cursor = p ? 'pointer' : 'grab';
    onPick?.(p || null, x, y);
  });
  const up = (e) => {
    if (drag && drag.moved < 4) {
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      onPick?.(points.find((q) => q.sx != null && Math.hypot(q.sx - x, q.sy - y) < q.sr) || null, x, y);
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { if (!drag) onPick?.(null); });
  // Clavier : les flèches tournent la Terre
  canvas.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (!k) return;
    e.preventDefault(); lon += k[0]; lat = Math.max(-70, Math.min(70, lat + k[1]));
    if (still) draw(performance.now());
  });

  return {
    set(list) { points = list; if (still) draw(performance.now()); },
    focus(lo, la) { lon = -lo; lat = Math.max(-60, Math.min(60, la)); if (still) draw(performance.now()); },
  };
}
