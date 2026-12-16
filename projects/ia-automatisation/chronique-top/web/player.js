// Lecteur de la chronique : une barre en bas de page pour écouter le top 10.
// À l'arrivée, le visiteur choisit comment écouter :
// - Spotify (compte Premium) : connexion à son compte, morceaux complets joués par la page (Web Playback SDK) ;
// - YouTube Music : morceaux complets sans compte (lecteur YouTube intégré, qui doit rester visible) ;
// - Deezer, Apple Music : leur lecteur officiel intégré (complet si l'on y est connecté, sinon leur extrait) ;
// - « Je ne souhaite pas me connecter » : l'extrait de 30 s fourni par Deezer, joué par la page.
// Dans tous les cas le son est diffusé par la plateforme : le site n'héberge aucune musique.
// Les scripts d'une plateforme ne sont chargés que si on la choisit. Le choix est mémorisé dans ce navigateur.
import { LOGOS } from './logos.js';
import { spotifyDisponible, spotifyConnecte, connecter, deconnecter, retourConnexion, accessToken, api, chargerSDK } from './spotify.js';

const SOURCES = ['spotify', 'youtube', 'deezer', 'apple', 'extrait'];
const CLE_SOURCE = 'chronique-source';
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

function loadScript(src) {
  return new Promise((ok, ko) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = ok; s.onerror = ko;
    document.head.append(s);
  });
}

// Lien Apple Music → lecteur intégrable (même chemin, hôte embed.music.apple.com, paramètre i = le morceau)
function appleEmbed(u) {
  try {
    const x = new URL(u);
    const i = x.searchParams.get('i');
    return `https://embed.music.apple.com${x.pathname}${i ? `?i=${i}` : ''}`;
  } catch { return null; }
}

const search = {
  apple: (t) => `https://music.apple.com/fr/search?term=${encodeURIComponent(`${t.titre} ${t.artiste}`)}`,
  youtube: (t) => `https://music.youtube.com/search?q=${encodeURIComponent(`${t.titre} ${t.artiste}`)}`,
};

let youtubeP = null;
const youtubeAPI = () => youtubeP || (youtubeP = new Promise((ok, ko) => {
  if (window.YT?.Player) return ok(window.YT);
  window.onYouTubeIframeAPIReady = () => ok(window.YT);
  loadScript('https://www.youtube.com/iframe_api').catch((e) => { youtubeP = null; ko(e); });
}));

