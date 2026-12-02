// vod-engine.js - Universal Movies & Series (VOD) Module & Discover Engine for Prakhar TV+
window.VOD_CONFIG = {
  TMDB_KEY: '4e44d9029b1270a757cddc766a1bcb63',
  OMDB_KEY: '',
  SERVERS: [
    { name: 'Server 1', desc: 'VidLink HD - Multi Audio & Hindi', movie: (id) => 'https://vidlink.pro/movie/' + id + '?autoplay=true&multiAudio=1', tv: (id, s, e) => 'https://vidlink.pro/tv/' + id + '/' + s + '/' + e + '?autoplay=true&multiAudio=1' },
    { name: 'Server 2', desc: 'AutoEmbed VIP - Multi Audio & Regional', movie: (id) => 'https://player.autoembed.cc/embed/movie/' + id, tv: (id, s, e) => 'https://player.autoembed.cc/embed/tv/' + id + '/' + s + '/' + e },
    { name: 'Server 3', desc: 'VidSrc v2 - Ultra Fast', movie: (id) => 'https://vidsrc.to/embed/movie/' + id, tv: (id, s, e) => 'https://vidsrc.to/embed/tv/' + id + '/' + s + '/' + e },
    { name: 'Server 4', desc: 'Embed.su - High Bitrate', movie: (id) => 'https://embed.su/embed/movie/' + id, tv: (id, s, e) => 'https://embed.su/embed/tv/' + id + '/' + s + '/' + e },
    { name: 'Server 5 (Magnet)', desc: 'Saved Torrent Stream (WebTorrent)', type: 'magnet', movie: () => '', tv: () => '' }
  ]
};

window.playTitle = function (type, id) {
  const d = document.getElementById('dlg');
  if (d && d.open) d.close();
  const alpineEl = document.querySelector('[x-data]');
  if (alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0]) {
    alpineEl._x_dataStack[0].openVodPlayer({
      id: id,
      media_type: type
    });
  } else {
    const url = type === 'tv' ? 'https://vidsrc.to/embed/tv/' + id + '/1/1' : 'https://vidsrc.to/embed/movie/' + id;
    window.open(url, '_blank');
  }
};

/* ---------- config, helpers ---------- */
const CFG = Object.assign({ TMDB_KEY: '4e44d9029b1270a757cddc766a1bcb63', OMDB_KEY: '' }, window.VOD_CONFIG || {});
const store = { get: k => { try { return localStorage.getItem(k) || '' } catch (e) { return '' } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) { } } };
CFG.OMDB_KEY = CFG.OMDB_KEY || store.get('ptv_omdb');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IMG = 'https://image.tmdb.org/t/p/', today = new Date().toISOString().slice(0, 10);
const langName = (() => { try { const d = new Intl.DisplayNames(['en'], { type: 'language' }); return c => c ? d.of(c) : '' } catch (e) { return c => c } })();
const regName = (() => { try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); return c => c ? d.of(c) : '' } catch (e) { return c => c } })();
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms) } };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- TMDb client: in-memory + session cache, request de-dup ---------- */
const mem = new Map();
async function tmdb(path, params = {}) {
  const u = new URL('https://api.themoviedb.org/3' + path); u.searchParams.set('api_key', CFG.TMDB_KEY);
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) u.searchParams.set(k, v);
  const key = u.toString(); if (mem.has(key)) return mem.get(key);
  const p = (async () => {
    try { const c = sessionStorage.getItem('c:' + key); if (c) { const o = JSON.parse(c); if (Date.now() - o.t < 6e5) return o.d; } } catch (e) { }
    const r = await fetch(key); if (!r.ok) { mem.delete(key); throw new Error('TMDb ' + r.status); }
    const d = await r.json(); try { sessionStorage.setItem('c:' + key, JSON.stringify({ t: Date.now(), d })) } catch (e) { } return d;
  })(); mem.set(key, p); p.catch(() => mem.delete(key)); return p;
}

/* ---------- classification data ---------- */
const GENRES = [
  { n: 'Action', m: 28, t: 10759 }, { n: 'Adventure', m: 12, t: 10759 }, { n: 'Thriller', m: 53, t: null }, { n: 'Crime', m: 80, t: 80 },
  { n: 'Drama', m: 18, t: 18 }, { n: 'Romance', m: 10749, t: null }, { n: 'Comedy', m: 35, t: 35 }, { n: 'Horror', m: 27, t: null },
  { n: 'Sci-Fi', m: 878, t: 10765 }, { n: 'Fantasy', m: 14, t: 10765 }, { n: 'Mystery', m: 9648, t: 9648 }, { n: 'Documentary', m: 99, t: 99 },
  { n: 'Animation', m: 16, t: 16 }, { n: 'Family', m: 10751, t: 10751 }];
const INDIA = [
  { id: 'hi', label: 'Bollywood / Hindi', lang: 'hi' }, { id: 'ta', label: 'Tamil', lang: 'ta' }, { id: 'te', label: 'Telugu', lang: 'te' },
  { id: 'ml', label: 'Malayalam', lang: 'ml' }, { id: 'kn', label: 'Kannada', lang: 'kn' }, { id: 'pa', label: 'Punjabi', lang: 'pa' },
  { id: 'mr', label: 'Marathi', lang: 'mr' }, { id: 'bn', label: 'Bengali', lang: 'bn' },
  { id: 'other', label: 'Other regional', lang: 'gu|or|as|ur|bho|ne|sa|kok|mai' }];
