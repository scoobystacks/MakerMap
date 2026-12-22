import { formatDistance } from './geo';
import { nowIn, openStatus, weeklyRows, type OpenStatus } from './hours';
import { escapeHtml } from './html';
import { icons, type IconName } from './icons';
import { directionsUrl, googleMapsUrl, reportCorrectionUrl } from './links';
import {
  ACCESS_DESCRIPTIONS,
  ACCESS_LABELS,
  ACCESS_SHORT,
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_FAMILY,
  EQUIPMENT_HINTS,
  EQUIPMENT_LABELS,
  FAMILY_LABELS,
  FAMILY_ORDER,
  VENUE_LABELS,
  type AccessType,
  type EquipmentCategory,
  type EquipmentFamily,
  type Space,
  type SpaceWithDistance,
  type VenueType,
} from './types';

export function $<T extends HTMLElement = HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el;
}

const VENUE_ICON: Record<VenueType, IconName> = {
  makerspace: 'makerspace',
  library: 'library',
  university: 'university',
  corporate: 'corporate',
  studio: 'studio',
  community: 'community',
};

/** A category tag. It is a button: tapping it opens a popover listing that space's models. */
function equipTag(c: EquipmentCategory, spaceId: string): string {
  return `<button type="button" class="tag fam-${EQUIPMENT_FAMILY[c]}" data-space="${escapeHtml(spaceId)}" data-cat="${c}" aria-haspopup="dialog">${escapeHtml(EQUIPMENT_LABELS[c])}</button>`;
}

function accessBadge(a: AccessType, long = false): string {
  return `<span class="badge-access ${a}">${icons[a]}<span>${long ? ACCESS_LABELS[a] : ACCESS_SHORT[a]}</span></span>`;
}

function statusChip(st: OpenStatus): string {
  return `<span class="status ${st.state}"><span class="status-dot" aria-hidden="true"></span>${escapeHtml(st.text)}</span>`;
}

function venueLine(s: Space, withState = false): string {
  const who = s.affiliation ? `${escapeHtml(s.affiliation)} · ` : '';
  const place = withState ? `${escapeHtml(s.city)}, ${escapeHtml(s.state)}` : escapeHtml(s.city);
  return `${icons[VENUE_ICON[s.venueType]]}<span>${who}${escapeHtml(VENUE_LABELS[s.venueType])} · ${place}</span>`;
}

/**
 * Equipment tags for a card. Takes one tag from each shop area first (digital, wood, metal, ...)
 * so the breadth of a shop reads at a glance, then fills in the rest.
 */
function cardTags(s: Space, max: number): string {
  const byFamily = new Map<EquipmentFamily, EquipmentCategory[]>();
  for (const c of s.equipmentCategories) byFamily.set(EQUIPMENT_FAMILY[c], [...(byFamily.get(EQUIPMENT_FAMILY[c]) ?? []), c]);
  const ordered: EquipmentCategory[] = [];
  for (let round = 0; ordered.length < s.equipmentCategories.length; round++) {
    for (const f of FAMILY_ORDER) {
      const c = byFamily.get(f)?.[round];
      if (c) ordered.push(c);
    }
  }
  const shown = ordered.slice(0, max).map((c) => equipTag(c, s.id)).join('');
  const more = ordered.length > max ? `<span class="tag more">+${ordered.length - max}</span>` : '';
  return shown + more;
}

export function renderResults(list: HTMLElement, spaces: SpaceWithDistance[], activeId: string | null, now: Date = new Date()): void {
  if (spaces.length === 0) {
    list.innerHTML = `<li class="empty">No spaces match. Try widening the distance or clearing a filter.</li>`;
    return;
  }
  list.innerHTML = spaces
    .map((s) => {
      const st = openStatus(s.openHours, s.openHours ? nowIn(s.openHours.timezone, now) : { day: now.getDay(), minutes: 0 });
      const active = s.id === activeId;
      return `<li>
        <div class="result access-${s.access}${active ? ' active' : ''}" role="button" tabindex="0" data-id="${s.id}" aria-pressed="${active}">
          <div class="result-top">
            ${accessBadge(s.access)}
            <span class="result-dist">${formatDistance(s.distanceKm)}</span>
          </div>
          <span class="result-name">${escapeHtml(s.name)}</span>
          <span class="result-venue">${venueLine(s)}</span>
          <span class="result-status">${statusChip(st)}</span>
          <span class="result-tags">${cardTags(s, 5)}</span>
        </div>
      </li>`;
    })
    .join('');
}

