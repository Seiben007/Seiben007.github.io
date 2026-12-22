// Écran de la partie (PC ou télé). Il arbitre tout : salon, chronos, passage des dessins
// d'un joueur à l'autre, puis la révélation. Les téléphones ne parlent qu'à lui.
import { connect, isLocal } from './net.js';
import { t, setLang, getLang } from './i18n.js';
import { h, qrSvg, shuffle, fmtTime, icon, EMOJIS, logo, equalizer } from './ui.js';
import { avatarEl } from './avatar.js';
import { newBot, botSong, compose, imitate, withSkill, LEVELS } from './bots.js';
import { transcribe, grooveOf } from './transcribe.js';
import { parseYouTube, songTitle } from './source.js';
import { similarity } from './score.js';
import { analyzeBuffer } from './analyze.js';
import { ai, prepareAi, listenAi, onAi, stopAi } from './ai.js';
import { canCapture, captureOn, askCapture, stopCapture, listenVideo, onCaptureChange } from './capture.js';
import { Engine, INSTRUMENTS, UNIVERSAL, keyName, drawingToEvents, rowsOf, instId, styleOf, STYLE_IDS } from './music.js';
import { paintBoard } from './board.js';
import { embedUrl, thumbUrl } from './source.js';

export const DEFAULTS = { listenYT: 120, listenRelay: 45, draw: 180, pick: 120, relays: 0, bars: 4, tempo: 0, keyMode: 'auto', listens: 0, refrains: 1, original: 30, reveal: 'auto', emojis: true, jam: true, names: true, max: 20, lang: getLang(), instruments: INSTRUMENTS.map((i) => i.id) };
const OPTS = [
  ['listenYT', 'o_listenYT', [120, 150, 180, 240], (v) => (v % 60 ? `${t('min', Math.floor(v / 60))} ${v % 60}` : t('min', v / 60))],
  ['listenRelay', 'o_listenRelay', [20, 30, 45, 60, 90], (v) => t('sec', v)],
  ['draw', 'o_draw', [90, 120, 180, 240, 300, 420], (v) => (v % 60 ? t('sec', v) : t('min', v / 60))],
  ['relays', 'o_relays', [0, 1, 2, 3, 4, 5, 6, 8], (v) => (v ? String(v) : t('all'))],
  ['pick', 'o_pick', [60, 120, 180, 0], (v) => (v ? t('min', v / 60) : t('noLimit'))],
  ['bars', 'o_bars', [2, 4, 8], (v) => t('bars', v)],
  ['tempo', 'o_tempo', [0, 80, 100, 120, 140], (v) => (v ? t('bpm', v) : t('auto'))],
  ['keyMode', 'o_key', ['auto', 'universal'], (v) => t(`k_${v}`)],
  ['listens', 'o_listen', [0, 1, 2, 3, 5], (v) => (v ? t('times', v) : t('unlimited'))],
  ['refrains', 'o_refrains', [0, 1, 2, 3, 99], (v) => (v === 99 ? t('unlimited') : v ? t('times', v) : t('off'))],
  ['original', 'o_original', [15, 30, 45, 60], (v) => t('sec', v)],
  ['reveal', 'o_reveal', ['auto', 'manual'], (v) => t(v)],
  ['emojis', 'o_emojis', [true, false], (v) => t(v ? 'on' : 'off')],
  ['jam', 'o_jam', [true, false], (v) => t(v ? 'on' : 'off')],
  ['names', 'o_names', [true, false], (v) => t(v ? 'on' : 'off')],
  ['max', 'o_maxPlayers', [8, 12, 16, 20, 24], String],
  ['lang', 'o_lang', ['fr', 'en'], (v) => (v === 'fr' ? 'Français' : 'English')],
];
const MIN_PLAYERS = 3;
const rnd = (a, b) => a + Math.random() * (b - a);