const INTL = [
  { id: 'en', label: 'Hollywood / English', lang: 'en', country: 'US' }, { id: 'ko', label: 'Korean', lang: 'ko' }, { id: 'ja', label: 'Japanese', lang: 'ja' },
  { id: 'zh', label: 'Chinese', lang: 'zh|cn' }, { id: 'tr', label: 'Turkish', lang: 'tr' }, { id: 'es', label: 'Spanish', lang: 'es' },
  { id: 'other', label: 'Other international', lang: 'fr|de|it|pt|ru|th|sv|da|pl|nl|id|ar' }];
const INDIAN_LANGS = INDIA.slice(0, -1).map(x => x.lang).concat(['gu', 'or', 'as', 'ur']);
const genreNames = new Map();

/* ---------- cards ---------- */
const typeOf = (it, f) => it.media_type && it.media_type !== 'person' ? it.media_type : (f || (it.title !== undefined ? 'movie' : 'tv'));
const yearOf = it => ((it.release_date || it.first_air_date || '') + '').slice(0, 4);
function card(it, forced) {
  const t = typeOf(it, forced), title = it.title || it.name || 'Untitled', y = yearOf(it);
  const gs = (it.genre_ids || []).map(i => genreNames.get(i)).filter(Boolean).slice(0, 2).join(', ');
  const lang = langName(it.original_language), country = (it.origin_country || []).map(regName).slice(0, 1).join('');
  const score = it.vote_count > 0 && it.vote_average > 0 ? `<div class="vod-card__score"><span>TMDb</span>${it.vote_average.toFixed(1)}</div>` : '';
  const poster = it.poster_path ? `<img src="${IMG}w342${it.poster_path}" alt="" loading="lazy" decoding="async" width="342" height="513">` : '';
  const sub = [y, lang].filter(Boolean).join(' · ');
  return `<a class="vod-card" href="#/${t}/${it.id}" data-open="${t}:${it.id}" aria-label="${esc(title)}, ${t === 'tv' ? 'TV show' : 'movie'}${y ? ', ' + y : ''}">
   <div class="vod-card__poster${poster ? '' : ' is-empty'}" data-title="${esc(title)}">${poster}
    <span class="vod-card__type">${t === 'tv' ? 'Series' : 'Movie'}</span>${score}
    <div class="vod-card__over"><b>${esc(gs || 'Genre not listed')}</b>${esc([country, lang].filter(Boolean).join(' · ') || '')}</div></div>
   <div class="vod-card__title">${esc(title)}</div><div class="vod-card__sub">${esc(sub)}</div></a>`;
}
const skeleton = n => Array.from({ length: n }, () => `<div class="vod-card sk"><div class="vod-card__poster"></div></div>`).join('');
function railHTML(inner) { return `<div class="railbox"><button class="ibtn prev" aria-label="Scroll left"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 18-6-6 6-6"/></svg></button><div class="vod-rail">${inner}</div><button class="ibtn next" aria-label="Scroll right"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 18 6-6-6-6"/></svg></button></div>`; }
function setRail(host, items, forced, emptyMsg = 'No titles found for this selection.') {
  if (!host) return;
  host.innerHTML = items.length ? railHTML(items.map(i => card(i, forced)).join('')) : `<div class="status">${emptyMsg}</div>`;
}

document.addEventListener('click', e => {
  const b = e.target.closest('.railbox .ibtn'); if (!b) return; const r = b.parentElement.querySelector('.vod-rail');
  if (r) r.scrollBy({ left: (b.classList.contains('next') ? 1 : -1) * r.clientWidth * .85, behavior: reduce ? 'auto' : 'smooth' });
});

/* ---------- section definitions ---------- */
const SECTIONS = {
  trendingMovies: { title: 'Trending <em>movies</em>', sub: 'This week on TMDb', t: 'movie', fetch: () => tmdb('/trending/movie/week'), all: { type: 'movie', sort: 'popularity.desc' } },
  popularTv: { title: 'Popular <em>TV shows</em>', sub: 'Ranked by current TMDb popularity', t: 'tv', fetch: () => tmdb('/tv/popular'), all: { type: 'tv', sort: 'popularity.desc' } },
  latestMovies: { title: 'Latest movies', sub: 'Released on or before today', t: 'movie', fetch: () => tmdb('/discover/movie', { sort_by: 'primary_release_date.desc', 'primary_release_date.lte': today, 'vote_count.gte': 5, with_release_type: '2|3' }), all: { type: 'movie', sort: 'date.desc' } },
  latestTv: { title: 'Latest TV shows', sub: 'Most recently aired first', t: 'tv', fetch: () => tmdb('/discover/tv', { sort_by: 'first_air_date.desc', 'first_air_date.lte': today, 'vote_count.gte': 5 }), all: { type: 'tv', sort: 'date.desc' } },
  upcoming: { title: 'Upcoming movies', sub: 'Release dates as listed by TMDb', t: 'movie', fetch: () => tmdb('/discover/movie', { sort_by: 'primary_release_date.asc', 'primary_release_date.gte': today, with_release_type: '2|3' }), dates: true },
  topMovies: { title: 'Top rated <em>movies</em>', sub: 'TMDb rating, 1,000+ votes', t: 'movie', fetch: () => tmdb('/movie/top_rated'), all: { type: 'movie', sort: 'vote_average.desc' } },
  topTv: { title: 'Top rated <em>TV shows</em>', sub: 'TMDb rating, enough votes to be meaningful', t: 'tv', fetch: () => tmdb('/tv/top_rated'), all: { type: 'tv', sort: 'vote_average.desc' } },
  topInMovies: { title: 'Highest rated Indian movies', sub: 'Country of origin: India. 200+ votes', t: 'movie', fetch: () => tmdb('/discover/movie', { with_origin_country: 'IN', sort_by: 'vote_average.desc', 'vote_count.gte': 200 }), all: { type: 'movie', origin: 'in', sort: 'vote_average.desc' } },
  topInTv: { title: 'Highest rated Indian shows', sub: 'Country of origin: India. 50+ votes', t: 'tv', fetch: () => tmdb('/discover/tv', { with_origin_country: 'IN', sort_by: 'vote_average.desc', 'vote_count.gte': 50 }), all: { type: 'tv', origin: 'in', sort: 'vote_average.desc' } },
  topIntl: { title: 'Highest rated <em>international</em>', sub: 'Non-Indian titles, original language other than English', t: 'movie', fetch: async () => { const r = await tmdb('/discover/movie', { sort_by: 'vote_average.desc', 'vote_count.gte': 1000, with_original_language: 'ko|ja|fr|es|it|de|zh|tr|sv|da' }); return r }, all: { type: 'movie', origin: 'intl', sort: 'vote_average.desc' } },
  gems: { title: 'Hidden <em>gems</em>', sub: 'Rated 7.5 or higher on TMDb, with a small vote count (150 to 2,000) so they are still under the radar', t: 'movie', fetch: () => tmdb('/discover/movie', { sort_by: 'vote_average.desc', 'vote_average.gte': 7.5, 'vote_count.gte': 150, 'vote_count.lte': 2000, 'primary_release_date.lte': today }), all: { type: 'movie', sort: 'vote_average.desc' } }
};

