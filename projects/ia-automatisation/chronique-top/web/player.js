// Lecteur de la chronique : une barre en bas de page pour écouter le top 10.
// - « Extraits » (par défaut) : l'extrait de 30 s fourni par Deezer, joué par la page elle-même (aucun compte).
// - Spotify, Deezer, Apple Music, YouTube Music : le lecteur officiel de la plateforme. Si l'on est connecté
//   à ce service dans ce navigateur, il joue le morceau entier ; sinon, son propre extrait.
// Aucune clé, aucun identifiant ne passe par le site. Les scripts des plateformes ne sont chargés
// que si l'utilisateur choisit la plateforme. Le choix est mémorisé dans ce navigateur.

const SOURCES = ['extrait', 'spotify', 'deezer', 'apple', 'youtube'];
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// L'API Deezer n'autorise pas les appels directs depuis une autre page, mais elle répond en JSONP.
// L'adresse de l'extrait expire au bout de quelques heures : on la redemande à chaque écoute.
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
  spotify: (t) => `https://open.spotify.com/search/${encodeURIComponent(`${t.titre} ${t.artiste}`)}`,
  apple: (t) => `https://music.apple.com/fr/search?term=${encodeURIComponent(`${t.titre} ${t.artiste}`)}`,
  youtube: (t) => `https://music.youtube.com/search?q=${encodeURIComponent(`${t.titre} ${t.artiste}`)}`,
};

// Les API Spotify et YouTube ne préviennent qu'une fois qu'elles sont prêtes : on garde la promesse.
let spotifyP = null, youtubeP = null;
const spotifyAPI = () => spotifyP || (spotifyP = new Promise((ok, ko) => {
  window.onSpotifyIframeApiReady = ok;
  loadScript('https://open.spotify.com/embed/iframe-api/v1').catch((e) => { spotifyP = null; ko(e); });
}));
const youtubeAPI = () => youtubeP || (youtubeP = new Promise((ok, ko) => {
  if (window.YT?.Player) return ok(window.YT);
  window.onYouTubeIframeAPIReady = () => ok(window.YT);
  loadScript('https://www.youtube.com/iframe_api').catch((e) => { youtubeP = null; ko(e); });
}));

