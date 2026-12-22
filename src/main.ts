import './style.css';
import rawSpaces from '../data/spaces.json';
import { BOSTON, createMap } from './map/index';
import { geocode, locateUser, withDistance, type LatLng } from './geo';
import { activeFilterCount, applyFilters, emptyFilters, type FilterState, type SortKey } from './filters';
import { formatTime } from './hours';
import { initTheme, onSystemThemeChange, toggleTheme } from './theme';
import { REPO_URL, suggestSpaceUrl } from './links';
import {
  $,
  accessCounts,
  renderAccessFilters,
  renderDetail,
  renderEquipmentFilters,
  renderTagPopover,
  renderResults,
  renderVenueFilters,
  toast,
} from './ui';
import type { AccessType, EquipmentCategory, Space, SpaceWithDistance, VenueType } from './types';

const spaces = rawSpaces as Space[];
const MI_TO_KM = 1.609344;
const RADIUS_ANY = 51; // slider max means "any distance"

initTheme();

// ---------- State ----------
type RefSource = 'you' | 'search' | 'default';
let refPoint: LatLng = BOSTON;
let refSource: RefSource = 'default';
let refLabel = 'downtown Boston';
const filters: FilterState = emptyFilters();
let activeId: string | null = null;
let visible: SpaceWithDistance[] = [];

// ---------- Elements ----------
const els = {
  map: $('#map'),
  results: $('#results'),
  count: $('#result-count'),
  sort: $<HTMLSelectElement>('#sort'),
  search: $<HTMLInputElement>('#search'),
  locate: $('#locate'),
  filters: $('#filters'),
  filtersToggle: $('#filters-toggle'),
  filtersClose: $('#filters-close'),
  filtersClear: $('#filters-clear'),
  filterCount: $('#filter-count'),
  accessFs: $('#filter-access'),
  equipmentFs: $('#filter-equipment'),
  venueFs: $('#filter-venue'),
  radius: $<HTMLInputElement>('#filter-radius'),
  radiusOut: $('#radius-out'),
  openNow: $<HTMLInputElement>('#open-now'),
  hoursWhen: $<HTMLDetailsElement>('#hours-when'),
  dayChips: $('#day-chips'),
  time: $<HTMLInputElement>('#filter-time'),
  timeOut: $('#time-out'),
  hoursHint: $('#hours-hint'),
  list: $('#list'),
  listToggle: $('#list-toggle'),
  listToggleLabel: $('#list-toggle-label'),
  detail: $('#detail'),
  detailBody: $('#detail-body'),
  detailClose: $('#detail-close'),
  theme: $('#theme-toggle'),
  about: $('#about'),
  aboutLink: $('#about-link'),
  aboutClose: $('#about-close'),
  popover: $('#tag-popover'),
  suggest: $<HTMLAnchorElement>('#suggest-link'),
  source: $<HTMLAnchorElement>('#source-link'),
};

els.suggest.href = suggestSpaceUrl();
els.source.href = REPO_URL;

// ---------- Map ----------
const mapCtl = createMap(els.map);
mapCtl.onSelect((id) => select(id, { pan: false }));

// ---------- Filters UI ----------
renderAccessFilters(els.accessFs, accessCounts(spaces));
renderEquipmentFilters(els.equipmentFs, new Set(spaces.flatMap((s) => s.equipmentCategories)));
renderVenueFilters(els.venueFs, new Set(spaces.map((s) => s.venueType)));

els.filters.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.type !== 'checkbox' || input.id === 'open-now') return;
  const set =
    input.name === 'access' ? (filters.access as Set<string>)
    : input.name === 'equipment' ? (filters.equipment as Set<string>)
    : input.name === 'venue' ? (filters.venue as Set<string>)
    : null;
  if (!set) return;
  if (input.checked) set.add(input.value);
  else set.delete(input.value);
  update();
});