async function loadSection(el) {
  if (!el || el.dataset.loaded) return;
  const def = SECTIONS[el.dataset.load]; if (!def) return;
  el.dataset.loaded = 'true';
  el.innerHTML = `<div class="sec__head"><div><h2>${def.title}</h2><p>${def.sub}</p></div>${def.all ? '<button class="btn" data-all>View all</button>' : ''}</div><div class="vod-rail">${skeleton(8)}</div>`;
  try {
    const r = await def.fetch(); const items = (r.results || []).filter(i => i.poster_path).slice(0, 20);
    const host = document.createElement('div'); setRail(host, items, def.t);
    if (def.dates) { $$('.vod-card', host).forEach((c, i) => { const d = items[i].release_date; if (d) c.querySelector('.vod-card__sub').textContent = new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }); }
    const rail = el.querySelector('.vod-rail');
    if (rail) rail.replaceWith(...host.childNodes);
  } catch (e) {
    const rail = el.querySelector('.vod-rail');
    if (rail) rail.outerHTML = `<div class="status">Could not load this list. ${esc(e.message)}</div>`;
  }
  const b = el.querySelector('[data-all]'); if (b) b.onclick = () => openExplore(def.all, def.title.replace(/<[^>]+>/g, ''));
}

/* ---------- hero ---------- */
let heroIdx = 0, heroTimer, heroItems = [];
async function initHero() {
  const hero = $('#hero');
  if (!hero) return;
  hero.innerHTML = '<div class="status" style="margin:auto">Loading featured titles...</div>';
  try {
    const r = await tmdb('/trending/all/week'); heroItems = (r.results || []).filter(i => i.backdrop_path && i.overview && i.media_type !== 'person').slice(0, 7);
    if (!heroItems.length) { hero.innerHTML = ''; return; }
    hero.innerHTML = heroItems.map((it, i) => {
      const t = typeOf(it), title = it.title || it.name, gs = (it.genre_ids || []).map(g => genreNames.get(g)).filter(Boolean).slice(0, 3).join(' · ');
      const meta = [yearOf(it), gs, langName(it.original_language), (it.origin_country || []).map(regName).join(', ')].filter(Boolean);
      return `<div class="hero__slide${i ? '' : ' on'}" data-i="${i}" ${i ? 'aria-hidden="true"' : ''}>
       <img src="${IMG}w1280${it.backdrop_path}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">
       <div class="wrap hero__body"><div class="hero__copy">
        <span class="eyebrow">${t === 'tv' ? 'TV show' : 'Movie'} · Featured this week</span>
        <h1>${esc(title)}</h1>
        <div class="vod-meta">${meta.map(m => `<span>${esc(m)}</span>`).join('')}</div>
        <p class="syn">${esc(it.overview)}</p>
        <div style="display:flex;gap:1rem;align-items:center;flex-wrap:wrap">
         <button class="btn btn-primary" style="background:linear-gradient(100deg,#e50914,#b81d24);color:#fff;border-color:transparent;cursor:pointer" onclick="window.playTitle('${t}','${it.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Play Now</button>
         <a class="btn" href="#/${t}/${it.id}" data-open="${t}:${it.id}" tabindex="${i ? -1 : 0}">Explore details</a>
         ${it.vote_count > 0 ? `<span class="rate rate--main"><b>TMDb</b>${it.vote_average.toFixed(1)}</span>` : ''}
        </div></div></div></div>`;
    }).join('') +
      `<div class="hero__ctl"><div class="dots">${heroItems.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
      <button class="ibtn" id="hPrev" aria-label="Previous featured title"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 18-6-6 6-6"/></svg></button>
      <button class="ibtn" id="hNext" aria-label="Next featured title"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 18 6-6-6-6"/></svg></button></div>`;
    const prevBtn = $('#hPrev'), nextBtn = $('#hNext');
    if (prevBtn) prevBtn.onclick = () => heroGo(heroIdx - 1);
    if (nextBtn) nextBtn.onclick = () => heroGo(heroIdx + 1);
    hero.addEventListener('mouseenter', () => clearInterval(heroTimer)); hero.addEventListener('mouseleave', heroAuto);
    hero.addEventListener('focusin', () => clearInterval(heroTimer));
    heroAuto();
  } catch (e) {
    hero.innerHTML = '';
  }
}
function heroGo(n) {
  const s = $$('.hero__slide'), d = $$('.dots i'); if (!s.length) return; heroIdx = (n + s.length) % s.length;
  s.forEach((e, i) => { e.classList.toggle('on', i === heroIdx); e.setAttribute('aria-hidden', i === heroIdx ? 'false' : 'true'); const a = e.querySelector('a'); if (a) a.tabIndex = i === heroIdx ? 0 : -1; });
  d.forEach((e, i) => e.classList.toggle('on', i === heroIdx));
}
function heroAuto() { clearInterval(heroTimer); if (reduce) return; heroTimer = setInterval(() => { if (!document.hidden) heroGo(heroIdx + 1); }, 8000); }