export async function startHost(root, code) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(`mc-host-${code}`) || 'null'); } catch { return null; } })();
  const H = saved || { code, phase: 'lobby', settings: { ...DEFAULTS }, players: [], order: [], chains: [], round: 0, rv: null };
  H.settings = { ...DEFAULTS, ...H.settings };
  // anciennes parties : « cordes » et « arpège » sont devenus la mélodie
  { const ok = INSTRUMENTS.map((i) => i.id), mine = new Set((H.settings.instruments || []).map(instId)); H.settings.instruments = ok.filter((i) => mine.has(i)); if (!H.settings.instruments.length) H.settings.instruments = ok; }
  H.used = H.used || {}; // bonus Refrain utilisés par joueur
  H.players.forEach((p) => { if (p.bot) p.online = true; }); // les bots ne se déconnectent jamais
  setLang(H.settings.lang);
  const peerOf = new Map(); // pid → peer
  const pidOf = new Map(); // peer → pid
  const drafts = new Map(), submitted = new Set(), listened = new Set(), refrained = new Set();
  let deadTotal = 1;
  let deadline = null, timer = null, collecting = false;
  const engine = new Engine();
  const save = () => { try { localStorage.setItem(`mc-host-${code}`, JSON.stringify({ ...H, players: H.players.map((p) => ({ ...p, online: false })) })); } catch { /* quota */ } };

  const net = await connect(code, { host: true });
  const player = (pid) => H.players.find((p) => p.pid === pid);
  const online = () => H.players.filter((p) => p.online);
  const send = (pid, msg) => { const peer = peerOf.get(pid); if (peer) net.send(msg, peer); };
  const N = () => H.order.length;
  // Personne ne travaille sur sa propre musique : au tour r, le joueur i travaille la musique du joueur i - r - 1.
  // Chaque musique est donc redessinée au plus N - 1 fois (1 version depuis YouTube + les relais).
  const totalRounds = () => Math.max(1, Math.min(N() - 1, 1 + (H.settings.relays || N())));
  const chainKey = (c) => (H.settings.keyMode === 'universal' || !c.song?.key ? UNIVERSAL : c.song.key);
  // rythme de batterie du morceau ; sans relevé, au moins un style d'après le tempo
  const chainGroove = (c) => (!c.song ? null : c.song.groove || (c.song.gfb ||= { style: styleOf(null, chainBpm(c)) }));
  const chainBpm = (c) => H.settings.tempo || Math.max(70, Math.min(160, c.song?.bpm || 100));
  const taskOf = (pid, r = H.round) => { const i = H.order.indexOf(pid); return i < 0 ? -1 : (i - r - 1 + N() * 8) % N(); }; // chaîne travaillée par ce joueur

  /* ---------- Réseau ---------- */
  net.onJoin((peer) => net.send({ t: 'host', code }, peer));
  net.onLeave((peer) => {
    const pid = pidOf.get(peer); pidOf.delete(peer);
    if (!pid || peerOf.get(pid) !== peer) return;
    peerOf.delete(pid);
    const p = player(pid); if (p) p.online = false;
    if (H.phase === 'lobby') H.players = H.players.filter((x) => x.pid !== pid);
    refresh();
  });
  const lastEmoji = new Map();
  net.onMsg((m, peer) => {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'who') return net.send({ t: 'host', code }, peer);
    if (m.t === 'hello') return hello(m, peer);
    const pid = pidOf.get(peer), p = pid && player(pid);
    if (!p) return;
    switch (m.t) {
      case 'song':
        if (H.phase !== 'pick') return;
        setSong(pid, sanitizeSong(m.song));
        break;
      case 'ready':
        if (H.phase !== 'listen' || m.round !== H.round) return;
        listened.add(pid); refresh();
        if (H.order.every((x) => listened.has(x) || !player(x)?.online)) transition('all', startDraw);
        break;
      case 'draw':
        if (H.phase !== 'draw' || m.round !== H.round) return;
        setDrawing(pid, sanitizeDrawing(m.d), !!m.final);
        break;
      case 'refrain':
        if (H.phase !== 'draw' || m.round !== H.round) return;
        giveRefrain(pid);
        break;
      case 'emoji': {
        if (H.phase !== 'reveal' || !H.settings.emojis || !EMOJIS.includes(m.e)) return;
        const now = Date.now(); if (now - (lastEmoji.get(pid) || 0) < 350) return; lastEmoji.set(pid, now);
        floatEmoji(m.e, p);
        break;
      }
    }
  });

  function setSong(pid, song) {
    const c = H.chains.find((x) => x.owner === pid);
    if (c && song) {
      if (c.song?.id === song.id && c.song.start === song.start) { if (song.title && !c.song.title) c.song.title = song.title; } // même vidéo renvoyée
      else { c.song = song; analyzeSong(c); }
    } else if (c) c.song = song;
    refresh(); save();
    checkReady();
  }
  // La partie ne démarre que quand chaque musique choisie a été écoutée et analysée par le PC.
  // (À la fin du temps de choix, on attend encore les analyses en cours ; une vidéo qui n'a rien donné est laissée de côté.)
  const settled = (c) => !player(c.owner)?.online || c.song?.analyzed || (H.pickOver && (!c.song || c.song.failed));
  function checkReady() {
    if (H.phase !== 'pick' || H.trans) return;
    if (!H.pickOver && !H.chains.every((c) => c.song || !player(c.owner)?.online)) return;
    if (H.chains.every(settled)) transition(H.pickOver ? 'time' : 'all', countdown);
    else refresh();
  }
  function setDrawing(pid, d, final) {
    drafts.set(pid, d);
    if (final) submitted.add(pid); else submitted.delete(pid);
    refresh();
    if (!collecting && H.order.every((x) => submitted.has(x) || !player(x)?.online)) endRound('all');
  }

  /* ---------- Bonus « Refrain » ---------- */
  // Le PC relève la ligne chantée de la musique d'origine et l'ajoute au dessin du joueur, avec l'instrument Voix.
  // Une fois par partie et par joueur (ou plus, selon le réglage de l'hôte).
  const refrainLeft = (pid) => (H.settings.refrains >= 99 ? 99 : Math.max(0, (H.settings.refrains | 0) - (H.used[pid]?.length || 0)));
  const refrainFor = (c) => Promise.resolve(c.song?.voice?.length >= 3 ? c.song.voice : null);
  async function giveRefrain(pid) {
    const r = H.round, c = H.chains[taskOf(pid)];
    if (!c || refrained.has(pid) || !refrainLeft(pid)) return send(pid, { t: 'refrain', round: r, fail: 'used' });
    refrained.add(pid); // réservé pendant la recherche, pour qu'un double appui ne compte pas deux fois
    const strokes = await Promise.race([refrainFor(c), new Promise((ok) => setTimeout(() => ok(null), 20000))]);
    if (H.phase !== 'draw' || H.round !== r) return;
    if (!strokes) { refrained.delete(pid); return send(pid, { t: 'refrain', round: r, fail: 'none' }); }
    (H.used[pid] ||= []).push(r);
    send(pid, { t: 'refrain', round: r, strokes });
    refresh(); save();
  }

  /* ---------- Bots ---------- */
  const bots = () => H.players.filter((p) => p.bot);
  function addBot() {
    if (H.phase !== 'lobby' || H.players.length >= H.settings.max) return;
    H.players.push({ ...newBot(new Set(H.players.map((p) => p.name))), level: 3 });
    refresh(); save();
  }
  let botTimers = [];
  const botLater = (ms, f) => { const tok = `${H.startedAt}-${H.phase}-${H.round}`; botTimers.push(setTimeout(() => { if (`${H.startedAt}-${H.phase}-${H.round}` === tok) f(); }, ms)); };
  function botsPick() {
    const used = new Set(bots().map((b) => b.pick?.id).filter(Boolean));
    bots().filter((b) => !H.chains.find((c) => c.owner === b.pid)?.song).forEach((b) => {
      if (b.pick?.id) { botLater(1500, () => setSong(b.pid, sanitizeSong({ ...b.pick, key: null }))); return; } // musique choisie par le PC : analysée comme celle d'un joueur
      const s = botSong(used); used.add(s.id);
      botLater(rnd(1500, 5000), () => setSong(b.pid, { ...sanitizeSong(s), known: true })); // tonalité déjà connue
    });
  }
  // Salon : le PC peut imposer la musique de chaque bot (lien YouTube + titre), pour tester.
  function botSongs() {
    const list = bots();
    if (!list.length) return null;
    return h('div.bot-songs', h('span.olabel', t('botSongs')), list.map((b) => {
      const link = h('input.field.small', { placeholder: t('botLink'), value: b.pick?.id ? `https://youtu.be/${b.pick.id}${b.pick.start ? `?t=${b.pick.start}` : ''}` : '', inputmode: 'url', 'data-keep': `l-${b.pid}`, 'aria-label': `${t('botLink')} · ${b.name}` });
      const title = h('input.field.small', { placeholder: t('botTitle'), value: b.pick?.title || '', 'data-keep': `t-${b.pid}`, 'aria-label': `${t('botTitle')} · ${b.name}` });
      link.addEventListener('change', async () => {
        const yt = parseYouTube(link.value);
        if (!yt) { b.pick = null; link.classList.toggle('bad', !!link.value.trim()); save(); return; }
        link.classList.remove('bad');
        b.pick = { id: yt.id, start: yt.start, title: title.value.trim() };
        save();
        if (!b.pick.title) { const tt = await songTitle(yt.id); if (tt && b.pick?.id === yt.id && !title.value.trim()) { title.value = tt; b.pick.title = tt; save(); } }
      });
      title.addEventListener('change', () => { if (b.pick) { b.pick.title = title.value.trim(); save(); } });
      return h('div.bot-song', avatarEl(b.av, 30), h('b', b.name), link, title);
    }), h('p.muted.small', t('botSongsHint')));
  }
  // Au premier tour, le bot reprend le relevé de la musique fait par le PC à l'analyse (mélodie, accords, basse,
  // batterie), avec la précision de sa main. Sans relevé, il compose quelque chose dans la gamme.
  function botListen(c) {
    const s = c.song, ok = new Set(H.settings.instruments);
    if (!s?.ref) return Promise.resolve(null);
    let strokes = s.ref.strokes.filter((x) => ok.has(x.i));
    if (!ok.has('melody') && ok.has('voice')) strokes = [...strokes, ...(s.voice || [])];
    return Promise.resolve(strokes.length >= 6 ? { strokes: strokes.map((x) => ({ i: x.i, p: x.p.slice() })) } : null);
  }

  /* ---------- Analyse des musiques : invisible pour les joueurs ---------- */
  // Le PC écoute chaque vidéo YouTube choisie (son de l'onglet, autorisé par l'hôte au début de la partie) et en tire
  // tout ce dont le jeu a besoin : tonalité, tempo, rythme de batterie, le relevé complet du morceau (pour le
  // pourcentage de ressemblance et les bots) et sa ligne chantée (bonus Refrain). Aucun autre service n'est utilisé.
  const queue = [];
  let probing = null;
  function analyzeSong(c) { if (c?.song && !queue.includes(c)) { queue.push(c); pump(); } }
  async function pump() {
    if (probing) return;
    while (queue.length) {
      const c = queue.shift(), s = c.song;
      if (!s || c.song !== s || s.analyzed) continue;
      // même vidéo, même passage déjà analysés pour un autre joueur : on reprend le résultat
      const twin = H.chains.find((x) => x !== c && x.song?.analyzed && x.song.id === s.id && x.song.start === s.start);
      if (twin) { for (const k of ['at', 'key', 'bpm', 'groove', 'ref', 'voice']) if (twin.song[k] != null && !(k === 'key' && s.known)) s[k] = structuredClone(twin.song[k]); s.analyzed = true; refresh(); save(); checkReady(); continue; }
      probing = s; s.failed = false; refresh();
      // (seulement pendant le salon et le choix : tant que l'onglet est partagé, Chrome coupe tout son son, bips compris)
      let buf = null;
      if (captureOn() && (H.phase === 'lobby' || H.phase === 'pick')) buf = await listenVideo(s.id, s.start, 24).catch(() => null);
      probing = null;
      if (c.song !== s) continue;
      if (!buf) { s.failed = true; refresh(); save(); checkReady(); continue; }
      try {
        s.at = buf.at; // le passage écouté : les joueurs entendront exactement celui-là
        s.ai = false;
        if (!s.known && !s.locked) { const a = analyzeBuffer(buf); s.key = { root: a.root, mode: a.mode }; s.bpm = a.bpm; }
        try { s.groove = grooveOf(buf, chainBpm(c)); } catch { s.groove = null; }
        if (s.groove) s.groove.style = styleOf(s.groove, chainBpm(c));
        delete s.gfb;
        const key = chainKey(c), bpm = chainBpm(c), bars = H.settings.bars;
        const ref = transcribe(buf, key, bpm, bars, ['melody', 'pad', 'bass', 'drums']);
        s.ref = ref?.strokes?.length ? { strokes: ref.strokes } : null;
        s.voice = (transcribe(buf, key, bpm, bars, ['voice'])?.strokes || []).filter((x) => x.i === 'voice');
        s.failed = !s.ref;
        // puis l'écoute IA (pistes séparées) : c'est elle qui fait foi, l'analyse ci-dessus sert de secours
        if (s.ref) { if (ai.state === 'off') s.analyzed = true; else { aiQueue.push({ c, s, buf }); aiPump(); } }
      } catch (e) { console.warn('[music-contest] analyse', e); s.failed = true; }
      refresh(); save(); checkReady();
    }
    if (!['lobby', 'pick'].includes(H.phase)) stopCapture();
  }
  // Écoute IA, une musique après l'autre (en parallèle des enregistrements). Au-delà de 2 minutes et demie (PC trop
  // lent, modèle encore en téléchargement…), on garde l'analyse classique pour ne pas bloquer la partie ; si c'est
  // la séparation elle-même qui a été trop lente, ce PC passe à l'analyse classique pour les musiques suivantes.
  const aiQueue = [];
  let aiBusy = null;
  async function aiPump() {
    if (aiBusy) return;
    while (aiQueue.length) {
      const { c, s, buf } = aiQueue.shift();
      if (c.song !== s || s.analyzed) continue;
      aiBusy = { s, pct: 0 }; refresh();
      let r = null, slow = false;
      try {
        r = await Promise.race([
          listenAi(buf, (p) => { if (aiBusy && p !== aiBusy.pct) { aiBusy.pct = p; refresh(); } }),
          new Promise((ok) => setTimeout(() => { slow = ai.state === 'ready'; ok(null); }, 150000)),
        ]);
      } catch (e) { console.warn('[music-contest] écoute IA', e); }
      if (slow) { stopAi(); aiQueue.splice(0).forEach((j) => { j.s.analyzed = true; }); }
      aiBusy = null;
      if (c.song !== s) continue;
      if (r) {
        try {
          const key = chainKey(c), bpm = chainBpm(c), bars = H.settings.bars;
          const ref = transcribe(buf, key, bpm, bars, ['melody', 'pad', 'bass', 'drums'], r);
          if (ref?.strokes?.length) s.ref = { strokes: ref.strokes };
          // le bonus Refrain : la vraie ligne chantée ; sans chant dans ce passage, pas d'indice
          s.voice = r.voiced ? (transcribe(buf, key, bpm, bars, ['voice'], r)?.strokes || []).filter((x) => x.i === 'voice') : [];
          s.ai = true;
        } catch (e) { console.warn('[music-contest] relevé IA', e); }
      }
      s.analyzed = true;
      refresh(); save(); checkReady();
    }
  }
  function botsListen(r) {
    if (r !== 0) return;
    bots().forEach((b) => { const c = H.chains[taskOf(b.pid, 0)]; if (c) botListen(c); });
  }
  function botsDraw(r) {
    const span = Math.min(H.settings.draw * 0.6, 25) * 1000;
    bots().filter((b) => !submitted.has(b.pid)).forEach((b) => botLater(rnd(3000, 3000 + span), async () => {
      const c = H.chains[taskOf(b.pid, r)];
      if (!c) return;
      let d = null;
      const lv = b.level || 3;
      if (r === 0) {
        d = await Promise.race([botListen(c), new Promise((ok) => setTimeout(() => ok(null), 15000))]);
        if (d) d = withSkill(d, lv, H.settings.instruments, H.settings.bars, rowsOf(chainKey(c)));
      }
      if (!d) d = r === 0 ? compose(H.settings.instruments, H.settings.bars) : imitate(c.steps[r - 1]?.d, H.settings.instruments, H.settings.bars, lv);
      // les bots les moins forts s'aident parfois du bonus Refrain
      if (lv <= 2 && refrainLeft(b.pid) && Math.random() < 0.6 && !refrained.has(b.pid)) {
        refrained.add(b.pid);
        const voice = await Promise.race([refrainFor(c), new Promise((ok) => setTimeout(() => ok(null), 15000))]);
        if (voice && H.phase === 'draw' && H.round === r) { (H.used[b.pid] ||= []).push(r); d = { strokes: [...d.strokes, ...voice] }; } else refrained.delete(b.pid);
      }
      // style de batterie : celui du morceau au premier tour, puis celui du dessin reçu (un bot faible se trompe parfois)
      d.style = lv <= 2 && Math.random() < 0.3 ? STYLE_IDS[Math.floor(Math.random() * STYLE_IDS.length)] : r === 0 ? chainGroove(c)?.style : c.steps[r - 1]?.d?.style;
      if (H.phase === 'draw' && H.round === r) setDrawing(b.pid, sanitizeDrawing(d), true);
    }));
  }

  function hello(m, peer) {
    const pid = String(m.pid || '').slice(0, 24);
    if (!pid) return;
    let p = player(pid);
    if (!p) {
      if (H.phase !== 'lobby') return net.send({ t: 'refused', why: 'started' }, peer);
      if (H.players.length >= H.settings.max) return net.send({ t: 'refused', why: 'full' }, peer);
      p = { pid }; H.players.push(p);
    }
    if (m.ready === false) { if (!p.name) { p.pending = true; p.name = ''; p.av = null; } } // relié, profil pas encore validé
    else {
      p.pending = false;
      p.name = String(m.name || '').trim().slice(0, 16) || 'DJ';
      p.av = m.av && typeof m.av === 'object' ? m.av : {};
    }
    p.online = true;
    const old = peerOf.get(pid); if (old) pidOf.delete(old);
    peerOf.set(pid, peer); pidOf.set(peer, pid);
    refresh(); save();
  }

  /* ---------- Ce que voit chaque téléphone ---------- */
  function viewFor(pid) {
    const s = H.settings, base = { lang: s.lang, phase: H.phase, me: player(pid) };
    switch (H.phase) {
      case 'lobby': return { ...base, count: H.players.length };
      case 'pick': {
        const sg = H.chains.find((c) => c.owner === pid)?.song;
        return { ...base, keyMode: s.keyMode, done: !!sg, state: !sg ? 'none' : sg.analyzed ? 'ready' : sg.failed ? 'failed' : 'analyzing' };
      }
      case 'listen':
      case 'draw': {
        const c = H.chains[taskOf(pid)];
        if (!c) return { ...base, phase: 'wait' };
        return {
          ...base, task: `${H.startedAt}-${H.round}`, round: H.round, total: totalRounds(),
          key: chainKey(c), bpm: chainBpm(c), groove: chainGroove(c), bars: s.bars, instruments: s.instruments, listens: s.listens,
          song: H.round === 0 && c.song ? { id: c.song.id, start: c.song.at ?? c.song.start } : null,
          prev: H.round > 0 ? c.steps[H.round - 1]?.d || { strokes: [] } : null,
          submitted: submitted.has(pid), ready: listened.has(pid),
          refrains: refrainLeft(pid), refrainUsed: (H.used[pid] || []).includes(H.round),
        };
      }
      case 'between': return { ...base, phase: 'wait' };
      case 'countdown': return { ...base, n: H.cd };
      case 'reveal': {
        const c = H.chains[H.rv?.c] || H.chains[0];
        return { ...base, key: chainKey(c), rv: `${H.rv?.c}`, jam: s.jam, emojis: s.emojis };
      }
      default: return base;
    }
  }
  const pushViews = () => H.players.forEach((p) => p.online && send(p.pid, { t: 'view', v: viewFor(p.pid) }));

  /* ---------- Déroulé ---------- */
  function start() {
    engine.ensure();
    const ps = online().filter((p) => !p.pending);
    if ((ps.length < MIN_PLAYERS && !isLocal) || !captureOn()) return;
    online().filter((p) => p.pending).forEach((p) => send(p.pid, { t: 'refused', why: 'started' }));
    H.players = ps;
    H.order = shuffle(ps.map((p) => p.pid));
    H.chains = H.order.map((pid) => ({ owner: pid, song: null, steps: [] }));
    H.startedAt = Date.now().toString(36);
    H.phase = 'pick'; H.rv = null; H.used = {}; H.trans = null; H.pickOver = false;
    if (H.settings.pick) setDeadline(H.settings.pick); else deadline = null;
    refresh(); save();
    botsPick();
  }
  const setDeadline = (sec) => { deadTotal = sec * 1000; deadline = Date.now() + deadTotal; };
  // Fin d'une étape : tout le monde a validé, ou le temps est écoulé. L'écran le montre quelques secondes avant la suite.
  let transT = 0;
  function transition(kind, then, ms = 2800) {
    if (H.trans) return;
    deadline = null; H.trans = kind;
    const tok = `${H.startedAt}-${H.phase}-${H.round}`;
    engine.sfx(kind === 'all' ? 'allset' : 'timeup');
    refresh();
    clearTimeout(transT);
    transT = setTimeout(() => { H.trans = null; if (`${H.startedAt}-${H.phase}-${H.round}` === tok) then(); else refresh(); }, ms);
  }
  // Tout le monde a sa musique : décompte 3, 2, 1, puis la partie commence
  function countdown() {
    if (H.phase !== 'pick') return;
    H.phase = 'countdown'; H.cd = 3; deadline = null;
    // fin de l'écoute des vidéos (toutes les musiques sont prêtes) : le PC retrouve sa voix pour le décompte
    stopCapture();
    const tok = H.startedAt;
    const tick = () => {
      if (H.startedAt !== tok || H.phase !== 'countdown') return;
      if (H.cd <= 0) { engine.sfx('go'); startRound(0); return; }
      engine.sfx('count'); refresh();
      setTimeout(() => { H.cd--; tick(); }, 1000);
    };
    save(); tick();
  }
  // Chaque tour : d'abord l'écoute (la musique YouTube ou le dessin précédent), puis le dessin.
  function startRound(r) {
    H.phase = 'listen'; H.round = r; drafts.clear(); submitted.clear(); listened.clear(); refrained.clear(); collecting = false; H.trans = null;
    bots().forEach((b) => listened.add(b.pid));
    botsListen(r);
    setDeadline(r === 0 ? H.settings.listenYT : H.settings.listenRelay);
    refresh(); save();
    if (H.order.every((x) => listened.has(x) || !player(x)?.online)) startDraw();
  }
  function startDraw() {
    if (H.phase !== 'listen') return;
    if (H.round === 0) H.chains.forEach((c) => { if (c.song) c.song.locked = true; });
    H.phase = 'draw'; H.trans = null;
    setDeadline(H.settings.draw);
    refresh(); save();
    botsDraw(H.round);
  }
  function endRound(kind = 'time') {
    if (collecting) return;
    collecting = true; deadline = null;
    H.trans = kind; engine.sfx(kind === 'all' ? 'allset' : 'timeup'); refresh();
    H.players.forEach((p) => p.online && send(p.pid, { t: 'collect', round: H.round }));
    setTimeout(() => {
      const r = H.round;
      H.chains.forEach((c, ci) => {
        const by = H.order[(ci + r + 1) % N()];
        const d = drafts.get(by) || { strokes: [] }, pct = c.song?.ref ? similarity(c.song.ref, d, chainKey(c), H.settings.bars, chainGroove(c)) : null;
        c.steps[r] = { by, d, ...(pct != null ? { pct } : {}), ...((H.used[by] || []).includes(r) ? { refrain: true } : {}) };
      });
      collecting = false; H.trans = null;
      if (r + 1 < totalRounds()) { H.phase = 'between'; refresh(); setTimeout(() => startRound(r + 1), 3500); }
      else { H.phase = 'between'; H.toReveal = true; refresh(); setTimeout(() => beginReveal(), 4500); }
      save();
    }, 2800);
  }
  function beginReveal() { stopCapture(); H.toReveal = false; H.phase = 'reveal'; H.rv = { c: 0, i: 0, auto: H.settings.reveal === 'auto', playing: true }; refresh(); save(); }

  // Chronos : choix des musiques et tours de dessin
  // Tic-tac du PC à chaque seconde, plus marqué à 10 s puis à 3 s (pas pendant le choix des musiques : on prend son temps)
  let lastSec = null;
  const tickSound = (sec) => {
    if (sec === lastSec || sec <= 0 || H.phase === 'pick') return;
    lastSec = sec;
    engine.sfx(sec <= 3 ? 'last' : sec <= 10 ? 'hurry' : sec % 2 ? 'tick' : 'tock');
  };
  setInterval(() => {
    if (!deadline) { lastSec = null; return; }
    const left = (deadline - Date.now()) / 1000;
    tickSound(Math.ceil(left));
    root.querySelectorAll('[data-clock]').forEach((el) => { el.textContent = fmtTime(Math.ceil(left)); el.classList.toggle('hurry', left < 11); });
    root.querySelectorAll('[data-ring]').forEach((el) => el.style.setProperty('--p', Math.max(0, (deadline - Date.now()) / deadTotal)));
    if (left <= 0) {
      deadline = null;
      if (H.phase === 'pick') { H.pickOver = true; checkReady(); }
      else if (H.phase === 'listen') transition('time', startDraw);
      else if (H.phase === 'draw') endRound('time');
    }
  }, 250);

  /* ---------- Affichage ---------- */
  let lastPhase = null, revealKey = null;
  let sfxPhase = null;
  function refresh() {
    pushViews();
    // un son à chaque nouvelle étape de la partie
    const ph = H.phase === 'between' && H.toReveal ? 'reveal-soon' : H.phase;
    // (après le décompte, le « top départ » fait office de son d'étape)
    if (ph !== sfxPhase) { if (sfxPhase && !(sfxPhase === 'countdown' && ph === 'listen')) engine.sfx({ 'reveal-soon': 'between' }[ph] || ph); sfxPhase = ph; }
    if (H.phase !== 'reveal') stopPlayback();
    const scrollY = root.querySelector('.opts')?.scrollTop;
    const keep = document.activeElement?.dataset?.keep, sel = keep ? [document.activeElement.value, document.activeElement.selectionStart] : null;
    if (H.phase === 'reveal') { renderReveal(); lastPhase = H.phase; return; }
    revealKey = null;
    root.replaceChildren(
      h('div.deco', { 'aria-hidden': 'true' }, h('i.blob.b1'), h('i.blob.b2'), equalizer()),
      h('header.top',
        H.phase === 'lobby' ? h('span.grow') : logo('sm'),
        H.phase === 'lobby' || H.phase === 'pick' ? capChip() : null,
        h('div.code-pill', t('code'), h('b', code)),
        h('button.icon-btn', { 'aria-label': 'Plein écran', html: icon.fs, onclick: toggleFullscreen }),
      ),
      { lobby: lobby, pick: pick, countdown: countdownView, listen: listenPhase, draw: draw, between: between, end: ending }[H.phase](),
      transLayer() || '',
    );
    if (scrollY) root.querySelector('.opts') && (root.querySelector('.opts').scrollTop = scrollY);
    if (keep) { const el = root.querySelector(`[data-keep="${keep}"]`); if (el) { el.value = sel[0]; el.focus(); try { el.setSelectionRange(sel[1], sel[1]); } catch { /* champ sans curseur */ } } }
    lastPhase = H.phase;
  }

  const joinUrl = () => `${location.origin}${location.pathname}?r=${code}${isLocal ? '&local' : ''}`;
  const shortUrl = () => `${location.host}${location.pathname}`.replace(/\/$/, '');

  const seenCards = new Set();
  function playerCard(p, status) {
    const fresh = !seenCards.has(p.pid); seenCards.add(p.pid);
    return h(`div.pcard${p.pending ? '.pending' : ''}${fresh ? '.fresh' : ''}${p.online ? '' : '.off'}${status ? `.${status}` : ''}`,
      p.pending ? h('div.av.ghost', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')) : avatarEl(p.av, 76),
      h('span.pname', p.pending ? t('creating') : p.name),
      H.phase === 'lobby' ? h('button.kick-btn', { 'aria-label': `Retirer ${p.name}`, onclick: () => { H.players = H.players.filter((x) => x !== p); send(p.pid, { t: 'refused', why: 'kicked' }); refresh(); } }, '×') : null,
      p.bot ? h('span.bot-tag', 'BOT') : null,
      p.bot && H.phase === 'lobby' ? h('button.bot-level', {
        'aria-label': `${t('botLevel')} : ${t('lv' + (p.level || 3))}. ${t('botLevelHint')}`, title: t('botLevelHint'),
        onclick: () => { p.level = ((p.level || 3) % LEVELS) + 1; refresh(); save(); },
      }, h('span.stars', { 'aria-hidden': 'true' }, Array.from({ length: LEVELS }, (_, k) => h(k < (p.level || 3) ? 'i.on' : 'i', '★'))), h('span', t('lv' + (p.level || 3)))) : null,
      status === 'ok' ? h('span.tick', '✓') : status === 'busy' ? h('span.tick.busy', { 'aria-label': t('analyzingShort') }, '♪') : status === 'bad' ? h('span.tick.bad', { 'aria-label': t('failedShort') }, '!') : null);
  }

  // Écoute des vidéos : demandée à la création de la partie, réactivable dans le salon.
  let capAsked = false, capMsg = '';
  const capOk = canCapture();
  onCaptureChange(() => { if (captureOn()) prepareAi(); refresh(); });
  // l'IA d'écoute se prépare dès le salon (le modèle se télécharge pendant que les joueurs arrivent)
  onAi(() => { if (['lobby', 'pick'].includes(H.phase)) refresh(); });
  async function enableCapture() {
    capAsked = true;
    try { await askCapture(); capMsg = ''; } catch (e) { capMsg = e?.message === 'noaudio' ? t('capNoAudio') : t('capRefused'); }
    root.querySelector('.cap-modal')?.remove();
    refresh();
  }
  function capModal() {
    if (!capOk || capAsked || captureOn() || H.phase !== 'lobby') return null;
    return h('div.cap-modal', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cap-t' },
      h('div.cap-card',
        h('span.cap-ico', { 'aria-hidden': 'true' }, '🎧'),
        h('h2#cap-t', t('capTitle')),
        h('p', t('capWhy')),
        h('p.cap-how', t('capHow')),
        h('p.small.muted', t('capPrivate')),
        h('div.cap-actions',
          h('button.btn.primary.big', { onclick: enableCapture }, t('capAllow')),
          h('button.btn.ghost', { onclick: () => { capAsked = true; capMsg = t('capRefused'); refresh(); } }, t('capLater'))),
      ));
  }
  function capChip() {
    if (!capOk) return null;
    if (captureOn()) return h('span.cap-chip.on', h('i', { 'aria-hidden': 'true' }), t('capOn'));
    return h('button.cap-chip', { onclick: enableCapture, title: capMsg || t('capWhy') }, h('span', { 'aria-hidden': 'true' }, '🎧'), t('capEnable'));
  }

  function lobby() {
    const ps = H.players.filter((p) => p.online), readyN = ps.filter((p) => !p.pending).length;
    return h('main.lobby',
      capModal(),
      h('section.join-box',
        h('h1.sr-only', 'Music Contest'),
        logo('lg'),
        h('div.sleeve',
          h('div.vinyl', { 'aria-hidden': 'true' }, h('i')),
          h('div.qr', { html: qrSvg(joinUrl()) })),
        h('p.scan', t('scan')),
        h('p.go', t('orGo'), ' ', h('b', ...shortUrl().split(/(?<=\/)/).flatMap((x, i) => (i ? [h('wbr'), x] : [x]))), ' ', t('andType')),
        h('div.big-code', code),
      ),
      h('section.players-box',
        h('h2', t('players'), h('span.count', `${ps.length}/${H.settings.max}`)),
        ps.length ? h('div.pgrid', ps.map((p) => playerCard(p))) : h('p.muted.wait-dots', t('waitingPlayers')),
        H.players.length < H.settings.max ? h('button.btn.ghost.add-bot', { onclick: addBot }, h('span', { 'aria-hidden': 'true' }, '🤖'), t('addBot')) : null,
        h('button.btn.primary.big.start', { disabled: (readyN < MIN_PLAYERS && !isLocal) || !readyN || !captureOn(), onclick: start }, !capOk ? t('needChrome') : !captureOn() ? t('needCapture') : readyN < MIN_PLAYERS && !isLocal ? t('needPlayers') : t('start')),
        aiLine(),
      ),
      h('section.how-box', h('h2', t('howTitle')), h('ol.howto', t('howTo').map((x) => h('li', x)))),
      h('section.opts-box', h('h2', t('options')), botSongs(), h('div.opts', options())),
    );
  }

  function options() {
    const s = H.settings;
    const rows = OPTS.map(([k, label, vals, fmt]) => h('div.opt', h('span.olabel', t(label)), h('div.seg', vals.map((v) => h(`button${s[k] === v ? '.on' : ''}`, { 'aria-pressed': String(s[k] === v), onclick: () => { s[k] = v; if (k === 'lang') setLang(v); refresh(); save(); } }, fmt(v))))));
    rows.push(h('div.opt', h('span.olabel', t('o_instr')), h('div.seg.wrap', INSTRUMENTS.map((ins) => {
      const on = s.instruments.includes(ins.id);
      return h(`button.inst${on ? '.on' : ''}`, { 'aria-pressed': String(on), style: { '--c': ins.color }, onclick: () => {
        if (on && s.instruments.length === 1) return;
        s.instruments = on ? s.instruments.filter((x) => x !== ins.id) : INSTRUMENTS.map((i) => i.id).filter((x) => x === ins.id || s.instruments.includes(x));
        refresh(); save();
      } }, h('i'), t(`i_${ins.id}`));
    }))));
    return rows;
  }

  // Le chrono est redessiné à chaque validation d'un joueur : il doit repartir exactement là où il en était
  // (même chiffre, même anneau, même rotation du vinyle), sinon il saute.
  function clockBlock() {
    const left = deadline ? (deadline - Date.now()) / 1000 : null;
    return h('div.clock', { 'data-ring': '', style: { '--p': left == null ? 1 : Math.max(0, (left * 1000) / deadTotal) } },
      h('i.grooves', { 'aria-hidden': 'true', style: { animationDelay: `-${(Date.now() % 4000) / 1000}s` } }),
      h(`span${left != null && left < 11 ? '.hurry' : ''}`, { 'data-clock': '' }, left == null ? '∞' : fmtTime(Math.ceil(left))));
  }

  // « Tout le monde a validé ! » ou « Temps écoulé ! », par-dessus l'écran de l'étape
  function transLayer() {
    if (!H.trans) return null;
    const last = H.phase === 'draw' && H.round + 1 >= totalRounds();
    return h('div.trans', { role: 'status' },
      h('div.trans-card',
        h(`span.trans-ico${H.trans === 'all' ? '.ok' : ''}`, { 'aria-hidden': 'true' }, H.trans === 'all' ? '✓' : '⏱'),
        h('h2', t(H.trans === 'all' ? 'allDone' : 'timeUp')),
        h('p', t(H.phase === 'pick' ? 'nextPick' : last ? 'nextReveal' : 'nextStep'))));
  }

  function countdownView() {
    return h('main.phase.center-all.countdown',
      h('p.cd-lead', h('span', { 'aria-hidden': 'true' }, '🎧 '), t('cdLead')),
      h('div.cd-num', { 'aria-live': 'assertive' }, String(H.cd)),
      h('p.muted', t('cdHint')));
  }

  function pick() {
    const songOf = (p) => H.chains.find((c) => c.owner === p.pid)?.song;
    const stat = (p) => { const sg = songOf(p); return !sg ? '' : sg.analyzed ? 'ok' : sg.failed ? 'bad' : 'busy'; };
    const chosen = H.chains.filter((c) => c.song).length, ready = H.chains.filter((c) => c.song?.analyzed).length;
    return h('main.phase',
      h('div.phase-head', h('h1', t('pickPhase')), h('p.muted', t('headphones'))),
      h('div.pick-wait', h('span.vinyl-sm', { 'aria-hidden': 'true' }, h('i')), h('p', t(H.pickOver ? 'pickOver' : 'pickWait'))),
      h('p.analysis', { role: 'status' }, probing || aiBusy ? h('span.busy-dot', { 'aria-hidden': 'true' }) : null, t('analysisState', ready, chosen, H.chains.length)),
      aiLine(),
      h('div.pgrid.center', H.players.map((p) => playerCard(p, stat(p)))),
    );
  }

  // ce que fait l'IA d'écoute, en une ligne (téléchargement du modèle, séparation d'une musique)
  function aiLine() {
    const txt = ai.state === 'download' ? t('aiDownload', ai.pct) : aiBusy ? t('aiWorking', aiBusy.pct) : ai.state === 'off' ? t('aiOff') : ai.state === 'ready' ? t('aiReady') : null;
    return txt ? h('p.ai-line.muted', { role: 'status' }, h('span', { 'aria-hidden': 'true' }, '🧠 '), txt) : null;
  }

  function listenPhase() {
    return h('main.phase',
      h('div.phase-head', h('span.kick', t('roundOf', H.round + 1, totalRounds())), h('h1', t(H.round === 0 ? 'listenPhase0' : 'listenPhaseN')), h('p.muted', t('headphones'))),
      clockBlock(),
      h('div.pgrid.center', H.order.map((pid) => playerCard(player(pid), listened.has(pid) ? 'ok' : ''))),
    );
  }

  function draw() {
    return h('main.phase',
      h('div.phase-head', h('span.kick', t('roundOf', H.round + 1, totalRounds())), h('h1', t('drawPhase', H.round)), h('p.muted', t('headphones'))),
      clockBlock(),
      h('div.pgrid.center', H.order.map((pid) => playerCard(player(pid), submitted.has(pid) ? 'ok' : ''))),
    );
  }

  function between() {
    return h('main.phase.center-all', h('h1.huge', H.toReveal ? t('removeHeadphones') : '…'), H.toReveal ? null : h('p.muted', t('nextRound', H.round + 2, totalRounds())));
  }

  // Classement des chaînes : ressemblance moyenne de leurs versions avec la musique d'origine
  const chainPct = (c) => { const v = c.steps.map((x) => x.pct).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  function ranking() {
    const list = H.chains.map((c, ci) => ({ c, ci, pct: chainPct(c) })).filter((x) => x.pct != null).sort((a, b) => b.pct - a.pct);
    if (!list.length) return null;
    return h('section.ranking', h('h2', t('ranking')), h('ol', list.map(({ c, ci, pct }, k) => h('li',
      h('span.rank', { 'aria-hidden': 'true' }, ['🥇', '🥈', '🥉'][k] || `${k + 1}`),
      avatarEl(player(c.owner)?.av, 34),
      h('span.rk-title', c.song?.title || t('songOf', player(c.owner)?.name || '?')),
      h('span.rk-bar', { 'aria-hidden': 'true' }, h('i', { style: { '--w': pct / 100 } })),
      h('b.rk-pct', `${pct} %`),
      h('button.btn.small.ghost', { onclick: () => { H.phase = 'reveal'; H.rv = { c: ci, i: 0, auto: false, playing: true }; refresh(); } }, t('replay'))))));
  }
  function ending() {
    return h('main.phase',
      h('div.phase-head', h('h1', t('end'))),
      ranking(),
      h('div.summary', H.chains.map((c, ci) => h('button.sum-row', { onclick: () => { H.phase = 'reveal'; H.rv = { c: ci, i: 0, auto: false, playing: true }; refresh(); } },
        h('div.sum-who', avatarEl(player(c.owner)?.av, 40), h('b', c.song ? c.song.title || t('songOf', player(c.owner)?.name || '?') : t('noSong'))),
        h('div.sum-steps', c.steps.map((st) => { const cv = h('canvas.mini'); requestAnimationFrame(() => thumb(cv, st.d, chainKey(c), chainGroove(c))); return h('span.mini-wrap', cv, st.refrain ? h('span.mic', { 'aria-hidden': 'true' }, '🎤') : null, st.pct != null ? h('span.mini-pct', `${st.pct} %`) : null); }))))),
      H.settings.refrains ? refrainSummary() : null,
      h('div.end-actions', h('button.btn.primary.big', { onclick: () => { H.phase = 'lobby'; H.chains = []; H.order = []; H.rv = null; refresh(); save(); } }, t('again')),
        h('button.btn.ghost', { onclick: exportGame, title: t('exportHint') }, h('span', { 'aria-hidden': 'true' }, '💾 '), t('exportGame'))),
    );
  }
  // Les données de la partie (relevés des musiques, dessins, pourcentages), dans un fichier sur ce PC.
  // Sert à recaler le pourcentage de ressemblance quand une note ne correspond pas à ce qu'on entend.
  function exportGame() {
    const data = { app: 'music-contest', v: 1, date: new Date().toISOString(), bars: H.settings.bars, instruments: H.settings.instruments,
      chains: H.chains.map((c) => ({ title: c.song?.title || null, id: c.song?.id || null, at: c.song?.at ?? c.song?.start ?? null,
        key: chainKey(c), bpm: chainBpm(c), groove: chainGroove(c), ai: !!c.song?.ai, ref: c.song?.ref || null, voice: c.song?.voice || null,
        steps: c.steps.map((st) => ({ by: player(st.by)?.name || st.by, pct: st.pct ?? null, refrain: !!st.refrain, d: st.d })) })) };
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), download: `music-contest-${data.date.slice(0, 16).replace(/[:T]/g, '-')}.json` });
    document.body.append(a); a.click(); a.remove();
  }

  // Bonus Refrain : pour chaque joueur, à quel tour et sur quelle musique il l'a utilisé
  function refrainSummary() {
    const rows = H.order.map((pid) => {
      const p = player(pid), uses = H.used[pid] || [];
      const when = uses.map((r) => { const c = H.chains[taskOf(pid, r)]; return t('refrainWhen', r + 1, c ? (c.song?.title || t('songOf', player(c.owner)?.name || '?')) : '?'); });
      return h('li', avatarEl(p?.av, 30), h('b', p?.name || '?'), h('span', uses.length ? when.join(' · ') : t('refrainNone')));
    });
    return h('section.refrain-sum', h('h2', h('span', { 'aria-hidden': 'true' }, '🎤 '), t('refrainSum')), h('ul', rows));
  }

  function thumb(cv, d, key, groove) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBoard(ctx, r.width, r.height, d, key, H.settings.bars, { grid: false, line: 2.5, groove });
  }

  /* ---------- Révélation ---------- */
  let playback = null, raf = 0, advanceTimer = null;
  const items = (c) => [...(c.song ? [{ type: 'orig' }] : []), ...c.steps.map((s, k) => ({ type: 'step', k, ...s }))];
  // Plein écran. Si l'onglet est capturé (partage d'écran d'un onglet dans Meet, Discord web…), Chrome ne passe pas
  // vraiment en plein écran : il dessine la page à la taille de la capture. On le détecte et on propose F11.
  function toggleFullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    document.documentElement.requestFullscreen?.().then(() => setTimeout(() => {
      if (document.fullscreenElement && (Math.abs(innerWidth - screen.width) > 60 || Math.abs(innerHeight - screen.height) > 60)) {
        document.exitFullscreen(); toast(t('fsHint'));
      }
    }, 400)).catch(() => toast(t('fsHint')));
  }
  function toast(msg) {
    document.querySelector('.toast')?.remove();
    const el = h('div.toast', { role: 'status' }, msg); document.body.append(el);
    setTimeout(() => el.remove(), 7000);
  }
  function stopPlayback() {
    playback?.stop(); playback = null; cancelAnimationFrame(raf); clearTimeout(advanceTimer);
    // la vidéo d'origine : coupée net avant d'être retirée
    document.querySelectorAll(H.phase === 'reveal' || H.phase === 'end' ? 'iframe.yt, iframe.yt-probe' : 'iframe.yt').forEach((yt) => { try { ytCmd(yt, 'stopVideo'); } catch { /* déjà partie */ } yt.remove(); });
  }
  function next() {
    const c = H.chains[H.rv.c], n = items(c).length;
    if (H.rv.i + 1 < n) H.rv.i++;
    else if (H.rv.c + 1 < H.chains.length) { H.rv.c++; H.rv.i = 0; }
    else { H.phase = 'end'; refresh(); save(); return; }
    H.rv.playing = true; refresh(); save();
  }
  function prev() {
    if (H.rv.i > 0) H.rv.i--;
    else if (H.rv.c > 0) { H.rv.c--; H.rv.i = items(H.chains[H.rv.c]).length - 1; }
    H.rv.playing = true; refresh(); save();
  }
  function toggle() {
    H.rv.playing = !H.rv.playing;
    const yt = root.querySelector('iframe.yt');
    if (yt) {
      if (H.rv.playing && origDone) { ytCmd(yt, 'seekTo', [H.chains[H.rv.c].song?.at ?? H.chains[H.rv.c].song?.start ?? 0, true]); origDone = false; } // fini : on relance depuis le début
      ytCmd(yt, H.rv.playing ? 'playVideo' : 'pauseVideo');
      if (H.rv.playing) origTimer(); else clearTimeout(advanceTimer);
    }
    else if (H.rv.playing) play(); else { playback?.stop(); playback = null; cancelAnimationFrame(raf); clearTimeout(advanceTimer); }
    syncControls();
  }
  const scheduleAdvance = (ms) => { clearTimeout(advanceTimer); if (H.rv.auto) advanceTimer = setTimeout(next, ms); };
  const ytCmd = (yt, func, args = []) => yt.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  // Fin d'un élément sans défilement automatique : le bouton repasse sur « lecture », un clic relance.
  const stopped = () => { H.rv.playing = false; syncControls(); };
  let origDone = false;
  const origTimer = () => {
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => {
      if (H.rv.auto) return next();
      const yt = root.querySelector('iframe.yt'); if (yt) ytCmd(yt, 'pauseVideo');
      origDone = true; stopped();
    }, H.settings.original * 1000);
  };

  function renderReveal() {
    const { c: ci, i } = H.rv, c = H.chains[ci], list = items(c), it = list[i];
    stopPlayback();
    const owner = player(c.owner);
    const showName = (p) => (H.settings.names ? p?.name || '?' : '');
    const stage = h('div.stage');
    const caption = h('div.caption');
    if (it.type === 'orig') {
      caption.append(h('span.kick', t('original')), h('b', c.song.title || t('songOf', showName(owner) || '…')), h('span.muted', `${t('keyOf')} : ${keyName(chainKey(c), getLang())} · ${chainBpm(c)} BPM`));
      stage.append(h('iframe.yt', { src: embedUrl(c.song.id, c.song.at ?? c.song.start, '&autoplay=1&enablejsapi=1&controls=0'), allow: 'autoplay; encrypted-media', title: c.song.title || 'YouTube' }));
    } else {
      const by = player(it.by);
      const empty = !it.d?.strokes?.length;
      caption.append(...[h('span.kick', t('step', it.k + 1, c.steps.length)), h('div.by', avatarEl(by?.av, 44), h('b', showName(by) ? t('versionBy', showName(by)) : '')), it.d?.style && it.d.strokes?.some((x) => x.i === 'drums') ? h('span.style-chip', `🥁 ${t('st_' + it.d.style)}`) : null, it.pct != null ? h(`span.pct-chip.${it.pct >= 66 ? 'hi' : it.pct >= 33 ? 'mid' : 'lo'}`, { title: t('pctHint') }, h('b', { 'data-pct': it.pct }, `${it.pct} %`), h('small', t('likeness'))) : null, it.refrain ? h('span.refrain-chip', h('span', { 'aria-hidden': 'true' }, '🎤 '), t('refrainUsed')) : null, empty ? h('span.muted', `${showName(by) || ''} ${t('skipped')}`) : null].filter(Boolean));
      stage.append(h('canvas.big-board'));
    }
    const strip = h('div.strip', list.map((x, k) => {
      const b = h(`button.st${k === i ? '.on' : ''}`, { 'aria-label': x.type === 'orig' ? t('original') : t('step', x.k + 1, c.steps.length), onclick: () => { H.rv.i = k; H.rv.playing = true; refresh(); } });
      if (x.type === 'orig') b.append(h('img', { src: thumbUrl(c.song.id), alt: '' }));
      else { const cv = h('canvas.mini'); b.append(cv); if (x.refrain) b.append(h('span.mic', { 'aria-hidden': 'true' }, '🎤')); requestAnimationFrame(() => thumb(cv, x.d, chainKey(c), chainGroove(c))); }
      return b;
    }));
    const controls = h('div.controls',
      h('button.icon-btn', { 'aria-label': t('prev'), html: icon.prev, onclick: prev }),
      h('button.icon-btn.play', { 'aria-label': t('pause'), html: icon.pause, onclick: toggle }),
      h('button.icon-btn', { 'aria-label': t('next'), html: icon.next, onclick: next }),
      h('label.auto', h('input', { type: 'checkbox', checked: H.rv.auto, onchange: (e) => { H.rv.auto = e.target.checked; if (H.rv.auto && H.rv.playing && !playback && !root.querySelector('iframe.yt')) next(); } }), t('autoplay')),
    );
    root.replaceChildren(
      h('div.deco', { 'aria-hidden': 'true' }, h('i.blob.b1'), h('i.blob.b2'), equalizer()),
      h('header.top',
        H.phase === 'lobby' ? h('span.grow') : logo('sm'),
        h('div.chain-dots', H.chains.map((_, k) => h(`button.dot${k === ci ? '.on' : ''}`, { 'aria-label': t('songOf', player(H.chains[k].owner)?.name || '?'), onclick: () => { H.rv = { ...H.rv, c: k, i: 0, playing: true }; refresh(); } }))),
        h('div.code-pill', t('code'), h('b', code)),
      ),
      h('main.reveal',
        h('div.rv-head', avatarEl(owner?.av, 52), h('div', h('span.kick', t('reveal')), h('h1', t('songOf', showName(owner) || '…')))),
        stage, caption, strip, controls,
        h('div.emoji-layer'),
      ),
    );
    syncControls();
    countUp();
    origDone = false;
    if (it.type === 'orig') { if (H.rv.playing) origTimer(); }
    else requestAnimationFrame(() => { paintStage(null); if (H.rv.playing) play(); });
    // Le clavier des téléphones suit la gamme de la musique affichée
    if (revealKey !== ci) { revealKey = ci; }
  }
  // le pourcentage défile de 0 jusqu'à sa valeur, pour le suspense
  function countUp() {
    const el = root.querySelector('.pct-chip b'); if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = +el.dataset.pct, t0 = performance.now(), dur = 1400;
    const f = (now) => { if (!el.isConnected) return; const k = Math.min(1, (now - t0) / dur); el.textContent = `${Math.round(to * (1 - (1 - k) ** 3))} %`; if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  function syncControls() {
    const b = root.querySelector('.controls .play');
    if (b) { b.innerHTML = H.rv.playing ? icon.pause : icon.play; b.setAttribute('aria-label', H.rv.playing ? t('pause') : t('resume')); }
  }
  function paintStage(p) {
    const cv = root.querySelector('canvas.big-board'); if (!cv) return;
    const c = H.chains[H.rv.c], it = items(c)[H.rv.i];
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (stageEv.d !== it.d) stageEv = { d: it.d, ev: drawingToEvents(it.d, chainKey(c), H.settings.bars, chainGroove(c)) };
    paintBoard(ctx, r.width, r.height, it.d, chainKey(c), H.settings.bars, { playhead: p, events: stageEv.ev });
  }
  let stageEv = {};
  function play() {
    const c = H.chains[H.rv.c], it = items(c)[H.rv.i];
    if (it?.type !== 'step') return;
    const key = chainKey(c), bpm = chainBpm(c);
    const ev = drawingToEvents(it.d, key, H.settings.bars, chainGroove(c));
    playback = engine.play(ev, bpm, H.settings.bars, { onEnd: () => { playback = null; cancelAnimationFrame(raf); paintStage(null); if (H.rv.auto) scheduleAdvance(1400); else stopped(); } });
    const pb = playback;
    const loop = () => {
      if (playback !== pb) return;
      const p = (engine.now - pb.start) / pb.duration;
      paintStage(p >= 0 && p <= 1 ? p : null);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  function floatEmoji(e, p) {
    const layer = root.querySelector('.emoji-layer'); if (!layer) return;
    const el = h('div.float', { style: { left: `${8 + Math.random() * 84}%` } }, h('span.fe', e), H.settings.names ? h('span.fn', p.name) : null);
    layer.append(el); setTimeout(() => el.remove(), 3200);
  }

  addEventListener('keydown', (e) => {
    if (H.phase !== 'reveal' || e.target.closest?.('input, textarea')) return;
    if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') prev(); else if (e.key === ' ') { e.preventDefault(); toggle(); }
  });
  addEventListener('resize', () => { if (H.phase === 'reveal' && !playback) paintStage(null); });

  // Reprise après un rechargement de la page : on reprend le tour en cours avec un nouveau chrono
  if (saved) H.chains.forEach((c) => { if (c.song && !c.song.analyzed) analyzeSong(c); });
  if (saved && (H.phase === 'draw' || H.phase === 'listen')) startRound(H.round);
  else if (saved && H.phase === 'pick') { H.trans = null; if (H.settings.pick) setDeadline(H.settings.pick); botsPick(); }
  else if (saved && H.phase === 'countdown') startRound(0);
  else if (saved && H.phase === 'between') { H.round + 1 < totalRounds() && !H.toReveal ? startRound(H.round + 1) : beginReveal(); }
  refresh();
}

/* ---------- Contrôle de ce que les téléphones envoient ---------- */
function sanitizeSong(s) {
  if (!s || typeof s !== 'object' || !/^[\w-]{11}$/.test(s.id || '')) return null;
  const key = s.key && Number.isInteger(s.key.root) && s.key.root >= 0 && s.key.root < 12 && ['major', 'minor', 'penta'].includes(s.key.mode) ? { root: s.key.root, mode: s.key.mode } : null;
  return { id: s.id, start: Math.max(0, Math.min(36000, s.start | 0)), title: String(s.title || '').slice(0, 120), key, bpm: Math.max(60, Math.min(180, s.bpm | 0)) || 100 };
}
function sanitizeDrawing(d) {
  const ok = new Set(INSTRUMENTS.map((i) => i.id));
  const strokes = (Array.isArray(d?.strokes) ? d.strokes : []).slice(0, 400)
    .filter((s) => s && ok.has(instId(s.i)) && Array.isArray(s.p) && s.p.length >= 2)
    .map((s) => ({ i: instId(s.i), p: s.p.slice(0, 1200).map((v) => Math.max(0, Math.min(1000, v | 0))) }))
    .map((s) => (s.p.length % 2 ? { ...s, p: s.p.slice(0, -1) } : s));
  return { strokes, ...(STYLE_IDS.includes(d?.style) ? { style: d.style } : {}) };
}
