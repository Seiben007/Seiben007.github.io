// Téléphone d'un joueur : profil DJ, choix de la musique, dessin, puis clavier d'impro et émojis.
import { connect, isLocal } from './net.js';
import { t, setLang, getLang } from './i18n.js';
import { h, icon, EMOJIS, logo } from './ui.js';
import { avatarEl, drawAvatar, randomAvatar, PARTS, PART_KEYS } from './avatar.js';
import { Engine, INSTRUMENTS, NOTE_NAMES, jamMidis, drawingToEvents, STYLE_IDS } from './music.js';
import { Board } from './board.js';
import { parseYouTube, embedUrl, songTitle } from './source.js';

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

export function startPlayer(root, code) {
  const engine = new Engine();
  // Identifiant du joueur, gardé pour revenir dans la partie après un rechargement.
  // En mode test (?local), chaque onglet est un joueur différent : on le garde par onglet.
  const idStore = isLocal ? sessionStorage : localStorage;
  const pid = idStore.getItem(`mc-pid-${code}`) || Math.random().toString(36).slice(2, 12);
  try { idStore.setItem(`mc-pid-${code}`, pid); } catch { /* stockage indisponible */ }
  let profile = load('mc-profile', null);
  let net = null, hostPeer = null, view = null, task = null, board = null, playing = null, raf = 0, draftT = 0, sentFinal = false, listensUsed = 0;
  let song = null; // musique choisie pendant la phase de choix
  let lastFinal = null, lastResend = 0;
  let onRefrain = null; // réponse du PC au bonus Refrain
  let ready = false; // profil validé : tant qu'il ne l'est pas, le PC affiche un joueur « en création »

  // Badge permanent avec le code de la salle et l'état de la connexion.
  const tag = h('div.room-tag', { role: 'status' }, h('i'), h('span', `${t('room')} `), h('b', code));
  document.body.append(tag);
  const setTag = (state) => { tag.dataset.state = state; tag.title = t(`net_${state}`); tag.querySelector('i').setAttribute('aria-label', t(`net_${state}`)); };
  setTag('connecting');

  // Un envoi ne doit jamais bloquer un bouton : s'il échoue, le message est renvoyé à la prochaine vue du PC.
  const toHost = (m) => { try { if (net && hostPeer) net.send(m, hostPeer); } catch (e) { console.warn('[music-contest]', e); } };
  const hello = () => toHost(ready ? { t: 'hello', pid, ready, name: profile.name, av: profile.av } : { t: 'hello', pid, ready });

  /* ---------- Profil ---------- */
  function editProfile(first) {
    const p = profile ? { name: profile.name, av: { ...profile.av } } : { name: '', av: randomAvatar() };
    const cv = avatarEl(p.av, 168, 'av big');
    const redraw = () => drawAvatar(cv, p.av);
    const parts = PART_KEYS.map((k) => h('div.part',
      h('button.arrow', { 'aria-label': `${t(`p_${k}`)} −`, html: icon.prev, onclick: () => { p.av[k] = ((p.av[k] | 0) - 1 + PARTS[k]) % PARTS[k]; redraw(); } }),
      h('span', t(`p_${k}`)),
      h('button.arrow', { 'aria-label': `${t(`p_${k}`)} +`, html: icon.next, onclick: () => { p.av[k] = ((p.av[k] | 0) + 1) % PARTS[k]; redraw(); } })));
    const name = h('input.field', { maxlength: 16, placeholder: t('name'), value: p.name, autocomplete: 'nickname', enterkeyhint: 'done' });
    root.replaceChildren(h('main.phone.profile',
      logo('sm'),
      h('div.av-wrap', cv, h('button.icon-btn.dice', { 'aria-label': t('random'), html: icon.dice, onclick: () => { p.av = randomAvatar(); redraw(); } })),
      name,
      h('div.parts', parts),
      h('button.btn.primary.big', { onclick: () => {
        p.name = name.value.trim().slice(0, 16) || `DJ ${Math.floor(Math.random() * 90 + 10)}`;
        profile = p; store('mc-profile', profile); ready = true;
        hello(); render();
      } }, t('ready')),
    ));
  }

  /* ---------- Connexion ---------- */
  let lostTimer = null;
  async function join() {
    net = await connect(code);
    // Le PC s'annonce à l'ouverture de la connexion, mais ce premier message peut se perdre
    // si le téléphone n'est pas encore prêt : on redemande donc « qui est l'hôte ? » tant qu'il ne répond pas.
    const ask = (peer) => { if (!hostPeer) net.send({ t: 'who' }, peer); };
    setInterval(() => { if (!hostPeer) net.peers().forEach(ask); }, 2000);
    const slow = setTimeout(() => { if (!hostPeer) { setTag('lost'); if (ready) screen(t('stillSearching'), true); } }, 25000);
    net.onJoin((peer) => { ask(peer); setTimeout(() => ask(peer), 600); });
    net.onMsg((m, from) => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'host') {
        if (m.code && m.code !== code) return;
        if (hostPeer === from) return;
        clearTimeout(slow); clearTimeout(lostTimer); hostPeer = from; setTag('ok'); hello();
        if (ready && !view && !root.querySelector('main.pick')) screen(t('connecting'));
        return;
      }
      if (from !== hostPeer) return;
      if (m.t === 'view') { setLang(m.v.lang || getLang()); onView(m.v); }
      else if (m.t === 'collect' && m.round === view?.round) finish(true);
      else if (m.t === 'refrain' && m.round === view?.round) onRefrain?.(m);
      else if (m.t === 'refused') { ready = true; screen(t(m.why === 'full' ? 'full' : m.why === 'kicked' ? 'kicked' : 'started'), true); }
    });
    // Après une coupure, on se présente à nouveau : le PC renvoie la vue à jour.
    net.onReconnect?.(() => { if (hostPeer) hello(); });
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && hostPeer) hello(); });
    // Le téléphone coupe souvent la connexion quand on va copier un lien dans l'appli YouTube.
    // On garde donc l'écran en place quelques secondes : le PC est en général retrouvé entre-temps,
    // et ce qu'on était en train de faire (lien collé, bouton Valider) n'est pas effacé.
    net.onLeave((peer) => {
      if (peer !== hostPeer) return;
      hostPeer = null; setTag('lost'); net.peers().forEach(ask);
      clearTimeout(lostTimer);
      lostTimer = setTimeout(() => { if (!hostPeer) { view = null; if (ready) screen(t('hostLeft')); } }, 8000);
    });
  }

  function screen(text, retry) {
    stopAudio();
    root.replaceChildren(h('main.phone.center-all',
      profile ? avatarEl(profile.av, 120, 'av big') : null,
      h('p.lead', text),
      retry ? h('button.btn', { onclick: () => location.reload() }, t('back')) : null));
  }

  function onView(v) {
    const prev = view; view = v;
    // Le PC n'a pas reçu ce qu'on a validé (connexion coupée à ce moment-là) : on le renvoie.
    if (Date.now() - lastResend > 3000) {
      if (v.phase === 'pick' && !v.done && song?.sent && song.msg) { lastResend = Date.now(); toHost(song.msg); }
      if (v.phase === 'draw' && v.submitted === false && lastFinal && lastFinal.task === v.task) { lastResend = Date.now(); const { task: _, ...m } = lastFinal; toHost(m); }
    }
    if (!ready) return; // le profil est encore en cours de création
    if (v.phase === 'draw' && prev?.task === v.task && board) { return; } // même tour : on garde le dessin
    if (v.phase === 'listen' && prev?.phase === 'listen' && prev.task === v.task && root.querySelector('.listen')) return; // la vidéo continue
    if (v.phase === 'reveal' && prev?.phase === 'reveal' && root.querySelector('.jam')) { updateJam(); return; }
    if (v.phase === 'pick' && prev?.phase === 'pick') { if (root.querySelector('.picked')) pickedState(); return; }
    if (v.phase === 'countdown' && prev?.phase === 'countdown' && root.querySelector('.cd-phone')) { root.querySelector('.cd-phone b').textContent = v.n; return; }
    render();
  }

  function render() {
    stopAudio();
    if (board && view?.phase !== 'draw') { board.destroy(); board = null; task = null; }
    const v = view;
    if (!v) return screen(t('connecting'));
    switch (v.phase) {
      case 'lobby': return root.replaceChildren(h('main.phone.center-all',
        avatarEl(profile.av, 150, 'av big'), h('h1', profile.name), h('p.lead', t('waitHost')),
        h('button.btn', { onclick: () => editProfile(false) }, t('editProfile'))));
      case 'pick': return v.done && song?.sent ? pickedScreen() : pickScreen();
      case 'listen': return listenScreen();
      case 'draw': return drawScreen();
      case 'reveal': return revealScreen();
      case 'countdown': return root.replaceChildren(h('main.phone.center-all.cd-phone',
        h('span.cd-ico', { 'aria-hidden': 'true' }, '🎧'), h('h1', t('cdLead')), h('b.cd-small', { 'aria-live': 'assertive' }, String(v.n || 3))));
      case 'end': return root.replaceChildren(h('main.phone.center-all', avatarEl(profile.av, 120, 'av big'), h('h1', t('end'))));
      default: return screen(v.submitted === false ? t('waitHost') : t('sent'));
    }
  }

  /* ---------- Choix de la musique ---------- */
  function pickScreen() {
    song = song || { id: null, start: 0, title: '', key: null, bpm: 100, src: null };
    const box = h('div.pick-body');
    const input = h('input.field', { placeholder: t('paste'), inputmode: 'url', autocomplete: 'off', value: song.id ? `https://youtu.be/${song.id}` : '' });
    const err = h('p.err');
    const searchBtn = h('a.btn.ghost', { href: 'https://www.youtube.com/', target: '_blank', rel: 'noopener' }, t('searchYT'));
    input.addEventListener('input', () => {
      const q = input.value.trim();
      const yt = parseYouTube(q);
      searchBtn.href = yt || !q ? 'https://www.youtube.com/' : `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      err.textContent = q && !yt && /https?:|\.com|\.be/.test(q) ? t('badLink') : '';
      if (yt && yt.id !== song.id) { song = { ...song, id: yt.id, start: yt.start, title: '', key: null, src: null, match: '' }; fillSong(box); }
    });
    root.replaceChildren(h('main.phone.pick',
      h('h1', t('pickTitle')), h('p.muted', t('pickHint')),
      h('div.row', input), h('div.row', searchBtn), err, box));
    if (song.id) fillSong(box);
  }

  // Le joueur choisit seulement la vidéo. Le PC trouve lui-même la tonalité et le tempo, sans rien afficher.
  async function fillSong(box) {
    const frame = h('iframe.yt-mini', { src: embedUrl(song.id, song.start), allow: 'autoplay; encrypted-media', title: 'YouTube' });
    const validate = h('button.btn.primary.big', { type: 'button', onclick: () => {
      song.msg = { t: 'song', song: { id: song.id, start: song.start, title: song.title } };
      song.sent = true; pickedScreen();
      toHost(song.msg);
    } }, t('validate'));
    // Le bouton passe avant la vidéo : il reste visible au-dessus du clavier du téléphone, qu'on ferme aussitôt.
    box.replaceChildren(validate, frame);
    document.activeElement?.blur?.();
    requestAnimationFrame(() => validate.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    if (!song.title) { const id = song.id, tt = await songTitle(id); if (song.id === id && tt) { song.title = tt; if (song.sent) { song.msg.song.title = tt; toHost(song.msg); } } }
  }

  function pickedScreen() {
    root.replaceChildren(h('main.phone.center-all.picked',
      avatarEl(profile.av, 120, 'av big'), h('h1', `${t('songOk')} ✓`), h('p.lead', song.title || ''),
      h('p.pick-state', { role: 'status' }),
      h('button.btn', { onclick: () => { song.sent = false; pickScreen(); } }, t('edit'))));
    pickedState();
  }
  // le PC dit où en est l'analyse de la musique choisie
  function pickedState() {
    const el = root.querySelector('.pick-state'); if (!el) return;
    const st = view?.state || 'analyzing';
    el.dataset.state = st;
    el.textContent = t(st === 'ready' ? 'stReady' : st === 'failed' ? 'stFailed' : 'stAnalyzing');
    root.querySelector('.picked h1').textContent = st === 'failed' ? '⚠︎' : `${t('songOk')} ✓`;
  }

  /* ---------- Dessin ---------- */
  /* ---------- Écoute avant de dessiner ---------- */
  function listenScreen() {
    const v = view;
    if (task !== v.task) { task = v.task; listensUsed = 0; sentFinal = false; lastFinal = null; }
    const first = v.round === 0;
    let media;
    if (first) {
      media = v.song ? h('iframe.yt-big', { src: embedUrl(v.song.id, v.song.start), allow: 'autoplay; encrypted-media', title: 'YouTube' }) : h('p.muted', t('noSong'));
    } else {
      const eq = h('div.mini-eq', { 'aria-hidden': 'true' }, Array.from({ length: 12 }, (_, i) => h('i', { style: { '--d': `${-i * 0.13}s` } })));
      const btn = h('button.btn.primary.big.play-relay');
      const upd = () => {
        const left = v.listens ? v.listens - listensUsed : null;
        btn.disabled = left === 0 && !playing;
        btn.innerHTML = `${playing ? icon.stop : icon.play}<span>${playing ? t('stop') : t('playRelay')}${left != null ? ` · ${left ? t('listensLeft', left) : t('noListen')}` : ''}</span>`;
        eq.classList.toggle('on', !!playing);
      };
      btn.onclick = () => {
        if (playing) { stopAudio(); return upd(); }
        if (v.listens && listensUsed >= v.listens) return;
        listensUsed++;
        const pb = engine.play(drawingToEvents(v.prev, v.key, v.bars, v.groove), v.bpm, v.bars, { onEnd: () => { if (playing === pb) { playing = null; upd(); } } });
        playing = pb; upd();
      };
      upd();
      media = h('div.relay-box', eq, btn);
    }
    const readyBtn = h('button.btn.big.ready-btn', { onclick: () => { toHost({ t: 'ready', round: v.round }); readyBtn.disabled = true; readyBtn.textContent = '✓'; note.hidden = false; } }, t('readyBtn'));
    const note = h('p.muted.small', { hidden: !v.ready }, t('readyWait'));
    if (v.ready) { readyBtn.disabled = true; readyBtn.textContent = '✓'; }
    root.replaceChildren(h('main.phone.listen',
      h('span.kick', t('roundOf', v.round + 1, v.total)),
      h('h1', t(first ? 'listenTitle0' : 'listenTitleN')),
      h('p.muted', t(first ? 'listenHint0' : 'listenHintN')),
      media,
      readyBtn, note,
    ));
  }

  // Bouton « Paysage » : plein écran + rotation verrouillée si le téléphone le permet,
  // sinon l'écran de dessin est tourné d'un quart de tour (iPhone).
  async function toggleLandscape() {
    if (document.body.classList.contains('force-land')) { document.body.classList.remove('force-land'); board?.resize(); return; }
    if (screen.orientation?.type?.startsWith('landscape')) { try { await screen.orientation.unlock?.(); await document.exitFullscreen?.(); } catch { /* rien */ } return; }
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
    } catch {
      document.body.classList.add('force-land');
    }
    setTimeout(() => board?.resize(), 300);
  }

  function drawScreen() {
    const v = view;
    if (task !== v.task) { task = v.task; sentFinal = !!v.submitted; listensUsed = 0; board?.destroy(); board = null; }
    const canvas = h('canvas.board');
    const allowed = INSTRUMENTS.filter((i) => v.instruments.includes(i.id));
    const tools = h('div.tools',
      allowed.map((ins) => h('button.tool', { 'data-tool': ins.id, style: { '--c': ins.color }, onclick: () => setTool(ins.id) }, h('i'), h('span', t(`i_${ins.id}`)))),
      h('button.tool.icon', { 'data-tool': 'eraser', 'aria-label': t('eraser'), html: icon.eraser, onclick: () => setTool('eraser') }),
      h('button.tool.icon', { 'aria-label': t('undo'), html: icon.undo, onclick: () => board.undo() }),
      h('button.tool.icon', { 'aria-label': t('clear'), html: icon.trash, onclick: () => board.clear() }),
    );
    const listenBtn = v.prev ? h('button.btn.small', { onclick: () => playEvents(drawingToEvents(v.prev, v.key, v.bars, v.groove), true) }) : null;
    const updateListen = () => {
      if (!listenBtn) return;
      const left = v.listens ? v.listens - listensUsed : null;
      listenBtn.disabled = left === 0 && !playing;
      listenBtn.innerHTML = `${playing?.relay ? icon.stop : icon.ear}<span>${playing?.relay ? t('stop') : t('listenPrev')}${left != null ? ` · ${left ? t('listensLeft', left) : t('noListen')}` : ''}</span>`;
    };
    // Mon dessin tourne en boucle tant qu'on ne l'arrête pas : on continue à dessiner pendant la lecture,
    // et un trait ajouté s'entend dès que la tête de lecture passe dessus.
    const mineBtn = h('button.btn.small.ghost', { onclick: () => playMine() });
    const updateMine = () => { const on = playing?.live; mineBtn.innerHTML = `${on ? icon.stop : icon.play}<span>${on ? t('stop') : t('play')}</span>`; mineBtn.classList.toggle('on', !!on); };
    let evSig = '', evCache = [];
    const liveEvents = () => {
      const sig = board ? `${board.style}:${board.strokes.length}:${board.strokes.reduce((n, x) => n + x.p.length, 0)}:${board.strokes.at(-1)?.p.at(-1)}` : '';
      if (sig !== evSig) { evSig = sig; evCache = board ? drawingToEvents({ strokes: board.strokes, style: board.style }, v.key, v.bars, v.groove) : []; }
      return evCache;
    };
    function playMine() {
      const was = playing?.live;
      stopAudio();
      if (!was) {
        const pb = engine.playLive(liveEvents, v.bpm, v.bars);
        playing = pb;
        const loop = () => { if (playing !== pb) return; board?.setPlayhead(pb.pos()); raf = requestAnimationFrame(loop); };
        raf = requestAnimationFrame(loop);
      }
      updateListen(); updateMine();
    }
    const doneBtn = h('button.btn.primary.small', { onclick: () => finish(false) }, t('done'));
    // Bonus Refrain : le PC ajoute tout seul la ligne chantée de la musique d'origine, avec l'instrument Voix
    let refrainState = v.refrainUsed ? 'done' : 'idle';
    const refrainBtn = v.refrains || v.refrainUsed ? h('button.btn.small.refrain-btn', { onclick: () => {
      if (refrainState !== 'idle' || sentFinal) return;
      refrainState = 'wait'; updRefrain(); toHost({ t: 'refrain', round: v.round });
    } }) : null;
    const updRefrain = () => {
      if (!refrainBtn) return;
      refrainBtn.disabled = refrainState !== 'idle';
      refrainBtn.innerHTML = `<span aria-hidden="true">🎤</span><span>${refrainState === 'wait' ? t('refrainWait') : refrainState === 'done' ? t('refrainDone') : `${t('refrain')}${v.refrains < 99 ? ` · ${v.refrains}` : ''}`}</span>`;
      refrainBtn.title = t('refrainHint');
    };
    onRefrain = (m) => {
      if (m.fail) { refrainState = m.fail === 'used' ? 'done' : 'idle'; updRefrain(); if (m.fail === 'none') refrainBtn?.after?.(h('span.refrain-err', { role: 'status' }, t('refrainNone2'))); setTimeout(() => root.querySelector('.refrain-err')?.remove(), 5000); return; }
      if (!board || !Array.isArray(m.strokes)) return;
      board.snapshot();
      board.strokes.push(...m.strokes.map((x) => ({ i: 'voice', p: x.p.slice() })));
      board.paint(); board.onChange?.();
      refrainState = 'done'; updRefrain();
      engine.ensure();
    };
    updRefrain();
    const yt = v.song ? h('iframe.yt-strip', { src: embedUrl(v.song.id, v.song.start), allow: 'autoplay; encrypted-media', title: 'YouTube' }) : null;
    const sentLayer = h('div.sent-layer', h('p', t('sent')), h('button.btn', { onclick: () => { sentFinal = false; lastFinal = null; board.editable = true; toHost({ t: 'draw', round: v.round, d: board.drawing, final: false }); root.querySelector('.draw').classList.remove('locked'); } }, t('edit')));
    // Tableau vide : une ligne qui se dessine toute seule montre le geste, puis s'efface au premier trait
    const hint = h('div.board-hint', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 200 60"><path d="M6 44 C 30 44, 34 16, 58 16 S 86 40, 110 34 S 150 8, 194 14" /></svg>' }, h('span', t('boardHint')));
    // Style de batterie : choisi par le joueur (proposé d'après le morceau)
    const styleSel = h('select.style-sel', { 'aria-label': t('drumStyle'), title: t('drumStyle'), onchange: () => { board.style = styleSel.value; board.onChange?.(); if (playing?.live) { /* la boucle suit toute seule */ } } },
      STYLE_IDS.map((id) => h('option', { value: id }, `🥁 ${t('st_' + id)}`)));
    root.replaceChildren(h(`main.draw${sentFinal ? '.locked' : ''}`,
      h('div.draw-top', styleSel, h('button.tool.icon.land-btn', { 'aria-label': t('landscape'), title: t('landscape'), html: icon.rotate, onclick: toggleLandscape }), h('p.prompt', v.round === 0 ? (v.song ? t('drawTitle0') : t('noSong')) : t('drawTitleN'))),
      tools,
      h('div.board-wrap', canvas, hint, sentLayer),
      h('div.draw-bottom', yt, listenBtn, mineBtn, refrainBtn, h('span.grow'), doneBtn),
      h('p.rotate-hint', t('rotate')),
    ));
    const keep = board?.drawing;
    board = new Board(canvas, { key: v.key, bars: v.bars, groove: v.groove, engine, onChange: () => { clearTimeout(draftT); draftT = setTimeout(() => toHost({ t: 'draw', round: v.round, d: board.drawing, final: false }), 1500); } });
    if (keep) board.drawing = keep;
    if (!board.style) board.style = STYLE_IDS.includes(v.groove?.style) ? v.groove.style : 'pop';
    styleSel.value = board.style;
    const syncHint = () => hint.classList.toggle('gone', !!board.strokes.length || sentFinal);
    syncHint();
    canvas.addEventListener('pointerdown', () => hint.classList.add('gone'));
    const onCh = board.onChange; board.onChange = () => { onCh(); syncHint(); };
    board.editable = !sentFinal;
    function setTool(id) { board.tool = id; board.paint(); root.querySelectorAll('.tool[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === id)); }
    setTool(allowed.find((i) => i.id === 'melody') ? 'melody' : allowed[0].id);
    function playEvents(ev, relay) {
      const same = playing && !playing.live && playing.relay === relay;
      stopAudio();
      if (same) { updateListen(); updateMine(); return; }
      if (relay) { if (v.listens && listensUsed >= v.listens) return; listensUsed++; }
      const pb = engine.play(ev, v.bpm, v.bars, { onEnd: () => { if (playing === pb) { playing = null; board?.setPlayhead(null); updateListen(); updateMine(); } } });
      pb.relay = relay; playing = pb;
      const loop = () => { if (playing !== pb) return; const p = (engine.now - pb.start) / pb.duration; board?.setPlayhead(p >= 0 && p <= 1 ? p : null); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
      updateListen(); updateMine();
    }
    updateListen(); updateMine();
  }

  function finish(forced) {
    if (!board || view?.phase !== 'draw') return;
    clearTimeout(draftT);
    lastFinal = { t: 'draw', round: view.round, d: board.drawing, final: true, task: view.task };
    toHost(lastFinal);
    sentFinal = true; board.editable = false;
    stopAudio();
    root.querySelector('.draw')?.classList.add('locked');
    if (forced) { root.querySelector('.sent-layer button')?.remove(); }
  }

  function stopAudio() { playing?.stop(); playing = null; cancelAnimationFrame(raf); board?.setPlayhead?.(null); }

  /* ---------- Révélation : clavier d'impro et émojis ---------- */
  function revealScreen() {
    const v = view;
    root.replaceChildren(h('main.phone.reveal-phone',
      v.jam ? h('section.jam', h('p.muted', t('jam')), h('div.pads')) : null,
      v.emojis ? h('section.emojis', EMOJIS.map((e) => h('button.emo', { 'aria-label': `${t('react')} ${e}`, onclick: () => toHost({ t: 'emoji', e }) }, e))) : null,
    ));
    updateJam();
  }
  function updateJam() {
    const pads = root.querySelector('.pads'); if (!pads || !view.key) return;
    const names = NOTE_NAMES[getLang()];
    // 16 touches : 8 notes de la gamme en arpège en haut, les mêmes à la basse en dessous (sans le dire : on l'entend).
    const pad = (inst, m, i) => {
      const b = h(`button.pad.${inst === 'bass' ? 'low' : 'high'}`, { 'aria-label': names[m % 12] }, h('b', names[m % 12]), h('small', (i % 8) + 1));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); engine.hit(inst, m, 0.45); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 160); });
      return b;
    };
    const ms = jamMidis(view.key);
    pads.replaceChildren(...ms.map((m, i) => pad('melody', m, i)), ...ms.map((m, i) => pad('bass', m, i + 8)));
  }
  editProfile(true);
  join();
}