export function createPlayer({ T, onChange }) {
  let tracks = [];
  let i = -1;
  const memo = localStorage.getItem(CLE_SOURCE);
  let src = SOURCES.includes(memo) ? memo : 'extrait';
  let playing = false;
  let seq = 0; // numéro de la dernière demande : les réponses des demandes dépassées sont ignorées
  const audio = new Audio();
  audio.preload = 'none';
  let yt = null, ytTimer = 0; // lecteur YouTube
  const sp = { player: null, device: null, ready: null, uris: new Map(), pos: 0, dur: 0, at: 0, paused: true, timer: 0 };

  // --- la barre ---
  const bar = document.createElement('div');
  bar.className = 'pl';
  bar.setAttribute('role', 'region');
  bar.innerHTML = `
    <div class="pl-tray" hidden></div>
    <div class="pl-bar">
      <div class="pl-prog" aria-hidden="true"><i></i></div>
      <div class="pl-now"><span class="pl-cov"></span><span class="pl-t"><b></b><span></span></span></div>
      <div class="pl-ctl">
        <button type="button" class="pl-b" data-a="prev"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
        <button type="button" class="pl-b pl-play" data-a="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M7 4v16l13-8z"/><path class="i-pause" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>
        <button type="button" class="pl-b" data-a="next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button>
      </div>
      <button type="button" class="pl-src" data-a="choose"></button>
      <button type="button" class="pl-b pl-x" data-a="close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
    </div>
    <p class="pl-msg" aria-live="polite" hidden></p>`;
  document.body.append(bar);
  const $ = (q) => bar.querySelector(q);
  const tray = $('.pl-tray'), msg = $('.pl-msg'), prog = $('.pl-prog i');

  // --- le choix de la plateforme (à l'arrivée, puis via le bouton « Écouter avec ») ---
  const sheet = document.createElement('div');
  sheet.className = 'choix';
  sheet.hidden = true;
  document.body.append(sheet);
  const toast = document.createElement('p');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.hidden = true;
  document.body.append(toast);
  let toastT = 0;
  function annonce(t) {
    toast.textContent = t;
    toast.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { toast.hidden = true; }, 7000);
  }

  const aYoutube = () => tracks.some((t) => t.liens?.youtube);
  function options() {
    return [
      { s: 'spotify', ok: spotifyDisponible(), note: spotifyConnecte() ? T('ch.connecte') : T('ch.spotify') },
      { s: 'youtube', ok: aYoutube(), note: T('ch.youtube') },
      { s: 'deezer', ok: true, note: T('ch.deezer') },
      { s: 'apple', ok: true, note: T('ch.apple') },
    ];
  }
  function ouvrirChoix() {
    sheet.innerHTML = `
      <div class="choix-in" role="dialog" aria-modal="true" aria-labelledby="choix-h" tabindex="-1">
        <button type="button" class="pl-b choix-x" data-c="fermer" aria-label="${esc(T('pl.close'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
        <h2 id="choix-h" class="g">${esc(T('ch.h'))}</h2>
        <p class="choix-p">${esc(T('ch.p'))}</p>
        <div class="choix-l">${options().map((o) => `
          <button type="button" class="opt${o.s === src ? ' sel' : ''}" data-c="${o.s}"${o.ok ? '' : ' disabled'}>
            <span class="logo">${LOGOS[o.s]}</span>
            <span class="o-t"><b>${esc(T('pl.src')[o.s])}</b><span>${esc(o.ok ? o.note : T('ch.bientot'))}</span></span>
          </button>`).join('')}
        </div>
        <button type="button" class="non" data-c="extrait">${esc(T('ch.non'))}</button>
        ${spotifyConnecte() ? `<button type="button" class="deco" data-c="deconnecter">${esc(T('ch.deco'))}</button>` : ''}
      </div>`;
    sheet.hidden = false;
    document.body.classList.add('has-choix');
    sheet.querySelector('.choix-in').focus({ preventScroll: true });
  }
  function fermerChoix() {
    sheet.hidden = true;
    document.body.classList.remove('has-choix');
    if (!localStorage.getItem(CLE_SOURCE)) localStorage.setItem(CLE_SOURCE, src);
  }
  function setSource(s) {
    if (s !== src) { stopAll(); tray.innerHTML = ''; tray.hidden = true; yt = null; }
    src = s;
    localStorage.setItem(CLE_SOURCE, s);
    labels();
  }
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) return fermerChoix();
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (!c) return;
    if (c === 'fermer') return fermerChoix();
    if (c === 'deconnecter') { deconnecter(); sp.player?.disconnect(); Object.assign(sp, { player: null, device: null, ready: null }); setSource('extrait'); fermerChoix(); return annonce(T('ch.deconnecte')); }
    if (c === 'spotify' && !spotifyConnecte()) { localStorage.setItem(CLE_SOURCE, 'spotify'); return connecter(); }
    setSource(c);
    fermerChoix();
    if (c === 'spotify') initSpotify().catch(() => {});
    if (i >= 0) play(i);
    else if (c !== 'extrait') annonce(T('ch.pret')(T('pl.src')[c]));
  });
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fermerChoix();
    if (e.key === 'Tab') { // garder le focus dans la fenêtre
      const f = [...sheet.querySelectorAll('button:not([disabled])')];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  });

  function labels() {
    bar.setAttribute('aria-label', T('pl.region'));
    $('[data-a=prev]').setAttribute('aria-label', T('pl.prev'));
    $('[data-a=next]').setAttribute('aria-label', T('pl.next'));
    $('[data-a=close]').setAttribute('aria-label', T('pl.close'));
    $('.pl-play').setAttribute('aria-label', playing ? T('pl.pause') : T('pl.play'));
    const b = $('.pl-src');
    b.innerHTML = `<span class="logo">${LOGOS[src]}</span><span class="lbl">${esc(T('pl.src')[src])}</span>`;
    b.setAttribute('aria-label', `${T('pl.with')} : ${T('pl.src')[src]}`);
    if (!sheet.hidden) ouvrirChoix();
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
  const ownControls = () => ['extrait', 'spotify', 'youtube'].includes(src);

  function stopAll() {
    audio.pause();
    try { if (src !== 'spotify') sp.player?.pause(); } catch { /* lecteur pas prêt */ }
    try { yt?.pauseVideo?.(); } catch { /* idem */ }
    clearInterval(ytTimer);
    setProgress(0);
  }

  // --- extraits Deezer : adresses préchargées, la lecture part tout de suite au clic (indispensable sur téléphone) ---
  const previews = new Map(); // id Deezer → { url, at }
  const FRAIS = 20 * 60 * 1000; // les adresses Deezer expirent : on les renouvelle au-delà de 20 min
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
  async function playExtrait(t, n) {
    tray.hidden = true;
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

  // --- Spotify : la page devient un appareil Spotify (Web Playback SDK) ---
  function spTick() {
    clearInterval(sp.timer);
    sp.timer = setInterval(() => { if (!sp.paused && sp.dur) setProgress((sp.pos + performance.now() - sp.at) / sp.dur); }, 500);
  }
  function spEtat(st) {
    if (!st || src !== 'spotify') return;
    const cur = st.track_window?.current_track;
    const ids = [cur?.id, cur?.linked_from?.id].filter(Boolean).map((x) => `spotify:track:${x}`);
    const k = tracks.findIndex((t) => ids.includes(sp.uris.get(t.id)));
    if (k >= 0 && k !== i) { i = k; afficher(tracks[k]); }
    Object.assign(sp, { pos: st.position, dur: st.duration, at: performance.now(), paused: st.paused });
    setPlaying(!st.paused);
    spTick();
  }
  function initSpotify() {
    if (sp.ready) return sp.ready;
    sp.ready = (async () => {
      const S = await chargerSDK();
      const player = new S.Player({ name: 'La chronique du Top', getOAuthToken: (cb) => accessToken().then(cb).catch(() => cb('')), volume: 0.8 });
      sp.player = player;
      const device = new Promise((ok, ko) => {
        player.addListener('ready', ({ device_id: d }) => ok(d));
        player.addListener('initialization_error', () => ko(Object.assign(new Error('init'), { code: 'navigateur' })));
        player.addListener('authentication_error', () => ko(Object.assign(new Error('auth'), { code: 'auth' })));
        player.addListener('account_error', () => ko(Object.assign(new Error('premium'), { code: 'premium' })));
        setTimeout(() => ko(Object.assign(new Error('délai'), { code: 'autre' })), 15000);
      });
      player.addListener('player_state_changed', spEtat);
      player.addListener('account_error', () => spErreur('premium'));
      player.addListener('authentication_error', () => spErreur('auth'));
      await player.connect();
      sp.device = await device;
      return sp;
    })();
    sp.ready.catch(() => { sp.ready = null; });
    return sp.ready;
  }
  async function uriDe(t) {
    if (sp.uris.has(t.id)) return sp.uris.get(t.id);
    const cherche = async (q) => (await api(`/search?type=track&limit=1&market=from_token&q=${encodeURIComponent(q)}`))?.tracks?.items?.[0]?.uri || null;
    let u = t.liens?.spotify ? `spotify:track:${t.liens.spotify}` : null;
    if (!u && t.isrc) u = await cherche(`isrc:${t.isrc}`); // code unique de l'enregistrement : pas de confusion possible
    if (!u) u = await cherche(`track:${t.titre} artist:${t.artiste}`);
    sp.uris.set(t.id, u);
    return u;
  }
  async function playSpotify(t, n) {
    tray.hidden = true;
    if (!spotifyConnecte()) { setSource('extrait'); return playExtrait(t, n); }
    try {
      await initSpotify();
      if (n !== seq) return;
      const liste = await Promise.all(tracks.map(uriDe));
      if (n !== seq) return;
      if (!liste[i]) { setPlaying(false); return say(T('sp.introuvable')); }
      await api(`/me/player/play?device_id=${encodeURIComponent(sp.device)}`, { method: 'PUT', body: JSON.stringify({ uris: liste.filter(Boolean), offset: { uri: liste[i] } }) });
    } catch (e) {
      if (n !== seq) return;
      spErreur(e.code || (e.status === 403 ? 'autorise' : e.status === 401 ? 'auth' : 'autre'));
    }
  }
  // Spotify refuse : on le dit simplement et on repasse aux extraits.
  function spErreur(code) {
    if (code === 'auth') deconnecter();
    setSource('extrait');
    setPlaying(false);
    annonce(T('sp.err')[code] || T('sp.err').autre);
  }

  // --- YouTube : morceaux complets, lecteur intégré visible (conditions d'utilisation de YouTube) ---
  function fallback(t, s) {
    tray.hidden = false;
    tray.className = 'pl-tray link';
    tray.innerHTML = `<p>${esc(T('pl.notFound')(T('pl.src')[s]))}</p><a href="${esc(search[s](t))}" target="_blank" rel="noopener">${esc(T('pl.search')(T('pl.src')[s]))} ↗</a>`;
    setPlaying(false);
  }
  async function playYoutube(t) {
    const id = t.liens?.youtube;
    if (!id) return fallback(t, 'youtube');
    tray.hidden = false;
    tray.className = 'pl-tray youtube';
    if (yt) return yt.loadVideoById(id);
    tray.innerHTML = '<div id="pl-yt"></div>';
    let YT;
    try { YT = await youtubeAPI(); } catch { return fallback(t, 'youtube'); }
    yt = new YT.Player('pl-yt', {
      width: 200, height: 200, videoId: id, host: 'https://www.youtube-nocookie.com',
      playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
      events: {
        onReady: (e) => e.target.playVideo(),
        onStateChange: (e) => {
          if (src !== 'youtube') return;
          if (e.data === 1) {
            setPlaying(true);
            clearInterval(ytTimer);
            ytTimer = setInterval(() => { try { setProgress(yt.getCurrentTime() / yt.getDuration()); } catch { /* pas prêt */ } }, 500);
          }
          if (e.data === 2) setPlaying(false);
          if (e.data === 0) next(true);
        },
      },
    });
  }

  function playIframe(url, h, cls) {
    tray.hidden = false;
    tray.className = `pl-tray ${cls}`;
    tray.innerHTML = `<iframe src="${esc(url)}" height="${h}" loading="lazy" allow="autoplay; encrypted-media; clipboard-write; fullscreen" title="${esc(T('pl.embed'))}"></iframe>`;
  }

  function afficher(t) {
    $('.pl-cov').innerHTML = t.pochette ? `<img src="${esc(t.pochette)}" alt="" width="44" height="44" />` : '';
    $('.pl-t b').textContent = t.titre;
    $('.pl-t span').textContent = t.artiste;
    onChange?.(i, playing);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: t.titre, artist: t.artiste, artwork: t.pochette ? [{ src: t.pochette, sizes: '250x250' }] : [] });
    }
  }

  async function play(k) {
    if (!tracks.length) return;
    const n = ++seq;
    // Sur iPhone, le SDK Spotify doit être « réveillé » dans la foulée du geste, avant toute attente.
    if (src === 'spotify') sp.player?.activateElement?.();
    i = (k + tracks.length) % tracks.length;
    const t = tracks[i];
    stopAll();
    say('');
    bar.classList.add('on');
    document.body.classList.add('has-pl');
    bar.classList.toggle('no-ctl', !ownControls());
    afficher(t);
    onChange?.(i, true);
    if (src === 'extrait') return playExtrait(t, n);
    if (src === 'spotify') return playSpotify(t, n);
    if (src === 'youtube') return playYoutube(t);
    if (src === 'deezer') { setPlaying(false); return playIframe(`https://widget.deezer.com/widget/auto/track/${encodeURIComponent(t.id)}?tracklist=false&autoplay=true`, 150, 'deezer'); }
    if (src === 'apple') {
      setPlaying(false);
      const u = t.liens?.apple && appleEmbed(t.liens.apple);
      return u ? playIframe(u, 175, 'apple') : fallback(t, 'apple');
    }
  }

  function next(auto) { if (auto && i === tracks.length - 1) { setPlaying(false); return; } play(i + 1); }

  function toggle() {
    if (i < 0) return play(0);
    if (src === 'extrait') return audio.paused ? audio.play().catch(() => {}) : audio.pause();
    if (src === 'spotify') { sp.player?.activateElement?.(); return sp.player?.togglePlay(); }
    if (src === 'youtube') return playing ? yt?.pauseVideo() : yt?.playVideo();
  }

  function close() {
    stopAll();
    try { sp.player?.pause(); } catch { /* pas prêt */ }
    clearInterval(sp.timer);
    tray.hidden = true; tray.innerHTML = '';
    yt = null;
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
    else if (a === 'choose') ouvrirChoix();
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('previoustrack', () => play(i - 1));
    navigator.mediaSession.setActionHandler('nexttrack', () => play(i + 1));
  }

  // À l'arrivée : retour de connexion Spotify, sinon proposer le choix une première fois.
  async function demarrer() {
    const r = await retourConnexion();
    if (r === 'ok') { setSource('spotify'); annonce(T('ch.spOk')); }
    else if (r === 'refus') { setSource('extrait'); annonce(T('ch.spRefus')); }
    else if (!localStorage.getItem(CLE_SOURCE)) ouvrirChoix();
    if (src === 'spotify' && spotifyConnecte()) initSpotify().catch((e) => spErreur(e.code || 'autre'));
    if (src === 'spotify' && !spotifyConnecte()) setSource('extrait');
    if (src === 'youtube' && !aYoutube()) setSource('extrait');
    labels();
  }
  let demarre = false;

  return {
    setTracks(list) {
      const ids = (list || []).map((t) => t.id).join();
      const neuf = ids !== tracks.map((t) => t.id).join();
      tracks = list || [];
      if (neuf) prefetch();
      if (!demarre) { demarre = true; demarrer(); }
    },
    play,
    toggleOrPlay(k) { if (k === i && bar.classList.contains('on')) toggle(); else play(k); },
    choisir: ouvrirChoix,
    refresh: labels,
  };
}