els.radius.addEventListener('input', () => {
  const v = Number(els.radius.value);
  filters.radiusKm = v >= RADIUS_ANY ? null : v * MI_TO_KM;
  els.radiusOut.textContent = v >= RADIUS_ANY ? 'any distance' : `${v} mi`;
  update();
});

// ---------- Hours filter ----------
// "Open now" wins. Otherwise a chosen day (and optional time on the slider) filters by posted hours.
function syncHours() {
  const day = els.dayChips.querySelector<HTMLInputElement>('input[name=day]:checked');
  const t = Number(els.time.value);
  if (els.openNow.checked) {
    filters.hours = { mode: 'now', day: new Date().getDay(), minutes: null };
  } else if (day) {
    filters.hours = { mode: 'at', day: Number(day.value), minutes: t > 0 ? t * 15 : null };
  } else {
    filters.hours = { mode: 'off', day: new Date().getDay(), minutes: null };
  }
  els.timeOut.textContent = t > 0 ? formatTime(t * 15) : 'any time that day';
  els.hoursHint.hidden = filters.hours.mode === 'off';
  update();
}
els.openNow.addEventListener('change', syncHours);
els.dayChips.addEventListener('change', () => {
  els.hoursWhen.open = true;
  syncHours();
});
els.time.addEventListener('input', () => {
  // Moving the slider without a day picked means "today".
  if (!els.dayChips.querySelector<HTMLInputElement>('input[name=day]:checked')) {
    const today = els.dayChips.querySelector<HTMLInputElement>(`input[name=day][value="${new Date().getDay()}"]`);
    if (today) today.checked = true;
  }
  syncHours();
});

els.filtersToggle.addEventListener('click', () => setFiltersOpen(els.filters.hidden));
els.filtersClose.addEventListener('click', () => setFiltersOpen(false));
els.filtersClear.addEventListener('click', () => {
  filters.access.clear();
  filters.equipment.clear();
  filters.venue.clear();
  filters.radiusKm = null;
  els.radius.value = String(RADIUS_ANY);
  els.radiusOut.textContent = 'any distance';
  els.filters.querySelectorAll<HTMLInputElement>('input[type=checkbox], input[type=radio]').forEach((c) => { c.checked = false; });
  els.time.value = '0';
  els.hoursWhen.open = false;
  syncHours();
});

function setFiltersOpen(open: boolean) {
  els.filters.hidden = !open;
  els.filtersToggle.setAttribute('aria-expanded', String(open));
  if (open) closeDetail();
}

// ---------- Sort & search ----------
els.sort.addEventListener('change', () => {
  filters.sort = els.sort.value as SortKey;
  update();
});

let searchTimer: number | undefined;
els.search.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    filters.query = els.search.value;
    update();
    if (filters.query && window.innerWidth < 800) setListOpen(true);
  }, 120);
});
els.search.addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  const q = els.search.value.trim();
  if (!q) return;
  // If the text already matches a space, treat Enter as "pick the first match".
  filters.query = q;
  const matches = applyFilters(withDistance(spaces, refPoint), { ...filters, radiusKm: null });
  if (matches.length > 0) {
    update();
    select(matches[0].id, { pan: true });
    return;
  }
  // Otherwise treat it as a place name: geocode and move the reference point.
  els.search.disabled = true;
  try {
    const hit = await geocode(q);
    if (!hit) {
      toast(`Couldn't find "${q}".`);
      return;
    }
    filters.query = '';
    els.search.value = '';
    setReference(hit, 'search', hit.label.split(',').slice(0, 2).join(','));
    update();
    mapCtl.flyTo(hit, 12);
    toast(`Showing spaces near ${refLabel}.`);
  } catch {
    toast('Place search is unavailable right now.');
  } finally {
    els.search.disabled = false;
    els.search.focus();
  }
});

// ---------- Location ----------
els.locate.addEventListener('click', () => requestLocation(true));