function link(href: string, label: string, cls = '', ext = true): string {
  return `<a class="${cls}" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(label)}${ext ? icons.external : ''}</a>`;
}

function section(kind: string, icon: IconName, title: string, body: string): string {
  return `<section class="sec sec-${kind}">
    <h3 class="sec-title">${icons[icon]}<span>${title}</span></h3>
    <div class="sec-body">${body}</div>
  </section>`;
}

function modelList(items: string[] | undefined): string {
  if (!items?.length) return '<p class="muted small">Specific models not listed.</p>';
  return `<ul class="equip">${items.map((e) => `<li>${icons.check}<span>${escapeHtml(e)}</span></li>`).join('')}</ul>`;
}

function groupedEquipment(s: Space): string {
  const groups = new Map<EquipmentFamily, EquipmentCategory[]>();
  for (const c of s.equipmentCategories) {
    const f = EQUIPMENT_FAMILY[c];
    groups.set(f, [...(groups.get(f) ?? []), c]);
  }
  const families = FAMILY_ORDER.filter((f) => groups.has(f))
    .map(
      (f) => `<div class="fam-row">
        <span class="fam-label fam-${f}">${FAMILY_LABELS[f]}</span>
        ${groups.get(f)!.map((c) => `<div class="cat-row">${equipTag(c, s.id)}${modelList(s.equipment[c])}</div>`).join('')}
      </div>`,
    )
    .join('');
  const other = s.equipment.other?.length
    ? `<div class="fam-row"><span class="fam-label fam-other">Also</span><div class="cat-row">${modelList(s.equipment.other)}</div></div>`
    : '';
  return families + other;
}

/** Popover body for a tapped category tag. */
export function renderTagPopover(el: HTMLElement, s: Space, c: EquipmentCategory): void {
  const hint = EQUIPMENT_HINTS[c];
  el.innerHTML = `
    <div class="pop-head">
      <span class="tag fam-${EQUIPMENT_FAMILY[c]}">${escapeHtml(EQUIPMENT_LABELS[c])}</span>
      <span class="muted small">at ${escapeHtml(s.name)}</span>
    </div>
    ${hint ? `<p class="muted small">${escapeHtml(hint)}</p>` : ''}
    ${modelList(s.equipment[c])}
    ${s.equipmentUrl ? `<p class="small">${link(s.equipmentUrl, 'Full equipment list')}</p>` : ''}`;
}

export function renderDetail(body: HTMLElement, s: SpaceWithDistance, now: Date = new Date()): void {
  const year = now.getFullYear();
  const years = s.founded !== null ? year - s.founded : null;
  const operating =
    s.founded !== null
      ? `<strong>Since ${s.founded}</strong>${years && years >= 1 ? ` <span class="muted">· about ${years} year${years === 1 ? '' : 's'}</span>` : ''}${s.foundedNote ? `<div class="muted small">${escapeHtml(s.foundedNote)}</div>` : ''}`
      : '<span class="muted">Founding year unknown</span>';
  const dist = s.distanceKm !== null ? `<span class="detail-dist">${icons.pin}${formatDistance(s.distanceKm)} away</span>` : '';
  const st = openStatus(s.openHours, s.openHours ? nowIn(s.openHours.timezone, now) : { day: now.getDay(), minutes: 0 });


  const hoursTable = s.openHours
    ? `<table class="hours-table"><tbody>${weeklyRows(s.openHours)
        .map((r) => `<tr${r.today ? ' class="today"' : ''}><th scope="row">${escapeHtml(r.days)}</th><td>${escapeHtml(r.hours)}</td></tr>`)
        .join('')}</tbody></table>${s.openHours.note ? `<p class="muted small">${escapeHtml(s.openHours.note)}</p>` : ''}`
    : '';
  const hoursBody = `
    <div class="status-row">${statusChip(st)}</div>
    ${hoursTable}
    ${s.hours ? `<p class="small${s.openHours ? ' muted' : ''}">${escapeHtml(s.hours)}</p>` : ''}
    ${s.hoursUrl ? `<p class="small">${link(s.hoursUrl, 'Current hours on their site')}</p>` : ''}`;

  const contact = [
    s.phone ? `<a class="contact" href="tel:${escapeHtml(s.phone.replace(/[^+\d]/g, ''))}">${icons.phone}<span>${escapeHtml(s.phone)}</span></a>` : '',
    s.email ? `<a class="contact" href="mailto:${escapeHtml(s.email)}">${icons.mail}<span>${escapeHtml(s.email)}</span></a>` : '',
  ].filter(Boolean).join('');

  body.innerHTML = `
    <header class="detail-head access-${s.access}">
      <div class="detail-badges">${accessBadge(s.access, true)}${dist}</div>
      <h2 id="detail-title">${escapeHtml(s.name)}</h2>
      <div class="result-venue">${venueLine(s, true)}</div>
    </header>
    <p class="detail-desc">${escapeHtml(s.description)}</p>
    <div class="actions">
      ${link(s.website, 'Website', 'btn btn-sm btn-primary', false)}
      ${link(googleMapsUrl(s), 'Google Maps', 'btn btn-sm', false)}
      ${link(directionsUrl(s), 'Directions', 'btn btn-sm', false)}
    </div>

    ${section(`access-${s.access}`, s.access, 'How to get in', `
      <p>${escapeHtml(s.accessSummary)}</p>
      ${s.eligibility ? `<p class="kv"><span class="k">Who</span><span>${escapeHtml(s.eligibility)}</span></p>` : ''}
      ${s.accessUrl ? `<p class="small">${link(s.accessUrl, 'Access details')}</p>` : ''}`)}

    ${section('equipment', 'tools', 'Equipment', `
      ${groupedEquipment(s)}
      ${s.equipmentUrl ? `<p class="small">${link(s.equipmentUrl, 'Full equipment list')}</p>` : ''}`)}

    ${section(`hours hours-${st.state}`, 'clock', 'Hours', hoursBody)}

    ${section('location', 'pin', 'Location', `
      <p>${escapeHtml(s.address)}</p>`)}

    ${section('history', 'history', 'Operating', `<p>${operating}</p>`)}

    ${contact ? section('contact', 'phone', 'Contact', `<div class="contacts">${contact}</div>`) : ''}

    <footer class="detail-foot">
      <p>${icons.calendar} Last verified ${escapeHtml(s.lastVerified)}. Hours and prices change; confirm before visiting.</p>
      <p>${link(reportCorrectionUrl(s), 'Report a correction')}</p>
      ${s.sources.length ? `<details><summary>Sources (${s.sources.length})</summary><ul>${s.sources.map((u) => `<li>${link(u, shortUrl(u), '', false)}</li>`).join('')}</ul></details>` : ''}
    </footer>`;
}

