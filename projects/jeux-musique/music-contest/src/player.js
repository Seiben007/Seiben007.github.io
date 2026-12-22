// Téléphone d'un joueur : profil DJ, choix de la musique, dessin, puis clavier d'impro et émojis.
import { connect, isLocal } from './net.js';
import { t, setLang, getLang } from './i18n.js';
import { h, icon, EMOJIS, logo } from './ui.js';
import { avatarEl, drawAvatar, randomAvatar, PARTS, PART_KEYS } from './avatar.js';
import { Engine, INSTRUMENTS, NOTE_NAMES, UNIVERSAL, keyName, jamMidis, drawingToEvents } from './music.js';
import { Board } from './board.js';
import { parseYouTube, embedUrl, videoTitle, cleanTitle, analyzeTitle } from './source.js';
import { listenWithMic } from './analyze.js';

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
  let ready = false; // profil validé : tant qu'il ne l'est pas, le PC affiche un joueur « en création »

  // Badge permanent avec le code de la salle et l'état de la connexion.
  const tag = h('div.room-tag', { role: 'status' }, h('i'), h('span', `${t('room')} `), h('b', code));
  document.body.append(tag);
  const setTag = (state) => { tag.dataset.state = state; tag.title = t(`net_${state}`); tag.querySelector('i').setAttribute('aria-label', t(`net_${state}`)); };
  setTag('connecting');

  const toHost = (m) => { if (net && hostPeer) net.send(m, hostPeer); };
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
        clearTimeout(slow); hostPeer = from; setTag('ok'); hello();
        if (ready && !view) screen(t('connecting'));
        return;
      }
      if (from !== hostPeer) return;
      if (m.t === 'view') { setLang(m.v.lang || getLang()); onView(m.v); }
      else if (m.t === 'collect' && m.round === view?.round) finish(true);
      else if (m.t === 'refused') { ready = true; screen(t(m.why === 'full' ? 'full' : m.why === 'kicked' ? 'kicked' : 'started'), true); }
    });
    // Après une coupure, on se présente à nouveau : le PC renvoie la vue à jour.
    net.onReconnect?.(() => { if (hostPeer) hello(); });
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && hostPeer) hello(); });
    net.onLeave((peer) => { if (peer === hostPeer) { hostPeer = null; view = null; setTag('lost'); if (ready) screen(t('hostLeft')); net.peers().forEach(ask); } });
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
    if (v.phase === 'pick' && prev?.phase === 'pick') return;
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
      case 'end': return root.replaceChildren(h('main.phone.center-all', avatarEl(profile.av, 120, 'av big'), h('h1', t('end')), remoteBar()));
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
    if (song.id) fillSong(box, true);
  }

  async function fillSong(box, keep) {
    const mode = view.keyMode;
    const frame = h('iframe.yt-mini', { src: embedUrl(song.id, song.start), allow: 'autoplay; encrypted-media', title: 'YouTube' });
    const title = h('input.field', { value: song.title, placeholder: t('titleLbl'), 'aria-label': t('titleLbl') });
    const status = h('div.status');
    const keyBox = h('div.keybox');
    const validate = h('button.btn.primary.big', { onclick: () => {
      song.title = title.value.trim();
      const key = mode === 'universal' ? UNIVERSAL : song.key || UNIVERSAL;
      song.msg = { t: 'song', song: { id: song.id, start: song.start, title: song.title, key, bpm: song.bpm } };
      toHost(song.msg);
      song.sent = true; pickedScreen();
    } }, t('validate'));
    box.replaceChildren(frame, mode === 'universal' ? null : h('label.lbl', t('titleLbl'), title), status, keyBox, validate);
    const showKey = () => {
      if (mode === 'universal') return;
      const roots = h('select.field', { 'aria-label': t('key') }, NOTE_NAMES[getLang()].map((n, i) => h('option', { value: i, selected: song.key?.root === i }, n)));
      const modes = h('select.field', { 'aria-label': t('key') }, ['major', 'minor'].map((m) => h('option', { value: m, selected: song.key?.mode === m }, keyName({ root: 0, mode: m }, getLang()).split(' ').slice(1).join(' '))));
      const sync = () => { song.key = { root: +roots.value, mode: modes.value }; };
      roots.onchange = modes.onchange = () => { sync(); engine.scale(song.key); };
      if (!song.key) sync();
      const bpm = h('b', `${song.bpm}`);
      const step = (d) => { song.bpm = Math.max(60, Math.min(180, song.bpm + d)); bpm.textContent = song.bpm; };
      keyBox.replaceChildren(
        h('div.krow', h('span.lbl', t('key')), roots, modes, h('button.btn.small', { onclick: () => { sync(); engine.scale(song.key); } }, t('tryScale'))),
        h('div.krow', h('span.lbl', t('tempo')), h('button.icon-btn.small', { 'aria-label': '−5 BPM', onclick: () => step(-5) }, '−'), bpm, h('span.muted', 'BPM'), h('button.icon-btn.small', { 'aria-label': '+5 BPM', onclick: () => step(5) }, '+')),
      );
    };
    const micBtn = () => h('button.btn.ghost', { html: `${icon.mic}<span>${t('listenMic')}</span>`, onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try {
        status.replaceChildren(h('p.muted', t('micOn')), h('div.bar', h('i')));
        const k = await listenWithMic(12, (p) => status.querySelector('.bar i')?.style.setProperty('width', `${p * 100}%`));
        song.key = { root: k.root, mode: k.mode }; song.src = 'mic';
        status.replaceChildren(h('p.ok', `${t('detected')} : ${keyName(song.key, getLang())}`));
        showKey();
      } catch { status.replaceChildren(h('p.err', t('noMatch'))); }
      b.disabled = false;
    } });
    const analyse = async () => {
      if (mode !== 'auto') { showKey(); if (mode === 'ear') status.replaceChildren(h('p.muted', t('chooseEar'))); return; }
      if (!title.value.trim()) { status.replaceChildren(h('p.err', t('noTitle')), micBtn(), h('p.small.muted', t('chooseEar'))); showKey(); title.focus(); return; }
      status.replaceChildren(h('p.muted.wait-dots', t('analyzing')));
      let res = null;
      try { res = await analyzeTitle(cleanTitle(title.value) || title.value, engine.ensure()); } catch { res = null; }
      if (res) {
        song.key = { root: res.root, mode: res.mode }; song.bpm = res.bpm; song.src = 'deezer'; song.match = res.match;
        status.replaceChildren(h('p.ok', `${t('detected')} : ${keyName(song.key, getLang())} · ${res.bpm} BPM`), res.match ? h('p.small.muted', `${t('from')} ${res.match}`) : null,
          h('button.btn.small.ghost', { onclick: analyse }, t('reanalyze')));
      } else {
        status.replaceChildren(h('p.err', t('noMatch')), micBtn(), h('p.small.muted', t('chooseEar')));
      }
      showKey();
    };
    title.addEventListener('change', () => { song.title = title.value.trim(); analyse(); });
    if (keep && song.title) { showKey(); if (song.match) status.replaceChildren(h('p.ok', `${t('detected')} : ${keyName(song.key, getLang())}`)); return; }
    const info = await videoTitle(song.id);
    if (info) { song.title = info.title; title.value = info.title; }
    analyse();
  }

  function pickedScreen() {
    root.replaceChildren(h('main.phone.center-all',
      avatarEl(profile.av, 120, 'av big'), h('h1', `${t('songOk')} ✓`), h('p.lead', song.title || ''),
      view.keyMode !== 'universal' && song.key ? h('p.muted', `${keyName(song.key, getLang())} · ${song.bpm} BPM`) : null,
      h('button.btn', { onclick: () => { song.sent = false; pickScreen(); } }, t('edit'))));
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
        const pb = engine.play(drawingToEvents(v.prev, v.key, v.bars), v.bpm, v.bars, { onEnd: () => { if (playing === pb) { playing = null; upd(); } } });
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
      h('span.key-tag', keyName(v.key, getLang())),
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
    const listenBtn = v.prev ? h('button.btn.small', { onclick: () => playEvents(drawingToEvents(v.prev, v.key, v.bars), true) }) : null;
    const updateListen = () => {
      if (!listenBtn) return;
      const left = v.listens ? v.listens - listensUsed : null;
      listenBtn.disabled = left === 0 && !playing;
      listenBtn.innerHTML = `${playing?.relay ? icon.stop : icon.ear}<span>${playing?.relay ? t('stop') : t('listenPrev')}${left != null ? ` · ${left ? t('listensLeft', left) : t('noListen')}` : ''}</span>`;
    };
    const mineBtn = h('button.btn.small.ghost', { onclick: () => playEvents(drawingToEvents(board.drawing, v.key, v.bars), false) });
    const updateMine = () => { mineBtn.innerHTML = `${playing && !playing.relay ? icon.stop : icon.play}<span>${playing && !playing.relay ? t('stop') : t('play')}</span>`; };
    const doneBtn = h('button.btn.primary.small', { onclick: () => finish(false) }, t('done'));
    const yt = v.song ? h('iframe.yt-strip', { src: embedUrl(v.song.id, v.song.start), allow: 'autoplay; encrypted-media', title: 'YouTube' }) : null;
    const sentLayer = h('div.sent-layer', h('p', t('sent')), h('button.btn', { onclick: () => { sentFinal = false; lastFinal = null; board.editable = true; toHost({ t: 'draw', round: v.round, d: board.drawing, final: false }); root.querySelector('.draw').classList.remove('locked'); } }, t('edit')));
    root.replaceChildren(h(`main.draw${sentFinal ? '.locked' : ''}`,
      h('div.draw-top', h('button.tool.icon.land-btn', { 'aria-label': t('landscape'), title: t('landscape'), html: icon.rotate, onclick: toggleLandscape }), h('p.prompt', v.round === 0 ? (v.song ? t('drawTitle0') : t('noSong')) : t('drawTitleN')), h('span.key-tag', keyName(v.key, getLang()))),
      tools,
      h('div.board-wrap', canvas, sentLayer),
      h('div.draw-bottom', yt, listenBtn, mineBtn, h('span.grow'), doneBtn),
      h('p.rotate-hint', t('rotate')),
    ));
    const keep = board?.drawing;
    board = new Board(canvas, { key: v.key, bars: v.bars, engine, onChange: () => { clearTimeout(draftT); draftT = setTimeout(() => toHost({ t: 'draw', round: v.round, d: board.drawing, final: false }), 1500); } });
    if (keep) board.drawing = keep;
    board.editable = !sentFinal;
    function setTool(id) { board.tool = id; root.querySelectorAll('.tool[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === id)); }
    setTool(allowed.find((i) => i.id === 'melody') ? 'melody' : allowed[0].id);
    function playEvents(ev, relay) {
      const same = playing && playing.relay === relay;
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
  let jamInst = 'melody';
  function revealScreen() {
    const v = view;
    root.replaceChildren(h('main.phone.reveal-phone',
      v.jam ? h('section.jam', h('p.muted', t('jam')), h('div.pads'), h('div.seg.jam-inst', ['melody', 'pluck', 'pad', 'strings', 'bass'].map((id) => h(`button${id === jamInst ? '.on' : ''}`, { onclick: (e) => { jamInst = id; e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, t(`i_${id}`))))) : null,
      v.emojis ? h('section.emojis', EMOJIS.map((e) => h('button.emo', { 'aria-label': `${t('react')} ${e}`, onclick: () => toHost({ t: 'emoji', e }) }, e))) : null,
      remoteBar(),
    ));
    updateJam();
  }
  function updateJam() {
    const pads = root.querySelector('.pads'); if (!pads || !view.key) return;
    const names = NOTE_NAMES[getLang()];
    pads.replaceChildren(...jamMidis(view.key).map((m, i) => {
      const b = h('button.pad', { 'aria-label': names[m % 12] }, h('b', names[m % 12]), h('small', i + 1));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); engine.hit(jamInst, m, jamInst === 'pad' || jamInst === 'strings' ? 0.8 : 0.4); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 160); });
      return b;
    }));
  }
  function remoteBar() {
    if (!view?.remote) return null;
    return h('div.remote',
      h('button.icon-btn', { 'aria-label': t('prev'), html: icon.prev, onclick: () => toHost({ t: 'remote', a: 'prev' }) }),
      h('button.icon-btn', { 'aria-label': t('pause'), html: icon.pause, onclick: () => toHost({ t: 'remote', a: 'toggle' }) }),
      h('button.icon-btn', { 'aria-label': t('next'), html: icon.next, onclick: () => toHost({ t: 'remote', a: 'next' }) }));
  }

  editProfile(true);
  join();
}