export function createPlayer({ T, onChange }) {
  let tracks = [];
  let i = -1;
  let src = SOURCES.includes(localStorage.getItem('chronique-source')) ? localStorage.getItem('chronique-source') : 'extrait';
  let playing = false;
  const audio = new Audio();
  audio.preload = 'none';
  let spotify = null; // contrôleur de l'iFrame API Spotify
  let yt = null, ytTimer = 0; // lecteur YouTube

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
      <label class="pl-src"><span class="sr-only"></span><select></select></label>
      <button type="button" class="pl-b pl-x" data-a="close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
    </div>
    <p class="pl-msg" aria-live="polite"></p>`;
  document.body.append(bar);
  const $ = (q) => bar.querySelector(q);
  const tray = $('.pl-tray'), sel = $('select'), msg = $('.pl-msg'), prog = $('.pl-prog i');

  function labels() {
    bar.setAttribute('aria-label', T('pl.region'));
    $('[data-a=prev]').setAttribute('aria-label', T('pl.prev'));
    $('[data-a=next]').setAttribute('aria-label', T('pl.next'));
    $('[data-a=close]').setAttribute('aria-label', T('pl.close'));
    $('.pl-play').setAttribute('aria-label', playing ? T('pl.pause') : T('pl.play'));
    $('.pl-src .sr-only').textContent = T('pl.with');
    sel.innerHTML = SOURCES.map((s) => `<option value="${s}"${s === src ? ' selected' : ''}>${esc(T('pl.src')[s])}</option>`).join('');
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

  // Les lecteurs officiels Deezer et Apple Music gardent leurs propres boutons : on masque lecture/pause.
  const ownControls = () => src === 'extrait' || src === 'spotify' || src === 'youtube';

  function stopAll() {
    audio.pause();
    try { spotify?.pause(); } catch { /* lecteur pas encore prêt */ }
    try { yt?.pauseVideo?.(); } catch { /* idem */ }
    clearInterval(ytTimer);
    setProgress(0);
  }

  // --- chaque source ---
  // Adresses des extraits, demandées dès l'ouverture de la page : au clic, la lecture part tout de suite.
  // C'est indispensable sur téléphone, où le son n'est autorisé que dans la foulée immédiate d'un geste.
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
      // Lecture interrompue par le clic suivant : ce n'est pas une erreur.
      if (n !== seq || e?.name === 'AbortError') return;
      setPlaying(false);
      say(e?.name === 'NotAllowedError' ? T('pl.tap') : T('pl.noPreview'));
    }
  }

  function playIframe(url, h, cls) {
    tray.hidden = false;
    tray.className = `pl-tray ${cls}`;
    tray.innerHTML = `<iframe src="${esc(url)}" height="${h}" loading="lazy" allow="autoplay; encrypted-media; clipboard-write; fullscreen" title="${esc(T('pl.embed'))}"></iframe>`;
  }

  function fallback(t, s) {
    tray.hidden = false;
    tray.className = 'pl-tray link';
    tray.innerHTML = `<p>${esc(T('pl.notFound')(T('pl.src')[s]))}</p><a href="${esc(search[s](t))}" target="_blank" rel="noopener">${esc(T('pl.search')(T('pl.src')[s]))} ↗</a>`;
    setPlaying(false);
  }

  async function playSpotify(t) {
    const id = t.liens?.spotify;
    if (!id) return fallback(t, 'spotify');
    const uri = `spotify:track:${id}`;
    tray.hidden = false;
    tray.className = 'pl-tray spotify';
    if (!spotify) {
      tray.innerHTML = '<div id="pl-spotify"></div>';
      let API;
      try { API = await spotifyAPI(); } catch { return fallback(t, 'spotify'); }
      spotify = await new Promise((ok) => API.createController(document.getElementById('pl-spotify'), { uri, width: '100%', height: 80 }, ok));
      spotify.addListener('playback_update', (e) => {
        const { isPaused, position, duration } = e.data || {};
        if (src !== 'spotify') return;
        setProgress(duration ? position / duration : 0);
        setPlaying(!isPaused);
        if (duration && !isPaused && position >= duration - 400) next(true);
      });
    } else spotify.loadUri(uri);
    try { spotify.play(); } catch { /* la première lecture peut demander un clic dans le lecteur */ }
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
    // Le lecteur YouTube doit rester visible (au moins 200 × 200 px, conditions d'utilisation de YouTube).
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

  let seq = 0; // numéro de la dernière demande : les réponses des demandes dépassées sont ignorées
  async function play(k) {
    if (!tracks.length) return;
    const n = ++seq;
    i = (k + tracks.length) % tracks.length;
    const t = tracks[i];
    stopAll();
    say('');
    bar.classList.add('on');
    document.body.classList.add('has-pl');
    bar.classList.toggle('no-ctl', !ownControls());
    $('.pl-cov').innerHTML = t.pochette ? `<img src="${esc(t.pochette)}" alt="" width="44" height="44" />` : '';
    $('.pl-t b').textContent = t.titre;
    $('.pl-t span').textContent = t.artiste;
    onChange?.(i, true);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: t.titre, artist: t.artiste, artwork: t.pochette ? [{ src: t.pochette, sizes: '250x250' }] : [] });
    }
    if (src === 'extrait') return playExtrait(t, n);
    if (src === 'spotify') return playSpotify(t);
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
    if (src === 'spotify') return spotify?.togglePlay();
    if (src === 'youtube') return playing ? yt?.pauseVideo() : yt?.playVideo();
  }

  function close() {
    stopAll();
    tray.hidden = true; tray.innerHTML = '';
    spotify = null; yt = null;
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
  sel.addEventListener('change', () => {
    src = sel.value;
    localStorage.setItem('chronique-source', src);
    // Changer de plateforme repart d'un lecteur neuf
    stopAll();
    tray.innerHTML = ''; spotify = null; yt = null;
    if (i >= 0) play(i);
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('previoustrack', () => play(i - 1));
    navigator.mediaSession.setActionHandler('nexttrack', () => play(i + 1));
  }

  return {
    setTracks(list) {
      const ids = (list || []).map((t) => t.id).join();
      if (ids !== tracks.map((t) => t.id).join()) { tracks = list || []; prefetch(); }
      else tracks = list || [];
    },
    play,
    toggleOrPlay(k) { if (k === i && bar.classList.contains('on')) toggle(); else play(k); },
    refresh: labels,
  };
}