/* ---------- Indian / International browsers ---------- */
function browser(cfg) {
  const st = { type: 'movie', id: cfg.list[0].id };
  const chips = $(cfg.chips), rail = $(cfg.rail);
  if (!chips || !rail) return () => { };
  chips.innerHTML = cfg.list.map(x => `<button class="vod-chip" data-id="${x.id}" aria-pressed="${x.id === st.id}">${x.label}</button>`).join('');
  async function load() {
    const g = cfg.list.find(x => x.id === st.id); rail.innerHTML = `<div class="vod-rail">${skeleton(8)}</div>`;
    try { const r = await tmdb('/discover/' + st.type, cfg.params(g, st)); setRail(rail, (r.results || []).filter(i => i.poster_path).slice(0, 20), st.type, 'No titles with this combination yet.'); }
    catch (e) { rail.innerHTML = `<div class="status">Could not load titles. ${esc(e.message)}</div>`; }
  }
  chips.onclick = e => { const b = e.target.closest('button'); if (!b) return; st.id = b.dataset.id; $$('button', chips).forEach(x => x.setAttribute('aria-pressed', x === b)); load(); };
  const segEl = $(cfg.seg);
  if (segEl) {
    segEl.onclick = e => { const b = e.target.closest('button'); if (!b) return; st.type = b.dataset.v; $$('button', segEl).forEach(x => x.setAttribute('aria-pressed', x === b)); load(); };
  }
  const allEl = $(cfg.all);
  if (allEl) {
    allEl.onclick = () => { const g = cfg.list.find(x => x.id === st.id); openExplore({ type: st.type, origin: cfg.origin, lang: g.lang.includes('|') ? '' : g.lang, otherLangs: g.lang.includes('|') ? g.lang : '', sort: 'popularity.desc' }, g.label + (st.type === 'tv' ? ' shows' : ' movies')); };
  }
  return load;
}

let loadIndia = null, loadIntl = null;