async function requestLocation(fromUser: boolean) {
  els.locate.classList.add('active');
  try {
    const pos = await locateUser();
    setReference(pos, 'you', 'your location');
    update();
    mapCtl.setUser(pos);
    focusAround(pos);
    if (fromUser) toast('Centered on your location.');
  } catch {
    if (fromUser) toast('Location unavailable. Check your browser permissions.');
    else toast('Showing Boston. Tap the target icon to use your location.', 4500);
    if (refSource !== 'you') {
      setReference(BOSTON, 'default', 'downtown Boston');
      update();
      focusAround(BOSTON);
    }
  } finally {
    els.locate.classList.toggle('active', refSource === 'you');
  }
}

function setReference(pos: LatLng, source: RefSource, label: string) {
  refPoint = pos;
  refSource = source;
  refLabel = label;
  if (source !== 'you') mapCtl.setUser(null);
}

/** Fit the map to the nearest handful of visible spaces plus the reference point. */
function focusAround(pos: LatLng) {
  const nearest = visible.slice().sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0)).slice(0, 6);
  if (nearest.length) mapCtl.fitSpaces(nearest, pos);
  else mapCtl.flyTo(pos, 12);
}

// ---------- Render ----------
function update() {
  visible = applyFilters(withDistance(spaces, refPoint), filters);
  mapCtl.setSpaces(visible);
  renderResults(els.results, visible, activeId);
  closeTagPopover();
  const n = activeFilterCount(filters);
  els.filterCount.hidden = n === 0;
  els.filterCount.textContent = String(n);
  const from = refSource === 'default' ? 'Distances from downtown Boston' : `Distances from ${refLabel}`;
  els.count.textContent = `${visible.length} of ${spaces.length} space${spaces.length === 1 ? '' : 's'} · ${from}`;
  if (activeId && !visible.some((s) => s.id === activeId)) closeDetail();
}

els.results.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  if (target.closest('.tag[data-cat]')) return; // handled by the popover
  const card = target.closest<HTMLElement>('.result');
  if (card?.dataset.id) select(card.dataset.id, { pan: true });
});
els.results.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const card = e.target as HTMLElement;
  if (!card.classList.contains('result') || !card.dataset.id) return;
  e.preventDefault();
  select(card.dataset.id, { pan: true });
});

// ---------- Equipment tag popover ----------
// Tapping any category tag shows the models that space has for it.
let popoverAnchor: HTMLElement | null = null;
let popoverOpenedAt = 0;
function openTagPopover(tag: HTMLElement) {
  const space = spaces.find((x) => x.id === tag.dataset.space);
  const cat = tag.dataset.cat as EquipmentCategory | undefined;
  if (!space || !cat) return;
  if (popoverAnchor === tag) { closeTagPopover(); return; }
  renderTagPopover(els.popover, space, cat);
  els.popover.hidden = false;
  popoverAnchor = tag;
  popoverOpenedAt = performance.now();
  tag.setAttribute('aria-expanded', 'true');
  positionPopover(tag);
}
function positionPopover(tag: HTMLElement) {
  const r = tag.getBoundingClientRect();
  const pop = els.popover;
  const margin = 8;
  const w = Math.min(320, window.innerWidth - margin * 2);
  pop.style.width = `${w}px`;
  let left = r.left;
  if (left + w > window.innerWidth - margin) left = window.innerWidth - margin - w;
  if (left < margin) left = margin;
  const h = pop.offsetHeight;
  let top = r.bottom + 6;
  let above = false;
  if (top + h > window.innerHeight - margin && r.top - h - 6 > margin) { top = r.top - h - 6; above = true; }
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  pop.classList.toggle('above', above);
}
function closeTagPopover() {
  if (els.popover.hidden) return;
  els.popover.hidden = true;
  popoverAnchor?.removeAttribute('aria-expanded');
  popoverAnchor = null;
}
document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const tag = target.closest<HTMLElement>('.tag[data-cat]');
  if (tag) { e.stopPropagation(); openTagPopover(tag); return; }
  if (!els.popover.contains(target)) closeTagPopover();
});
// Close when the thing it is anchored to scrolls away. A tap can itself nudge the list into
// view and fire a scroll event a frame later, so ignore scrolls right after opening.
document.addEventListener('scroll', () => {
  if (performance.now() - popoverOpenedAt > 400) closeTagPopover();
}, { capture: true, passive: true });
window.addEventListener('resize', () => closeTagPopover());

