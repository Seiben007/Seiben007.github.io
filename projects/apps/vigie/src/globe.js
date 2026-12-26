// La Terre de Vigie : projection orthographique dessinée sur un canvas, sans bibliothèque.
// Un point orange par lieu de visite (sa taille suit le nombre de visites), un halo qui
// respire pour les visites de la dernière heure. On la fait tourner au doigt ou à la souris,
// et on zoome (molette, pincement à deux doigts, double-clic, boutons + / −) jusqu'à x24 :
// les points gardent leur taille, donc les villes proches se séparent, et leurs noms s'affichent.
// Contours : Natural Earth (domaine public), repris du globe du portfolio : le monde simplifié
// (dixièmes de degré), puis, en zoomant, les frontières et l'Europe détaillée (centièmes de degré).
const D = Math.PI / 180, ZMAX = 24;
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const rings = (list, k) => list.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / k, r[i + 1] / k]); return o; });

export function makeGlobe(canvas, onPick, onSelect) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let world = [], eu = [], borders = [], points = [], lon = -10, lat = 25, z = 1, sel = null, fly = 0;
  let vlon = still ? 0 : 0.06, drag = null, w = 0, h = 0, dpr = 1, raf = 0, shown = true, dirty = true;
  const touches = new Map();
  let pinch = null;
  fetch(new URL('world.json', document.baseURI)).then((r) => r.json()).then((d) => {
    world = rings(d.world || d, 10); eu = rings(d.eu || [], 100); borders = rings(d.borders || [], 100); dirty = true;
  }).catch(() => {});

  function size() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); dirty = true;
  }
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) loop(); }).observe(canvas);

  const radius = () => Math.min(w, h) * 0.46 * z;
  // [x, y, z] sur la sphère tournée ; z > 0 : face visible
  function proj(lo, la) {
    const l = (lo + lon) * D, p = la * D, c0 = Math.cos(lat * D), s0 = Math.sin(lat * D);
    const x = Math.cos(p) * Math.sin(l), y = Math.sin(p) * c0 - Math.cos(p) * Math.cos(l) * s0;
    return [x, -y, Math.sin(p) * s0 + Math.cos(p) * Math.cos(l) * c0];
  }
  // l'inverse : un point de l'écran → longitude, latitude (null hors de la Terre)
  function unproj(sx, sy) {
    const R = radius(), x = (sx - w / 2) / R, y = -(sy - h / 2) / R, q = x * x + y * y;
    if (q > 1) return null;
    const zz = Math.sqrt(1 - q), c0 = Math.cos(lat * D), s0 = Math.sin(lat * D);
    const la = Math.asin(y * c0 + zz * s0) / D;
    const lo = Math.atan2(x, zz * c0 - y * s0) / D - lon;
    return [((lo + 540) % 360) - 180, la];
  }

  // Trace un contour découpé à l'horizon : là où il passe derrière la Terre, on coupe au point
  // exact du bord et on suit le bord du disque par le chemin le plus court jusqu'à sa réapparition.
  // (Avant, les sommets cachés étaient plaqués sur le bord : l'Antarctique, qui fait le tour du pôle,
  // pouvait alors faire le tour complet du disque et le remplir en entier.)
  function path(ring, R, cx, cy, close) {
    const P = ring.map(([lo, la]) => proj(lo, la)), n = P.length;
    const first = P.findIndex((p) => p[2] > 0);
    ctx.beginPath();
    if (first < 0) return false;
    const cut = (a, b) => { const k = a[2] / (a[2] - b[2]); const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, m = Math.hypot(x, y) || 1; return [x / m, y / m]; };
    ctx.moveTo(cx + P[first][0] * R, cy + P[first][1] * R);
    let out = null; // angle de sortie quand le contour passe derrière
    const steps = close ? n : n - 1 - first;
    for (let s = 0; s < steps; s++) {
      const i = (first + s) % n, j = (i + 1) % n;
      if (!close && j < i) break;
      const a = P[i], b = P[j];
      if (a[2] > 0 && b[2] > 0) ctx.lineTo(cx + b[0] * R, cy + b[1] * R);
      else if (a[2] > 0) { const q = cut(a, b); ctx.lineTo(cx + q[0] * R, cy + q[1] * R); out = Math.atan2(q[1], q[0]); }
      else if (b[2] > 0) {
        const q = cut(b, a), inn = Math.atan2(q[1], q[0]);
        if (close && out != null) { let d = inn - out; d = ((d + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; ctx.arc(cx, cy, R, out, out + d, d < 0); }
        else ctx.moveTo(cx + q[0] * R, cy + q[1] * R);
        ctx.lineTo(cx + b[0] * R, cy + b[1] * R); out = null;
      }
    }
    if (close) ctx.closePath();
    return true;
  }

  function draw(now) {
    const R = radius(), cx = w / 2, cy = h / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    sea.addColorStop(0, css('--sea-hi')); sea.addColorStop(1, css('--sea'));
    ctx.fillStyle = sea; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    // terres : les sommets cachés sont ramenés sur le bord du disque
    ctx.fillStyle = css('--land'); ctx.strokeStyle = css('--coast'); ctx.lineWidth = 0.6;
    for (const ring of world) if (path(ring, R, cx, cy, true)) { ctx.fill(); ctx.stroke(); }
    if (z >= 2.5) {
      for (const ring of eu) if (path(ring, R, cx, cy, true)) { ctx.fill(); ctx.stroke(); }
      ctx.strokeStyle = css('--rim'); ctx.lineWidth = 0.8;
      for (const ring of borders) if (path(ring, R, cx, cy, false)) ctx.stroke();
    }
    ctx.strokeStyle = css('--rim'); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    // visites
    const orange = css('--orange'), ring = css('--bg'), ink = css('--ink-fg');
    const max = Math.max(1, ...points.map((p) => p.n));
    const labels = [];
    for (const p of points) {
      p.sx = null;
      const [x, y, zz] = proj(p.lo, p.la);
      if (zz <= 0.02) continue;
      const px = cx + x * R, py = cy + y * R;
      if (px < -20 || py < -20 || px > w + 20 || py > h + 20) continue;
      const r = 3 + 7 * Math.sqrt(p.n / max);
      p.sx = px; p.sy = py; p.sr = r + 6;
      if (p.live && !still) {
        const k = (now / 1600 + p.la) % 1;
        ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = orange;
        ctx.beginPath(); ctx.arc(px, py, r + k * 16, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 0.35 + 0.65 * zz;
      ctx.fillStyle = orange; ctx.strokeStyle = ring; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 1;
      // la ville choisie (clic sur le point ou dans la liste) : un anneau autour
      if (sel && p.key === sel) { ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, r + 5, 0, 7); ctx.stroke(); }
      if ((z >= 3 || p.key === sel) && p.label) labels.push([p.label, px + r + 5, py + 4]);
    }
    // noms des villes, sans chevauchement
    if (labels.length) {
      ctx.font = '600 12px "Inter Variable", Inter, sans-serif';
      ctx.fillStyle = ink; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      const taken = [];
      for (const [txt, x, y] of labels) {
        const tw = ctx.measureText(txt).width;
        if (taken.some(([a, b, c]) => x < a + c && x + tw > a && Math.abs(y - b) < 14)) continue;
        taken.push([x, y, tw]);
        ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y);
      }
    }
  }
  function loop(now = performance.now()) {
    cancelAnimationFrame(raf);
    if (!shown) return;
    const spin = !drag && !pinch && z < 1.5 && vlon;
    if (spin) lon += vlon;
    if (w && (spin || dirty || points.some((p) => p.live && !still))) { draw(now); dirty = false; }
    raf = requestAnimationFrame(loop);
  }
  loop();
  const redraw = () => { dirty = true; };

  // zoom autour d'un point de l'écran : ce point reste sous le doigt
  function zoomAt(f, sx = w / 2, sy = h / 2) {
    const before = unproj(sx, sy);
    z = Math.max(1, Math.min(ZMAX, z * f));
    if (before) {
      const after = unproj(sx, sy);
      if (after) { lon += after[0] - before[0]; lat = Math.max(-80, Math.min(80, lat - (after[1] - before[1]))); }
    }
    redraw(); onZoom?.(z);
  }
  let onZoom = null;
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hit = (x, y) => points.find((q) => q.sx != null && Math.hypot(q.sx - x, q.sy - y) < q.sr) || null;

  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), x, y); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { const [x, y] = local(e); zoomAt(2, x, y); });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, local(e));
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z }; drag = null;
    } else if (touches.size === 1) drag = { x: e.clientX, y: e.clientY, lon, lat, moved: 0, at: performance.now() };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, local(e));
    if (pinch && touches.size === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt((pinch.z * d / pinch.d) / z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      return;
    }
    if (drag) {
      const R = radius(), dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
      lon = drag.lon + dx / R * 57; lat = Math.max(-80, Math.min(80, drag.lat + dy / R * 57));
      redraw(); return;
    }
    const [x, y] = local(e), p = hit(x, y);
    canvas.style.cursor = p ? 'pointer' : 'grab';
    onPick?.(p, x, y);
  });
  let lastTap = 0;
  const up = (e) => {
    touches.delete(e.pointerId);
    if (pinch) { if (touches.size < 2) pinch = null; drag = null; return; }
    if (drag && drag.moved < 6) {
      const [x, y] = local(e), p = hit(x, y);
      // double toucher au doigt : zoom (le double-clic de la souris passe par dblclick)
      if (e.pointerType === 'touch' && !p && performance.now() - lastTap < 320) zoomAt(2, x, y);
      lastTap = performance.now();
      onPick?.(p, x, y);
      if (p) onSelect?.(p);
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); drag = null; pinch = null; });
  canvas.addEventListener('pointerleave', () => { if (!drag) onPick?.(null); });
  // Clavier : les flèches tournent la Terre, + et − zooment
  canvas.addEventListener('keydown', (e) => {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); return zoomAt(1.5); }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); return zoomAt(1 / 1.5); }
    const k = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (!k) return;
    e.preventDefault(); lon += k[0] / z; lat = Math.max(-80, Math.min(80, lat + k[1] / z)); redraw();
  });

  return {
    set(list) { points = list; redraw(); },
    zoom(f) { zoomAt(f); },
    reset() { z = 1; redraw(); onZoom?.(z); },
    onZoom(fn) { onZoom = fn; },
    // Amène une ville au centre et zoome dessus (d'un coup si le mouvement est réduit)
    focus(p, zoomTo = 6) {
      sel = p?.key ?? null; redraw();
      if (!p) return;
      cancelAnimationFrame(fly);
      let tl = -p.lo; while (tl - lon > 180) tl -= 360; while (tl - lon < -180) tl += 360;
      const from = { lon, lat, z }, to = { lon: tl, lat: Math.max(-80, Math.min(80, p.la)), z: Math.max(z, zoomTo) };
      if (still) { lon = to.lon; lat = to.lat; z = to.z; redraw(); onZoom?.(z); return; }
      const t0 = performance.now(), dur = 900;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        lon = from.lon + (to.lon - from.lon) * e; lat = from.lat + (to.lat - from.lat) * e;
        z = from.z * (to.z / from.z) ** e; redraw(); onZoom?.(z);
        if (k < 1) fly = requestAnimationFrame(step);
      };
      fly = requestAnimationFrame(step);
    },
    select(key) { sel = key; redraw(); },
  };
}