/* ---------- genre discovery ---------- */
const gState = { type: 'all', sel: new Set() };
function buildGenres() {
  const gTiles = $('#gTiles'), gType = $('#gType');
  if (!gTiles) return;
  gTiles.innerHTML = GENRES.map((g, i) => `<button class="gtile" aria-pressed="false" data-g="${g.n}" data-n="${String(i + 1).padStart(2, '0')}"><span>${g.n}</span><small>${g.t == null ? 'MOVIES ONLY' : g.m == null ? 'SHOWS ONLY' : 'MOVIES + SHOWS'}</small></button>`).join('');
  gTiles.onclick = e => { const b = e.target.closest('.gtile'); if (!b) return; const n = b.dataset.g; gState.sel.has(n) ? gState.sel.delete(n) : gState.sel.add(n); b.setAttribute('aria-pressed', gState.sel.has(n)); loadGenreRail(); };
  if (gType) {
    gType.onclick = e => { const b = e.target.closest('button'); if (!b) return; gState.type = b.dataset.v; $$('#gType button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadGenreRail(); };
  }
  loadGenreRail();
}
function genreIds(names, type) { if (!names.length) return ''; const ids = names.map(n => GENRES.find(g => g.n === n)[type === 'movie' ? 'm' : 't']); return ids.some(x => x == null) ? null : [...new Set(ids)].join(','); }
async function loadGenreRail() {
  const host = $('#gRail');
  if (!host) return;
  const names = [...gState.sel];
  host.innerHTML = `<div class="vod-rail">${skeleton(8)}</div>`;
  const types = gState.type === 'all' ? ['movie', 'tv'] : [gState.type];
  try {
    const res = await Promise.all(types.map(async t => { const ids = genreIds(names, t); if (ids === null) return []; const r = await tmdb('/discover/' + t, { sort_by: 'popularity.desc', with_genres: ids, 'vote_count.gte': 50 }); return (r.results || []).map(i => ({ ...i, media_type: t })); }));
    const items = res.flat().filter(i => i.poster_path).sort((a, b) => b.popularity - a.popularity).slice(0, 24);
    setRail(host, items, null, names.length ? 'Nothing matches this genre mix for the chosen type. TMDb has no equivalent genre for some types.' : '');
  } catch (e) { host.innerHTML = `<div class="status">Could not load titles. ${esc(e.message)}</div>`; }
}

/* ---------- explore: filters + search ---------- */
const X = { q: '', type: 'all', origin: 'all', lang: '', otherLangs: '', genres: new Set(), from: '', to: '', sort: 'popularity.desc', person: null, page: 1, items: [], total: 1, title: '' };
let exEl = null, exToken = 0;
function buildFilterUI() {
  exEl = $('#explore');
  const fLang = $('#fLang'), fGenres = $('#fGenres');
  if (!fLang || !fGenres) return;
  const langs = [['', 'Any language'], ['hi', 'Hindi'], ['ta', 'Tamil'], ['te', 'Telugu'], ['ml', 'Malayalam'], ['kn', 'Kannada'], ['pa', 'Punjabi'], ['mr', 'Marathi'], ['bn', 'Bengali'], ['en', 'English'], ['ko', 'Korean'], ['ja', 'Japanese'], ['zh', 'Chinese'], ['tr', 'Turkish'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German']];
  fLang.innerHTML = langs.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  fGenres.innerHTML = GENRES.map(g => `<button class="vod-chip" data-g="${g.n}" aria-pressed="false">${g.n}</button>`).join('');
  fGenres.onclick = e => { const b = e.target.closest('button'); if (!b) return; const n = b.dataset.g; X.genres.has(n) ? X.genres.delete(n) : X.genres.add(n); b.setAttribute('aria-pressed', X.genres.has(n)); runExplore(true); };
  const bind = (id, k) => { const el = $(id); if (el) el.addEventListener('change', e => { X[k] = e.target.value; if (k === 'lang') X.otherLangs = ''; runExplore(true); }); };
  bind('#fType', 'type'); bind('#fOrigin', 'origin'); bind('#fLang', 'lang'); bind('#fSort', 'sort'); bind('#fFrom', 'from'); bind('#fTo', 'to');
  const exMore = $('#exMore'), exClear = $('#exClear'), exClose = $('#exClose');
  if (exMore) exMore.onclick = () => { X.page++; runExplore(false); };
  if (exClear) exClear.onclick = () => { Object.assign(X, { q: '', type: 'all', origin: 'all', lang: '', otherLangs: '', genres: new Set(), from: '', to: '', sort: 'popularity.desc', person: null, title: 'Explore' }); const qInput = $('#q'); if (qInput) qInput.value = ''; syncFilterUI(); runExplore(true); };
  if (exClose) exClose.onclick = closeExplore;
}
function syncFilterUI() {
  const fType = $('#fType'), fOrigin = $('#fOrigin'), fLang = $('#fLang'), fSort = $('#fSort'), fFrom = $('#fFrom'), fTo = $('#fTo');
  if (fType) fType.value = X.type;
  if (fOrigin) fOrigin.value = X.origin;
  if (fLang) fLang.value = X.lang;
  if (fSort) fSort.value = X.sort;
  if (fFrom) fFrom.value = X.from;
  if (fTo) fTo.value = X.to;
  $$('#fGenres button').forEach(b => b.setAttribute('aria-pressed', X.genres.has(b.dataset.g)));
}
function openExplore(preset = {}, title = 'Explore') {
  if (!exEl) exEl = $('#explore');
  Object.assign(X, { type: 'all', origin: 'all', lang: '', otherLangs: '', genres: new Set(), from: '', to: '', sort: 'popularity.desc', person: null, q: '' }, preset, { title });
  if (preset.genres) X.genres = new Set(preset.genres);
  const qInput = $('#q'); if (qInput) qInput.value = ''; syncFilterUI();
  const homeEl = $('#home'), heroEl = $('#hero'), exTitle = $('#exTitle');
  if (homeEl) homeEl.hidden = true;
  if (heroEl) heroEl.hidden = true;
  if (exEl) exEl.hidden = false;
  if (exTitle) exTitle.textContent = title;
  runExplore(true); scrollTo({ top: 0 });
}
function closeExplore() {
  if (!exEl) exEl = $('#explore');
  if (exEl) exEl.hidden = true;
  const homeEl = $('#home'), heroEl = $('#hero'), qInput = $('#q');
  if (homeEl) homeEl.hidden = false;
  if (heroEl) heroEl.hidden = false;
  X.q = ''; if (qInput) qInput.value = ''; scrollTo({ top: 0 });
}
const passes = (it, t) => {
  const lang = it.original_language, y = +yearOf(it);
  if (X.type !== 'all' && t !== X.type) return false;
  if (X.lang && lang !== X.lang && !(X.lang === 'zh' && lang === 'cn')) return false;
  if (X.otherLangs && !X.otherLangs.split('|').includes(lang)) return false;
  if (X.from && (!y || y < +X.from)) return false; if (X.to && (!y || y > +X.to)) return false;
  if (X.genres.size) { const names = (it.genre_ids || []).map(i => genreNames.get(i)); const ok = [...X.genres].every(g => { const d = GENRES.find(x => x.n === g); return (it.genre_ids || []).includes(t === 'movie' ? d.m : d.t); }); if (!ok) return false; }
  if (X.origin !== 'all') { if (!it.origin_country) return null; const ind = it.origin_country.includes('IN'); if (X.origin === 'in' && !ind) return false; if (X.origin === 'intl' && ind) return false; }
  return true;
};
async function runExplore(reset) {
  if (reset) { X.page = 1; X.items = []; } const token = ++exToken, grid = $('#exGrid'), st = $('#exStatus'), more = $('#exMore');
  if (!grid) return;
  if (reset) grid.innerHTML = skeleton(12); if (st) st.hidden = true; if (more) more.hidden = true; let hidden = 0;
  try {
    let batch = [], pages = 1;
    if (X.person) {
      const exSub = $('#exSub'); if (exSub) exSub.textContent = 'Credits for ' + X.person.name;
      const r = await tmdb(`/person/${X.person.id}/combined_credits`); const seen = new Set();
      const all = [...(r.cast || []), ...(r.crew || []).filter(c => c.job === 'Director')].filter(c => c.media_type !== 'person' && c.poster_path && !seen.has(c.media_type + c.id) && seen.add(c.media_type + c.id));
      for (const it of all) { const ok = passes(it, it.media_type); if (ok === null) hidden++; else if (ok) batch.push(it); } batch.sort((a, b) => b.popularity - a.popularity); X.items = batch; pages = 1;
    } else if (X.q) {
      const exSub = $('#exSub'); if (exSub) exSub.textContent = `Search results for "${X.q}"`;
      const r = await tmdb('/search/multi', { query: X.q, page: X.page, include_adult: 'false' }); pages = r.total_pages;
      const people = (r.results || []).filter(i => i.media_type === 'person' && i.known_for_department && (i.popularity > 5)).slice(0, 4);
      const exPerson = $('#exPerson');
      if (exPerson) {
        exPerson.innerHTML = people.length && X.page === 1 ? `<div class="chips"><span style="font:500 .66rem 'JetBrains Mono';letter-spacing:.1em;color:var(--vod-text-3);align-self:center">PEOPLE</span>${people.map(p => `<button class="vod-chip" data-p="${p.id}" data-name="${esc(p.name)}">${esc(p.name)} <small style="color:var(--vod-text-3)">${esc(p.known_for_department)}</small></button>`).join('')}</div>` : '';
      }
      for (const it of r.results || []) { if (it.media_type === 'person' || !it.poster_path) continue; const ok = passes(it, it.media_type); if (ok === null) hidden++; else if (ok) batch.push(it); } X.items = X.items.concat(batch);
    } else {
      const exPerson = $('#exPerson'), exSub = $('#exSub');
      if (exPerson) exPerson.innerHTML = '';
      if (exSub) exSub.textContent = 'Combine type, origin, language, genre and year. Nothing resets the others.';
      const types = X.type === 'all' ? ['movie', 'tv'] : [X.type];
      const rs = await Promise.all(types.map(async t => {
        const gi = genreIds([...X.genres], t); if (gi === null) return { results: [], total_pages: 1, t };
        const p = { page: X.page, with_genres: gi, sort_by: X.sort === 'alpha' ? 'popularity.desc' : X.sort === 'date.desc' ? (t === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc') : X.sort };
        if (X.sort === 'vote_average.desc') p['vote_count.gte'] = t === 'movie' ? 300 : 100; else p['vote_count.gte'] = X.sort === 'date.desc' ? 5 : 10;
        if (X.origin === 'in') p.with_origin_country = 'IN';
        if (X.origin === 'intl') { p.with_original_language = X.lang || X.otherLangs || 'en|ko|ja|fr|es|it|de|zh|tr|pt|ru|th'; if (X.lang && INDIAN_LANGS.includes(X.lang)) return { results: [], total_pages: 1, t }; }
        else if (X.lang || X.otherLangs) p.with_original_language = X.lang || X.otherLangs;
        if (X.origin === 'in' && (X.lang || X.otherLangs)) p.with_original_language = X.lang || X.otherLangs;
        const dk = t === 'movie' ? 'primary_release_date' : 'first_air_date';
        if (X.from) p[dk + '.gte'] = X.from + '-01-01'; if (X.to) p[dk + '.lte'] = X.to + '-12-31';
        if (X.sort === 'date.desc' && !X.to) p[dk + '.lte'] = today;
        const r = await tmdb('/discover/' + t, p); r.t = t; return r;
      }));
      pages = Math.max(...rs.map(r => r.total_pages || 1)); batch = rs.flatMap(r => (r.results || []).filter(i => i.poster_path).map(i => ({ ...i, media_type: r.t })));
      if (X.type === 'all') { const key = X.sort === 'date.desc' ? i => (i.release_date || i.first_air_date || '') : X.sort === 'vote_average.desc' ? i => i.vote_average : i => i.popularity; batch.sort((a, b) => key(a) < key(b) ? 1 : -1); }
      X.items = X.items.concat(batch);
    }
    if (token !== exToken) return;
    const seen = new Set(), list = X.items.filter(i => { const k = typeOf(i) + i.id; return seen.has(k) ? false : seen.add(k); });
    if (X.sort === 'alpha') list.sort((a, b) => (a.title || a.name).localeCompare(b.title || b.name));
    grid.innerHTML = list.map(i => card(i)).join('');
    if (!list.length) { if (st) { st.hidden = false; st.textContent = 'No titles match these filters. Try removing one.'; } }
    else if (hidden) { if (st) { st.hidden = false; st.textContent = `${hidden} title${hidden > 1 ? 's' : ''} hidden by the origin filter because TMDb lists no country for them.`; } }
    if (more) more.hidden = !(X.q || (!X.person)) || X.page >= Math.min(pages, 500) || !list.length;
  } catch (e) { if (token === exToken) { grid.innerHTML = ''; if (st) { st.hidden = false; st.textContent = 'Could not load results. ' + e.message; } } }
}

/* ---------- details dialog ---------- */
let dlg = null, lastFocus = null;
function setupDetailsRouting() {
  dlg = $('#dlg');
  document.addEventListener('click', e => { const a = e.target.closest('[data-open]'); if (!a) return; if (e.metaKey || e.ctrlKey) return; e.preventDefault(); lastFocus = a; const [t, id] = a.dataset.open.split(':'); location.hash = `/${t}/${id}`; });
  window.addEventListener('hashchange', route);
  if (dlg) {
    dlg.addEventListener('close', () => { if (/^#\/(movie|tv)\//.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); if (lastFocus) lastFocus.focus?.(); });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  }
}

function route() { const m = location.hash.match(/^#\/(movie|tv)\/(\d+)/); if (m) openDetails(m[1], m[2]); else if (dlg && dlg.open) dlg.close(); }
async function omdb(imdb) {
  if (!CFG.OMDB_KEY || !imdb) return null; try { const r = await fetch(`https://www.omdbapi.com/?apikey=${encodeURIComponent(CFG.OMDB_KEY)}&i=${imdb}`); const j = await r.json(); return j.Response === 'True' ? j : null; } catch (e) { return null; }
}
async function openDetails(t, id) {
  if (!dlg) dlg = $('#dlg');
  if (!dlg) return;
  dlg.showModal(); const dBody = $('#dBody'); if (dBody) dBody.innerHTML = '<div class="status" style="padding:6rem 1rem">Loading</div>';
  try {
    const d = await tmdb(`/${t}/${id}`, { append_to_response: 'credits,external_ids,similar' });
    const title = d.title || d.name, orig = d.original_title || d.original_name, y = (d.release_date || d.first_air_date || '').slice(0, 4);
    const imdb = d.external_ids?.imdb_id || d.imdb_id, o = await omdb(imdb);
    const countries = (d.production_countries?.map(c => c.name) || d.origin_country?.map(regName) || []).join(', ');
    const origin = d.origin_country?.length ? d.origin_country : (d.production_countries || []).map(c => c.iso_3166_1);
    const langs = (d.spoken_languages || []).map(l => l.english_name).filter(Boolean).join(', ');
    const director = t === 'movie' ? (d.credits?.crew || []).filter(c => c.job === 'Director').map(c => c.name).join(', ') : (d.created_by || []).map(c => c.name).join(', ');
    const runtime = t === 'movie' ? (d.runtime ? `${Math.floor(d.runtime / 60)}h ${d.runtime % 60}m` : '') : (d.episode_run_time?.[0] ? `${d.episode_run_time[0]} min per episode` : '');
    const facts = [['Original title', orig && orig !== title ? orig : ''], ['Release', d.release_date || d.first_air_date || ''], ['Runtime', runtime], [t === 'tv' ? 'Created by' : 'Director', director],
    ['Country of origin', countries], ['Original language', langName(d.original_language)], ['Spoken languages', langs], ['Status', d.status || ''],
    ...(t === 'tv' ? [['Seasons', d.number_of_seasons], ['Episodes', d.number_of_episodes], ['Network', (d.networks || []).map(n => n.name).join(', ')]] : [])].filter(f => f[1]);
    const R = [];
    if (d.vote_count > 0) R.push(`<a href="https://www.themoviedb.org/${t}/${id}" target="_blank" rel="noopener"><b>TMDB</b>${d.vote_average.toFixed(1)}<small>/10 · ${d.vote_count.toLocaleString()} votes</small></a>`);
    if (o && o.imdbRating && o.imdbRating !== 'N/A') R.push(`<a href="https://www.imdb.com/title/${imdb}/" target="_blank" rel="noopener"><b>IMDB</b>${esc(o.imdbRating)}<small>/10${o.imdbVotes && o.imdbVotes !== 'N/A' ? ' · ' + esc(o.imdbVotes) + ' votes' : ''}</small></a>`);
    const rt = (o?.Ratings || []).find(r => r.Source === 'Rotten Tomatoes'), mc = (o?.Ratings || []).find(r => r.Source === 'Metacritic');
    if (rt) R.push(`<a href="https://www.rottentomatoes.com/search?search=${encodeURIComponent(title)}" target="_blank" rel="noopener" title="Opens a Rotten Tomatoes search"><b>RT</b>${esc(rt.Value)}</a>`);
    if (mc) R.push(`<a href="https://www.metacritic.com/search/${encodeURIComponent(title)}/" target="_blank" rel="noopener" title="Opens a Metacritic search"><b>METACRITIC</b>${esc(mc.Value.split('/')[0])}<small>/100</small></a>`);
    const cast = (d.credits?.cast || []).slice(0, 12);
    const sim = (d.similar?.results || []).filter(i => i.poster_path).slice(0, 12);
    if (dBody) {
      dBody.innerHTML = `
       <button class="ibtn d__x" aria-label="Close details" onclick="dlg.close()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
       <div class="d__bd">${d.backdrop_path ? `<img src="${IMG}w1280${d.backdrop_path}" alt="">` : ''}</div>
       <div class="d__main"><div class="d__poster">${d.poster_path ? `<img src="${IMG}w500${d.poster_path}" alt="Poster of ${esc(title)}">` : ''}</div>
        <div><span class="eyebrow">${t === 'tv' ? 'TV show' : 'Movie'}</span><h2>${esc(title)}</h2>
         <div class="vod-meta">${[y, (d.genres || []).map(g => g.name).join(', '), runtime, (langs || langName(d.original_language)) ? `Audio: ${langs || langName(d.original_language)}` : ''].filter(Boolean).map(m => `<span>${esc(m)}</span>`).join('')}</div>
         ${d.tagline ? `<p class="tag">${esc(d.tagline)}</p>` : ''}
         <h3>Ratings</h3>${R.length ? `<div class="rates">${R.join('')}</div>` : '<p class="ov" style="color:var(--vod-text-3)">No ratings available yet.</p>'}
         <h3>Overview</h3><p class="ov">${esc(d.overview || 'No synopsis available.')}</p>
         <h3>Details</h3><dl class="vod-facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd style="margin:0">${esc(v)}</dd>`).join('')}</dl>
         <div style="display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1rem">
           <button class="btn btn-primary" style="background:linear-gradient(100deg,#e50914,#b81d24);color:#fff;border-color:transparent;cursor:pointer" onclick="window.playTitle('${t}','${id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Play</button>
           <a class="btn" href="https://www.themoviedb.org/${t}/${id}" target="_blank" rel="noopener">View on TMDb</a>${imdb ? `<a class="btn" href="https://www.imdb.com/title/${imdb}/" target="_blank" rel="noopener">View on IMDb</a>` : ''}
         </div>
         ${cast.length ? `<h3>Cast</h3><div class="cast">${cast.map(c => `<a href="https://www.themoviedb.org/person/${c.id}" target="_blank" rel="noopener">${c.profile_path ? `<img src="${IMG}w185${c.profile_path}" alt="" loading="lazy">` : '<span class="ph"></span>'}${esc(c.name)}<small>${esc(c.character || '')}</small></a>`).join('')}</div>` : ''}
         ${t === 'tv' && d.seasons?.length ? `<h3>Seasons</h3><div class="seasons">${d.seasons.filter(s => s.season_number > 0).map(s => `<div><span>${esc(s.name)}</span><small>${s.episode_count} episodes${s.air_date ? ' · ' + s.air_date.slice(0, 4) : ''}</small></div>`).join('')}</div>` : ''}
         ${sim.length ? `<h3>More like this</h3><div class="vod-rail" style="margin-right:-1rem">${sim.map(i => card(i, t)).join('')}</div>` : ''}
        </div></div>`;
      dBody.scrollTop = 0;
    }
    document.title = `${title} · PRAKHAR TV+`; dlg.addEventListener('close', () => document.title = 'PRAKHAR TV+ · Discover movies and shows', { once: true });
  } catch (e) { if (dBody) dBody.innerHTML = `<div class="status" style="padding:5rem 1rem">Could not load details. ${esc(e.message)}</div>`; }
}

/* ---------- reveal and section loading ---------- */
function reveal() {
  $$('.reveal').forEach(el => {
    el.classList.add('in');
    if (el.dataset.load) loadSection(el);
  });
  if (typeof loadIndia === 'function') loadIndia();
  if (typeof loadIntl === 'function') loadIntl();

  const links = $$('.nav a[data-nav]');
  if (links.length) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(l => l.classList.toggle('on', l.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-40% 0px -55% 0px' });
    ['trending', 'indian', 'international', 'genres'].forEach(i => {
      const el = $('#' + i);
      if (el) io.observe(el);
    });
  }
}

/* ---------- boot and global init ---------- */
async function boot() {
  try {
    const [m, t] = await Promise.all([tmdb('/genre/movie/list'), tmdb('/genre/tv/list')]);
    [...m.genres, ...t.genres].forEach(g => genreNames.set(g.id, g.name));
  } catch (e) {
    console.warn('[VOD] TMDb genres load warning:', e);
  }

  // Setup DOM components safely
  buildFilterUI();

  loadIndia = browser({
    chips: '#inLang', rail: '#inRail', seg: '#inType', all: '#inAll', list: INDIA, origin: 'in',
    params: (g) => ({ with_origin_country: 'IN', with_original_language: g.lang, sort_by: 'popularity.desc', 'vote_count.gte': 5 })
  });

  loadIntl = browser({
    chips: '#ntLang', rail: '#ntRail', seg: '#ntType', all: '#ntAll', list: INTL, origin: 'intl',
    params: (g) => { const p = { with_original_language: g.lang, sort_by: 'popularity.desc', 'vote_count.gte': 20 }; if (g.country) p.with_origin_country = g.country; return p; }
  });

  buildGenres();
  initHero();
  reveal();
  setupDetailsRouting();
  route();

  // Search input binding
  const qInput = $('#q');
  if (qInput) {
    qInput.addEventListener('input', debounce(e => {
      const v = e.target.value.trim();
      if (v.length < 2) { if (!v && exEl && !exEl.hidden && X.q) closeExplore(); return; }
      if (exEl && exEl.hidden) openExplore({ q: v }, 'Search'); else { X.q = v; X.person = null; const exTitle = $('#exTitle'); if (exTitle) exTitle.textContent = 'Search'; runExplore(true); } X.q = v;
    }, 350));
  }

  const exPerson = $('#exPerson');
  if (exPerson) {
    exPerson.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; X.person = { id: b.dataset.p, name: b.dataset.name }; X.q = ''; const exTitle = $('#exTitle'); if (exTitle) exTitle.textContent = b.dataset.name; runExplore(true); });
  }

  $$('[data-go]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openExplore({ type: a.dataset.go, sort: 'popularity.desc' }, a.dataset.go === 'tv' ? 'TV shows' : 'Movies'); }));
  $$('[data-nav]').forEach(a => a.addEventListener('click', e => { if (exEl && !exEl.hidden) { e.preventDefault(); closeExplore(); const t = $(a.getAttribute('href')); if (t) setTimeout(() => t.scrollIntoView(), 30); } }));

  window._vodBooted = true;
  console.log('[VOD] Discover Engine fully booted and ready.');
}

window.initVodDiscovery = function () {
  if (!window._vodBooted) {
    boot();
  } else {
    reveal();
    if (typeof loadIndia === 'function') loadIndia();
    if (typeof loadIntl === 'function') loadIntl();
    const hero = $('#hero');
    if (hero && (!hero.innerHTML || hero.innerHTML.includes('Loading'))) {
      initHero();
    }
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { boot(); });
} else {
  boot();
}