// ---------- Detail panel ----------
function select(id: string, opts: { pan: boolean }) {
  const s = visible.find((x) => x.id === id) ?? withDistance(spaces, refPoint).find((x) => x.id === id);
  if (!s) return;
  activeId = id;
  mapCtl.highlight(id);
  renderDetail(els.detailBody, s);
  closeTagPopover();
  els.detail.hidden = false;
  els.detail.querySelector('.detail-inner')?.scrollTo(0, 0);
  els.results.querySelectorAll('.result').forEach((b) => {
    const on = (b as HTMLElement).dataset.id === id;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  if (window.innerWidth < 800) setListOpen(false);
  setFiltersOpen(false);
  if (opts.pan) mapCtl.flyTo({ lat: s.lat, lng: s.lng }, Math.max(mapCtl.getZoom(), 14));
  history.replaceState(null, '', `#space=${encodeURIComponent(id)}`);
}

function closeDetail() {
  if (els.detail.hidden) return;
  els.detail.hidden = true;
  activeId = null;
  mapCtl.highlight(null);
  els.results.querySelectorAll('.result.active').forEach((b) => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  history.replaceState(null, '', location.pathname + location.search);
}
els.detailClose.addEventListener('click', closeDetail);
mapCtl.onBackgroundClick(closeDetail);

// ---------- Mobile list sheet ----------
function setListOpen(open: boolean) {
  els.list.classList.toggle('open', open);
  els.listToggle.setAttribute('aria-expanded', String(open));
  els.listToggleLabel.textContent = open ? 'Show map' : 'Show list';
  if (open) closeDetail();
}
els.listToggle.addEventListener('click', () => setListOpen(!els.list.classList.contains('open')));

// ---------- Theme ----------
els.theme.addEventListener('click', () => {
  toggleTheme();
  mapCtl.refreshTheme();
});
onSystemThemeChange(() => mapCtl.refreshTheme());

// ---------- About ----------
els.aboutLink.addEventListener('click', (e) => {
  e.preventDefault();
  els.about.hidden = false;
  els.aboutClose.focus();
});
els.aboutClose.addEventListener('click', () => { els.about.hidden = true; });
els.about.addEventListener('click', (e) => {
  if (e.target === els.about) els.about.hidden = true;
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!els.popover.hidden) closeTagPopover();
  else if (!els.about.hidden) els.about.hidden = true;
  else if (!els.filters.hidden) setFiltersOpen(false);
  else if (!els.detail.hidden) closeDetail();
});

// Open/closed status drifts with the clock: re-render once a minute.
window.setInterval(() => {
  update();
  if (activeId) {
    const s = visible.find((x) => x.id === activeId);
    if (s) renderDetail(els.detailBody, s);
  }
}, 60_000);

// ---------- Boot ----------
update();
const hashId = new URLSearchParams(location.hash.slice(1)).get('space');
if (hashId && spaces.some((s) => s.id === hashId)) {
  select(hashId, { pan: true });
  // Still fetch location for distances, but don't move the map away from the linked space.
  locateUser().then((pos) => {
    setReference(pos, 'you', 'your location');
    mapCtl.setUser(pos);
    els.locate.classList.add('active');
    update();
  }).catch(() => { /* keep default */ });
} else {
  mapCtl.fitSpaces(visible, BOSTON);
  requestLocation(false);
}

// Keep TypeScript aware of the narrow string unions used in the filter sets.
export type { AccessType, EquipmentCategory, VenueType };
