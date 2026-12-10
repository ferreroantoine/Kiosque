// Watchlist : les films et séries à voir, en grille d'affiches. On ajoute un titre (l'affiche est trouvée
// toute seule, via /api/watchlist/search), on le coche une fois vu. Stockée dans le navigateur, comme les notes.
import { h, svg, store, api, fillArea } from '../lib.js';

const KEY = 'kiosque.watchlist';
const KINDS = {
  film: { label: 'Film', icon: 'play' },
  serie: { label: 'Série', icon: 'tv' },
};
const FILTERS = [
  { value: 'all', label: 'Tout' },
  { value: 'film', label: 'Films' },
  { value: 'serie', label: 'Séries' },
];

const search = (q, type) => api(`/api/watchlist/search?${new URLSearchParams({ q, type })}`);

export function buildWatchlist(sec, body, actions, card) {
  let items = store.get(KEY, []);
  let filter = 'all';
  let kind = 'film';
  let showSeen = false;
  let results = [];
  let picked = 0; // index dans results, -1 = sans affiche
  let searchTimer;
  let searchSeq = 0;

  // --- filtres + bouton d'ajout
  const filterBtns = FILTERS.map((f) => h('button', {
    class: 'wl-seg-btn', type: 'button', 'aria-pressed': String(f.value === filter),
    onclick: () => { filter = f.value; syncSeg(filterBtns, FILTERS, filter); render(); },
  }, f.label));
  const addBtn = h('button', { class: 'round-btn', type: 'button', title: 'Ajouter un titre', 'aria-label': 'Ajouter un titre', html: svg('plus') });

  // --- formulaire : titre, type, puis choix de l'affiche parmi les résultats
  const title = h('input', { class: 'input', type: 'text', placeholder: 'Titre du film ou de la série', maxlength: 200, 'aria-label': 'Titre' });
  const kindOpts = Object.keys(KINDS).map((k) => ({ value: k }));
  const kindBtns = Object.entries(KINDS).map(([k, v]) => h('button', {
    class: 'wl-seg-btn', type: 'button', 'aria-pressed': String(k === kind),
    onclick: () => { kind = k; syncSeg(kindBtns, kindOpts, kind); title.focus(); lookup(); },
  }, v.label));
  const picker = h('div', { class: 'wl-picker', hidden: true, role: 'listbox', 'aria-label': 'Choisir l’affiche' });
  const form = h('form', { class: 'note-form', hidden: true },
    title,
    picker,
    h('div', { class: 'note-form-row' },
      h('div', { class: 'wl-seg wl-kind', role: 'group', 'aria-label': 'Type' }, kindBtns),
      h('button', { class: 'btn', type: 'button', onclick: () => closeForm() }, 'Annuler'),
      h('button', { class: 'btn btn-primary', type: 'submit' }, 'Ajouter')));

  const { fill, scroll: list } = fillArea(sec.maxHeight || sec.minHeight || 420);
  list.classList.add('wl-list');

  body.append(h('div', { class: 'notes watchlist' },
    h('div', { class: 'notes-bar' }, h('div', { class: 'wl-seg', role: 'group', 'aria-label': 'Filtrer' }, filterBtns), addBtn),
    form,
    fill));

  const badge = card.querySelector('.badge');

  addBtn.addEventListener('click', () => (form.hidden ? openForm() : closeForm()));
  form.addEventListener('submit', (e) => { e.preventDefault(); add(); });
  title.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeForm(); });
  title.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(lookup, 350); });

  function syncSeg(btns, opts, value) {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i].value === value)));
  }

  function openForm() {
    if (filter !== 'all') { kind = filter; syncSeg(kindBtns, kindOpts, kind); }
    form.hidden = false;
    addBtn.classList.add('is-open');
    title.focus();
  }

  function closeForm() {
    form.hidden = true;
    addBtn.classList.remove('is-open');
    resetForm();
  }

  function resetForm() {
    clearTimeout(searchTimer);
    searchTimer = null;
    searchSeq++;
    title.value = '';
    results = [];
    picked = 0;
    renderPicker();
  }

  // --- recherche des affiches pendant la frappe
  async function lookup() {
    clearTimeout(searchTimer);
    searchTimer = null;
    const q = title.value.trim();
    const seq = ++searchSeq;
    if (q.length < 2) { results = []; renderPicker(); return; }
    picker.hidden = false;
    picker.classList.add('is-loading');
    try {
      const found = await search(q, kind);
      if (seq !== searchSeq) return;
      results = found;
    } catch {
      if (seq !== searchSeq) return;
      results = [];
    }
    picked = results.length ? 0 : -1;
    picker.classList.remove('is-loading');
    renderPicker();
  }

  function renderPicker() {
    picker.classList.remove('is-loading');
    if (title.value.trim().length < 2) { picker.hidden = true; picker.replaceChildren(); return; }
    picker.hidden = false;
    const opt = (i, content, label) => {
      return h('button', {
        class: 'wl-pick', type: 'button', role: 'option', 'aria-selected': String(picked === i), title: label,
        onclick: () => { picked = i; renderPicker(); title.focus(); },
      }, content);
    };
    picker.replaceChildren(
      ...results.map((r, i) => {
        const img = h('img', { src: r.poster, alt: '', loading: 'lazy' });
        const b = opt(i, [img, h('small', {}, r.year || ' ')], `${r.name}${r.year ? ` (${r.year})` : ''}`);
        // affiche introuvable : on retire ce choix (et on bascule sur le suivant s'il était sélectionné)
        img.addEventListener('error', () => {
          b.remove();
          results[i] = { ...r, poster: null };
          if (picked === i) { picked = results.findIndex((x) => x.poster); renderPicker(); }
        }, { once: true });
        return b;
      }).filter((_, i) => results[i].poster),
      opt(-1, [h('span', { class: 'wl-pick-none', html: svg(KINDS[kind].icon) }), h('small', {}, 'Sans')], 'Sans affiche'));
  }

  async function add() {
    const typed = title.value.trim();
    if (!typed) { title.focus(); return; }
    // résultats pas encore arrivés : on attend la recherche avant d'ajouter
    if (searchTimer || picker.classList.contains('is-loading')) await lookup();
    const r = picked >= 0 ? results[picked] : null;
    items.unshift({ id: Date.now(), titre: r?.name || typed, type: kind, vu: false, poster: r?.poster ?? null, annee: r?.year || '' });
    persist();
    resetForm();
    title.focus(); // on peut enchaîner plusieurs ajouts
    render();
  }

  function toggle(id) {
    items = items.map((it) => (it.id === id ? { ...it, vu: !it.vu, vuLe: it.vu ? undefined : Date.now() } : it));
    persist();
    render();
  }

  function remove(id) {
    items = items.filter((it) => it.id !== id);
    persist();
    render();
  }

  const persist = () => store.set(KEY, items);

  // Titres ajoutés avant les affiches : on va chercher la leur une fois.
  async function backfill() {
    const missing = items.filter((it) => it.poster === undefined);
    for (const it of missing) {
      const found = await search(it.titre, it.type).catch(() => null);
      if (!found) continue; // service injoignable : on réessaiera au prochain chargement
      const r = found[0];
      items = items.map((x) => (x.id === it.id ? { ...x, poster: r?.poster ?? null, annee: x.annee || r?.year || '' } : x));
    }
    if (missing.length) { persist(); render(); }
  }

  // --- rendu
  function render() {
    const shown = filter === 'all' ? items : items.filter((it) => it.type === filter);
    const todo = shown.filter((it) => !it.vu);
    const seen = shown.filter((it) => it.vu).sort((a, b) => (b.vuLe ?? 0) - (a.vuLe ?? 0));
    const left = items.filter((it) => !it.vu).length;

    badge.hidden = !left;
    badge.textContent = left;

    const children = [];
    if (todo.length) children.push(h('div', { class: 'wl-grid' }, todo.map(poster)));
    else children.push(h('p', { class: 'empty' }, items.length
      ? 'Rien à voir ici, tout est vu 🎉'
      : 'Ta watchlist est vide. Clique sur + pour ajouter un film ou une série.'));

    if (seen.length) {
      children.push(h('button', {
        class: 'wl-seen-toggle', type: 'button', 'aria-expanded': String(showSeen),
        onclick: () => { showSeen = !showSeen; render(); },
        html: svg('chevron'),
      }, h('span', {}, `Déjà vus (${seen.length})`)));
      if (showSeen) children.push(h('div', { class: 'wl-grid' }, seen.map(poster)));
    }
    list.replaceChildren(...children);
  }

  function poster(it) {
    const k = KINDS[it.type] ?? KINDS.film;
    const check = h('button', {
      class: 'wl-act wl-check', type: 'button', 'aria-pressed': String(it.vu),
      title: it.vu ? 'Remettre à voir' : 'Marquer comme vu', 'aria-label': it.vu ? 'Remettre à voir' : 'Marquer comme vu',
      html: svg('check'), onclick: () => toggle(it.id),
    });

    const del = h('button', { class: 'wl-act wl-del', type: 'button', title: 'Supprimer', 'aria-label': 'Supprimer', html: svg('trash') });
    // suppression en deux temps, comme les notes
    let armed;
    del.addEventListener('click', () => {
      if (del.classList.contains('is-armed')) { remove(it.id); return; }
      del.classList.add('is-armed');
      del.title = 'Cliquer encore pour supprimer';
      clearTimeout(armed);
      armed = setTimeout(() => { del.classList.remove('is-armed'); del.title = 'Supprimer'; }, 2500);
    });

    const fallback = () => h('div', { class: 'wl-noposter' }, h('span', { html: svg(k.icon) }), h('strong', {}, it.titre));
    const art = h('div', { class: 'wl-art' });
    if (it.poster) {
      const img = h('img', { src: it.poster, alt: '', loading: 'lazy', draggable: 'false' });
      img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
      art.append(img);
    } else art.append(fallback());
    art.append(
      h('span', { class: 'wl-kind-tag', title: k.label, html: svg(k.icon) }),
      h('div', { class: 'wl-acts' }, check, del));

    return h('figure', { class: `wl-item${it.vu ? ' is-seen' : ''}` },
      art,
      h('figcaption', {}, h('span', { class: 'wl-title' }, it.titre), it.annee ? h('small', {}, it.annee) : null));
  }

  render();
  backfill();
}
