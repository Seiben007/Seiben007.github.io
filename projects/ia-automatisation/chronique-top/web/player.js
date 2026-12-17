// Lecteur de la chronique : une barre en bas de page qui joue l'extrait de 30 s de chaque titre du top 10.
// Les extraits sont fournis par l'API publique de Deezer ; leurs adresses expirent, on les redemande au besoin.
// Le son est diffusé par Deezer : le site n'héberge aucune musique.
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// L'API Deezer n'autorise pas les appels directs depuis une autre page, mais elle répond en JSONP.
function jsonp(url) {
  return new Promise((ok, ko) => {
    const cb = `dz${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
    const s = document.createElement('script');
    const fin = () => { delete window[cb]; s.remove(); };
    const t = setTimeout(() => { fin(); ko(new Error('délai dépassé')); }, 9000);
    window[cb] = (d) => { clearTimeout(t); fin(); ok(d); };
    s.onerror = () => { clearTimeout(t); fin(); ko(new Error('réseau')); };
    s.src = `${url}${url.includes('?') ? '&' : '?'}output=jsonp&callback=${cb}`;
    document.head.append(s);
  });
}

export function createPlayer({ T, onChange }) {
  let tracks = [];
  let i = -1;
  let playing = false;
  let seq = 0; // numéro de la dernière demande : les réponses des demandes dépassées sont ignorées
  const audio = new Audio();
  audio.preload = 'none';

  const bar = document.createElement('div');
  bar.className = 'pl';
  bar.setAttribute('role', 'region');
  bar.innerHTML = `
    <div class="pl-bar">
      <div class="pl-prog" aria-hidden="true"><i></i></div>
      <div class="pl-now"><span class="pl-cov"></span><span class="pl-t"><b></b><span></span></span></div>
      <div class="pl-ctl">
        <button type="button" class="pl-b" data-a="prev"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
        <button type="button" class="pl-b pl-play" data-a="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M7 4v16l13-8z"/><path class="i-pause" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>
        <button type="button" class="pl-b" data-a="next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button>
      </div>
      <span class="pl-lbl"></span>
      <button type="button" class="pl-b pl-x" data-a="close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
    </div>
    <p class="pl-msg" aria-live="polite" hidden></p>`;
  document.body.append(bar);
  const $ = (q) => bar.querySelector(q);
  const msg = $('.pl-msg'), prog = $('.pl-prog i');

  function labels() {
    bar.setAttribute('aria-label', T('pl.region'));
    $('[data-a=prev]').setAttribute('aria-label', T('pl.prev'));
    $('[data-a=next]').setAttribute('aria-label', T('pl.next'));
    $('[data-a=close]').setAttribute('aria-label', T('pl.close'));
    $('.pl-play').setAttribute('aria-label', playing ? T('pl.pause') : T('pl.play'));
    $('.pl-lbl').textContent = T('pl.extrait');
  }
  labels();

  const say = (t) => { msg.textContent = t || ''; msg.hidden = !t; };
  const setProgress = (r) => { prog.style.transform = `scaleX(${Math.max(0, Math.min(1, r || 0))})`; };
  function setPlaying(p) {
    playing = p;
    bar.classList.toggle('is-playing', p);
    $('.pl-play').setAttribute('aria-label', p ? T('pl.pause') : T('pl.play'));
    onChange?.(i, p);
  }

  // Adresses préchargées : la lecture part tout de suite au clic (indispensable sur téléphone).
  const previews = new Map(); // id Deezer → { url, at }
  const FRAIS = 20 * 60 * 1000; // au-delà de 20 min, on redemande l'adresse
  async function fetchPreview(id) {
    const d = await jsonp(`https://api.deezer.com/track/${encodeURIComponent(id)}`);
    if (!d?.preview) throw new Error('pas d’extrait');
    previews.set(id, { url: d.preview, at: Date.now() });
    return d.preview;
  }
  async function prefetch() {
    for (const t of tracks) {
      const c = previews.get(t.id);
      if (!c || Date.now() - c.at > FRAIS) await fetchPreview(t.id).catch(() => {});
    }
  }

  async function play(k) {
    if (!tracks.length) return;
    const n = ++seq;
    i = (k + tracks.length) % tracks.length;
    const t = tracks[i];
    audio.pause();
    setProgress(0);
    say('');
    bar.classList.add('on');
    document.body.classList.add('has-pl');
    $('.pl-cov').innerHTML = t.pochette ? `<img src="${esc(t.pochette)}" alt="" width="44" height="44" />` : '';
    $('.pl-t b').textContent = t.titre;
    $('.pl-t span').textContent = t.artiste;
    onChange?.(i, true);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: t.titre, artist: t.artiste, artwork: t.pochette ? [{ src: t.pochette, sizes: '250x250' }] : [] });
    }
    const c = previews.get(t.id);
    let url = c && Date.now() - c.at < FRAIS ? c.url : null;
    try {
      if (!url) {
        url = await fetchPreview(t.id);
        if (n !== seq) return; // un autre titre a été demandé entre-temps
      }
      audio.src = url;
      await audio.play();
    } catch (e) {
      if (n !== seq || e?.name === 'AbortError') return; // interrompu par le clic suivant : pas une erreur
      setPlaying(false);
      say(e?.name === 'NotAllowedError' ? T('pl.tap') : T('pl.noPreview'));
    }
  }

  function next(auto) { if (auto && i === tracks.length - 1) { setPlaying(false); return; } play(i + 1); }
  function toggle() {
    if (i < 0) return play(0);
    return audio.paused ? audio.play().catch(() => {}) : audio.pause();
  }
  function close() {
    seq++;
    audio.pause();
    setProgress(0);
    bar.classList.remove('on');
    document.body.classList.remove('has-pl');
    setPlaying(false);
    i = -1;
    onChange?.(-1, false);
  }

  audio.addEventListener('play', () => setPlaying(true));
  audio.addEventListener('pause', () => setPlaying(false));
  audio.addEventListener('timeupdate', () => setProgress(audio.duration ? audio.currentTime / audio.duration : 0));
  audio.addEventListener('ended', () => next(true));

  bar.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'prev') play(i - 1);
    else if (a === 'next') play(i + 1);
    else if (a === 'play') toggle();
    else if (a === 'close') close();
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('previoustrack', () => play(i - 1));
    navigator.mediaSession.setActionHandler('nexttrack', () => play(i + 1));
  }

  return {
    setTracks(list) {
      const neuf = (list || []).map((t) => t.id).join() !== tracks.map((t) => t.id).join();
      tracks = list || [];
      if (neuf) prefetch();
    },
    play,
    toggleOrPlay(k) { if (k === i && bar.classList.contains('on')) toggle(); else play(k); },
    refresh: labels,
  };
}