function shortUrl(u: string): string {
  try {
    const x = new URL(u);
    const path = x.pathname.length > 40 ? x.pathname.slice(0, 38) + '…' : x.pathname;
    return x.hostname.replace(/^www\./, '') + (path === '/' ? '' : path);
  } catch {
    return u;
  }
}

export function renderAccessFilters(fs: HTMLElement, counts: Record<AccessType, number>): void {
  const html = (Object.keys(ACCESS_LABELS) as AccessType[])
    .map(
      (a) => `<label class="check">
        <input type="checkbox" name="access" value="${a}">
        <span class="dot dot-${a}" aria-hidden="true"></span>
        <span><strong>${ACCESS_LABELS[a]}</strong> <span class="muted">(${counts[a] ?? 0})</span><small>${ACCESS_DESCRIPTIONS[a]}</small></span>
      </label>`,
    )
    .join('');
  fs.insertAdjacentHTML('beforeend', html);
}

export function renderEquipmentFilters(fs: HTMLElement, present: Set<EquipmentCategory>): void {
  const cats = EQUIPMENT_CATEGORIES.filter((c) => present.has(c));
  const html = `<div class="chips">${cats
    .map((c) => {
      const hint = EQUIPMENT_HINTS[c];
      return `<label class="chip fam-${EQUIPMENT_FAMILY[c]}"${hint ? ` title="${escapeHtml(hint)}"` : ''}><input type="checkbox" name="equipment" value="${c}">${EQUIPMENT_LABELS[c]}</label>`;
    })
    .join('')}</div>`;
  fs.insertAdjacentHTML('beforeend', html);
}

export function renderVenueFilters(fs: HTMLElement, present: Set<VenueType>): void {
  const kinds = (Object.keys(VENUE_LABELS) as VenueType[]).filter((v) => present.has(v));
  const html = `<div class="chips">${kinds
    .map((v) => `<label class="chip"><input type="checkbox" name="venue" value="${v}">${icons[VENUE_ICON[v]]}${VENUE_LABELS[v]}</label>`)
    .join('')}</div>`;
  fs.insertAdjacentHTML('beforeend', html);
}

export function accessCounts(spaces: Space[]): Record<AccessType, number> {
  const c: Record<AccessType, number> = { free: 0, paid: 0, restricted: 0 };
  for (const s of spaces) c[s.access]++;
  return c;
}

let toastTimer: number | undefined;
export function toast(msg: string, ms = 3500): void {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, ms);
}
