// Watchlist : les films et séries à voir, en grille d'affiches. La liste est dans la config de la section
// et se modifie en mode édition (recherche d'affiches, ajout, « déjà vu »), comme les autres sections.
import { h, svg, fillArea } from '../lib.js';
import { openSectionEditor } from '../editor.js';

const KINDS = {
  film: { label: 'Film', icon: 'play' },
  serie: { label: 'Série', icon: 'tv' },
};
const FILTERS = [
  { value: 'all', label: 'Tout' },
  { value: 'film', label: 'Films' },
  { value: 'serie', label: 'Séries' },
];

// Les anciennes versions gardaient la liste dans le navigateur : l'éditeur propose de la reprendre.
export const LEGACY_KEY = 'kiosque.watchlist';

export function buildWatchlist(sec, body, actions, card) {
  const items = (sec.items ?? []).filter((it) => it.titre);
  let filter = 'all';
  let showSeen = false;

  const filterBtns = FILTERS.map((f) => h('button', {
    class: 'wl-seg-btn', type: 'button', 'aria-pressed': String(f.value === filter),
    onclick: () => {
      filter = f.value;
      filterBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(FILTERS[i].value === filter)));
      render();
    },
  }, f.label));

  const { fill, scroll: list } = fillArea(sec.maxHeight || sec.minHeight || 420);
  list.classList.add('wl-list');

  // les filtres ne servent que s'il y a des films et des séries
  const mixed = new Set(items.map((it) => it.type || 'film')).size > 1;
  body.append(h('div', { class: 'notes watchlist' },
    mixed ? h('div', { class: 'notes-bar' }, h('div', { class: 'wl-seg', role: 'group', 'aria-label': 'Filtrer' }, filterBtns)) : null,
    fill));

  const badge = card.querySelector('.badge');

  function render() {
    const shown = filter === 'all' ? items : items.filter((it) => (it.type || 'film') === filter);
    const todo = shown.filter((it) => !it.vu);
    const seen = shown.filter((it) => it.vu);
    const left = items.filter((it) => !it.vu).length;

    if (badge) { badge.hidden = !left; badge.textContent = left; }

    const children = [];
    if (todo.length || !seen.length) {
      children.push(h('div', { class: 'wl-grid' }, todo.map(poster), addTile()));
      if (!items.length) children.push(h('p', { class: 'empty wl-empty' }, 'Ta watchlist est vide. Passe en mode édition (le crayon) pour ajouter des films et des séries.'));
    } else {
      children.push(h('p', { class: 'empty' }, 'Rien à voir ici, tout est vu 🎉'), h('div', { class: 'wl-grid' }, addTile()));
    }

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

  // Tuile « Ajouter », visible seulement en mode édition
  const addTile = () => h('button', {
    class: 'wl-item wl-add', type: 'button',
    onclick: () => openSectionEditor(sec.id, { addItem: true }),
  }, h('span', { class: 'wl-art', html: svg('plus') }), h('span', { class: 'wl-title' }, 'Ajouter'));

  function poster(it) {
    const k = KINDS[it.type] ?? KINDS.film;
    const fallback = () => h('div', { class: 'wl-noposter' }, h('span', { html: svg(k.icon) }), h('strong', {}, it.titre));
    const art = h('div', { class: 'wl-art' });
    if (it.poster) {
      const img = h('img', { src: it.poster, alt: '', loading: 'lazy', draggable: 'false', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
      art.append(img);
    } else art.append(fallback());
    art.append(h('span', { class: 'wl-kind-tag', title: k.label, html: svg(k.icon) }));
    if (it.vu) art.append(h('span', { class: 'wl-seen-mark', title: 'Déjà vu', html: svg('check') }));

    // en mode édition, un clic ouvre le titre dans le formulaire de la section (voir editor.js)
    return h('figure', { class: `wl-item${it.vu ? ' is-seen' : ''}`, 'data-id': it.id, title: it.titre },
      art,
      h('figcaption', {}, h('span', { class: 'wl-title' }, it.titre), it.annee ? h('small', {}, it.annee) : null));
  }

  render();
}

