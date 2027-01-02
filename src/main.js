import './styles.css';
import { isConfigured, supabase } from './lib/supabase.js';
import {
  DEFAULT_COLORS,
  DEFAULT_TYPES,
  GLITTER_SIZES,
  SEASONS,
  DEFAULT_MOODS
} from './lib/constants.js';
import { scorePolishes, getCurrentSeason } from './lib/recommendations.js';
import { uploadTwoSizePhoto } from './lib/storage.js';
import { parseCSV, mapCsvRowsToPolishes } from './lib/csv.js';
import {
  polishMatchesHexColors,
  minPolishColorDistance,
  closestColorName
} from './lib/colorMatcher.js';

const THEME_MODES = ['system', 'light', 'dark', 'pastel'];
const PASTEL_SUBS = ['soft', 'complementary', 'contrasting'];
const WEAR_ROLES = [
  { value: 'full_hand', label: 'Full hand' },
  { value: 'base', label: 'Base' },
  { value: 'accent', label: 'Accent' },
  { value: 'topper', label: 'Topper' },
  { value: 'top_coat', label: 'Top coat' }
];

const state = {
  tab: 'collection',
  theme: localStorage.getItem('gp_theme') || 'system',
  pastel: localStorage.getItem('gp_pastel') || 'soft',
  user: null,
  authLoading: isConfigured,
  authMode: 'signin', // 'signin' | 'signup'
  authMessage: '',
  authError: '',
  loadingData: false,
  dataError: '',
  polishes: [],
  wearLogs: [],
  customTags: [],
  search: '',
  danOnly: false,
  magneticOnly: false,
  unwornOnly: false,
  ratedOnly: false,
  statusFilter: '',
  seasonFilter: '',
  selectedColors: [],
  showColorWheel: false,
  showFilters: false,
  sortBy: 'recent',
  pageSize: 48,
  page: 1,
  recDanOnly: false,
  recMagneticOnly: false,
  recUnwornOnly: false,
  showAddForm: false,
  lastBrand: '',
  savingPolish: false,
  showWearForm: false,
  wearItems: [{ polish_id: '', role: 'full_hand', coats: '2' }],
  savingWear: false,
  wearMessage: '',
  csvStatus: '',
  importingCsv: false,
  mobileMenuOpen: false,
  sidebarMode: localStorage.getItem('gp_sidebar') === 'collapsed' ? 'collapsed' : 'expanded',
  selectedPolishId: null,
  editingField: null,
  detailSaveStatus: ''
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function applyTheme() {
  const root = document.documentElement;
  let effective = state.theme;
  if (effective === 'system') {
    effective = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  root.setAttribute('data-theme', effective);
  if (effective === 'pastel') {
    root.setAttribute('data-pastel', state.pastel);
  } else {
    root.removeAttribute('data-pastel');
  }
}

function cycleTheme() {
  const idx = THEME_MODES.indexOf(state.theme);
  state.theme = THEME_MODES[(idx + 1) % THEME_MODES.length];
  localStorage.setItem('gp_theme', state.theme);
  applyTheme();
  render();
}

async function loadUserData() {
  if (!supabase || !state.user) return;
  state.loadingData = true;
  state.dataError = '';
  render();

  try {
    const [polishesRes, logsRes, tagsRes] = await Promise.all([
      supabase.from('polishes').select('*').order('created_at', { ascending: false }),
      supabase
        .from('wear_logs')
        .select('*, wear_log_polishes(id, polish_id, role, coats)')
        .order('worn_date', { ascending: false })
        .limit(100),
      supabase.from('custom_tags').select('*').order('label', { ascending: true })
    ]);

    const errors = [];
    if (polishesRes.error) errors.push(`Polishes: ${polishesRes.error.message}`);
    else if (polishesRes.data) state.polishes = polishesRes.data;

    if (logsRes.error) errors.push(`Wear logs: ${logsRes.error.message}`);
    else if (logsRes.data) state.wearLogs = logsRes.data;

    if (tagsRes.error) errors.push(`Tags: ${tagsRes.error.message}`);
    else if (tagsRes.data) state.customTags = tagsRes.data;

    if (errors.length) state.dataError = errors.join(' • ');
  } catch (err) {
    state.dataError = err?.message || 'Could not reach Supabase database.';
  } finally {
    state.loadingData = false;
    render();
  }
}

const THEME_ICONS = {
  system: '◐',
  light: '☀️',
  dark: '🌙',
  pastel: '🎨'
};

const NAV_TABS = [
  { id: 'collection', icon: '💅', label: 'Collection' },
  { id: 'pick', icon: '✨', label: 'Pick for Me' },
  { id: 'history', icon: '📅', label: 'History' },
  { id: 'settings', icon: '⚙️', label: 'Settings' }
];

const TAB_TITLES = {
  collection: 'Collection',
  pick: 'Pick for Me',
  history: 'History & Recap',
  settings: 'Settings'
};

function renderBrandMark() {
  return `<span class="brand-mark" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="5.5" rx="1.5" /><path d="M10.5 8h3l1 2.5h-5l1-2.5z" /><path d="M6.5 13.5a3 3 0 0 1 3-3h5a3 3 0 0 1 3 3V19a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 6.5 19v-5.5z" /><path d="M9.5 15.5h5" /></svg></span>`;
}

function renderBrandTitle() {
  return `<span class="brand-title"><span class="brand-get">Get</span> <em class="brand-polished">Polished</em></span>`;
}

const PANEL_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></svg>`;
const SIGNOUT_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>`;

function renderTopbar(showNav = false) {
  const label = state.theme === 'pastel' ? `Pastel (${state.pastel})` : state.theme;
  const icon = THEME_ICONS[state.theme] || '◐';
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-left">
          ${
            showNav
              ? `<button class="icon-btn menu-btn" id="menuBtn" type="button" aria-label="Open menu" aria-expanded="${state.mobileMenuOpen}">☰</button>
                 <button class="icon-btn topbar-sidebar-toggle" id="topbarSidebarToggle" type="button" title="Show sidebar" aria-label="Show sidebar">${PANEL_ICON_SVG}</button>`
              : ''
          }
          <div class="topbar-brand ${showNav ? 'mobile-only-brand' : ''}">
            ${renderBrandMark()}
            <h1>${renderBrandTitle()}</h1>
          </div>
          ${showNav ? `<h2 class="page-heading desktop-only-heading">${TAB_TITLES[state.tab] || 'Collection'}</h2>` : ''}
        </div>
        <button class="theme-btn" id="themeBtn" type="button" title="Theme: ${label}" aria-label="Switch theme (currently ${label})" data-theme-icon="${state.theme}">${icon}</button>
      </div>
    </header>
  `;
}

function renderSidebar() {
  const isCollapsed = state.sidebarMode === 'collapsed';
  return `
    <aside class="sidebar" aria-label="Main navigation" aria-hidden="${isCollapsed}">
      <div class="sidebar-brand">
        <div class="sidebar-brand-left">
          ${renderBrandMark()}
          <span class="sidebar-title">${renderBrandTitle()}</span>
        </div>
        <button class="sidebar-toggle-btn" id="sidebarToggleBtn" type="button" title="Collapse sidebar" aria-label="Collapse sidebar">
          ${PANEL_ICON_SVG}
        </button>
      </div>
      <nav class="sidebar-nav">
        ${NAV_TABS.map(
          (t) => `
          <button class="sidebar-item ${state.tab === t.id ? 'active' : ''}" data-tab="${t.id}" type="button" title="${t.label}" aria-label="${t.label}">
            <span class="sidebar-icon" aria-hidden="true">${t.icon}</span>
            <span class="sidebar-label">${t.label}</span>
          </button>`
        ).join('')}
      </nav>
      <div class="sidebar-footer">
        <div class="sidebar-user">${escapeHtml(state.user?.email || '')}</div>
        <button class="sidebar-signout" id="sidebarSignOutBtn" type="button" title="Sign out" aria-label="Sign out">
          <span class="sidebar-signout-icon" aria-hidden="true">${SIGNOUT_ICON_SVG}</span>
          <span class="sidebar-signout-text">Sign out</span>
        </button>
      </div>
    </aside>
  `;
}

function renderMobileDrawer() {
  if (!state.mobileMenuOpen) return '';
  return `
    <div class="drawer-backdrop" id="drawerBackdrop"></div>
    <aside class="drawer" aria-label="Mobile navigation">
      <div class="drawer-header">
        <span class="sidebar-title">${renderBrandTitle()}</span>
        <button class="icon-btn" id="closeDrawerBtn" type="button" aria-label="Close menu">✕</button>
      </div>
      <nav class="sidebar-nav">
        ${NAV_TABS.map(
          (t) => `
          <button class="sidebar-item ${state.tab === t.id ? 'active' : ''}" data-tab="${t.id}" type="button">
            <span class="sidebar-icon" aria-hidden="true">${t.icon}</span>
            <span class="sidebar-label">${t.label}</span>
          </button>`
        ).join('')}
      </nav>
      <div class="sidebar-footer">
        <div class="sidebar-user">${escapeHtml(state.user?.email || '')}</div>
        <button class="sidebar-signout" id="drawerSignOutBtn" type="button">Sign out</button>
      </div>
    </aside>
  `;
}

function findDuplicates(brand, name) {
  const b = brand.trim().toLowerCase();
  const n = name.trim().toLowerCase();
  if (!n) return [];
  return state.polishes.filter((p) => {
    const pn = (p.name || '').toLowerCase();
    const pb = (p.brand || '').toLowerCase();
    return pn === n || (b && pb === b && pn.includes(n));
  });
}

function renderSetupCard() {
  return `
    <div class="container">
      <div class="card">
        <h2 style="margin-top:0">Connect Supabase to get started</h2>
        <p class="muted">
          This app is ready to run, and your schema is in <code>supabase/schema.sql</code>.
          Create a free Supabase project (no credit card required), run the SQL script,
          then copy <code>.env.example</code> to <code>.env</code> with your public URL and publishable/anon key.
        </p>
        <p class="muted">
          Once configured, reload the page to sign in and start organizing your 500+ polishes.
        </p>
      </div>
    </div>
  `;
}

function renderAuthScreen() {
  const isSignup = state.authMode === 'signup';
  return `
    <div class="container" style="max-width:420px;margin-top:24px">
      <div class="card">
        <h2 style="margin-top:0">${isSignup ? 'Create owner account' : 'Sign in to Get Polished'}</h2>
        <p class="muted">Your nail polish collection is private and protected by Supabase Row Level Security.</p>
        ${state.authError ? `<div class="warn-banner">${escapeHtml(state.authError)}</div>` : ''}
        ${state.authMessage ? `<div class="card" style="background:var(--surface-alt);margin-bottom:12px">${escapeHtml(state.authMessage)}</div>` : ''}
        <form id="authForm">
          <div class="field">
            <label>Email</label>
            <input name="email" type="email" required autocomplete="email" placeholder="you@example.com" />
          </div>
          <div class="field">
            <label>Password</label>
            <input name="password" type="password" required minlength="6" autocomplete="${isSignup ? 'new-password' : 'current-password'}" placeholder="At least 6 characters" />
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" type="submit" style="flex:1">${isSignup ? 'Create account' : 'Sign in'}</button>
          </div>
        </form>
        <p class="muted" style="margin-bottom:0;margin-top:12px;text-align:center">
          <button class="btn" id="toggleAuthMode" type="button" style="border:none;background:transparent;color:var(--accent);padding:4px">
            ${isSignup ? 'Already have an account? Sign in' : 'First time here? Create account'}
          </button>
        </p>
      </div>
    </div>
  `;
}

function hslToHex(h, s, l) {
  const s1 = s / 100;
  const l1 = l / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s1 * Math.min(l1, 1 - l1);
  const f = (n) => l1 - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function buildHexPalette(radius = 6, hexR = 13) {
  const cells = [];
  const sqrt3 = Math.sqrt(3);
  const maxDist = radius * sqrt3 * hexR;

  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      // Pointy-top axial to pixel coordinates
      const x = hexR * sqrt3 * (q + r / 2);
      const y = hexR * 1.5 * r;
      const dist = Math.hypot(x, y);
      const norm = Math.min(1, dist / maxDist);

      let hex = '#ffffff';
      if (q !== 0 || r !== 0) {
        // Angle mapped so top is blue/navy, right is purple/magenta, bottom is red/orange/yellow, left is green/teal
        const deg = (Math.atan2(y, x) * 180) / Math.PI;
        const hue = (deg + 330 + 360) % 360;
        const sat = Math.round(35 + norm * 65);
        const light = Math.round(94 - norm * 62);
        hex = hslToHex(hue, sat, light);
      }

      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        pts.push(`${(x + hexR * Math.cos(a)).toFixed(1)},${(y + hexR * Math.sin(a)).toFixed(1)}`);
      }
      cells.push({ q, r, x, y, hex, points: pts.join(' ') });
    }
  }
  return cells;
}

const HEX_CELLS = buildHexPalette(6, 13);

const NEUTRAL_COLORS = [
  { name: 'White', hex: '#fafafa' },
  { name: 'Silver', hex: '#c3cad4' },
  { name: 'Grey', hex: '#828791' },
  { name: 'Charcoal', hex: '#41444c' },
  { name: 'Black', hex: '#18181e' },
  { name: 'Nude', hex: '#dab69b' },
  { name: 'Brown', hex: '#824b28' }
];

function getActiveFilterCount() {
  let n = 0;
  if (state.danOnly) n++;
  if (state.magneticOnly) n++;
  if (state.unwornOnly) n++;
  if (state.ratedOnly) n++;
  if (state.statusFilter) n++;
  if (state.seasonFilter) n++;
  n += state.selectedColors.length;
  return n;
}

function renderColorWheel() {
  const selected = state.selectedColors;
  const maxSelected = selected.length >= 3;
  // Render unselected cells first, selected cells last so their white+black border stays on top
  const ordered = [
    ...HEX_CELLS.filter((c) => !selected.includes(c.hex)),
    ...HEX_CELLS.filter((c) => selected.includes(c.hex))
  ];

  return `
    <div class="card color-wheel-card">
      <div class="filter-group-header">
        <strong>Color Picker <span class="muted">(${selected.length}/3 selected — matches approximate tags)</span></strong>
        ${selected.length ? `<button class="btn-link" id="clearColorsBtn" type="button">Clear</button>` : ''}
      </div>
      <div class="hex-picker-layout">
        <svg class="hex-picker-svg" viewBox="-165 -150 330 300" role="group" aria-label="Hexagon color picker">
          ${ordered
            .map((c) => {
              const active = selected.includes(c.hex);
              const disabled = !active && maxSelected;
              const name = closestColorName(c.hex);
              return `<polygon
                class="hex-cell ${active ? 'active' : ''} ${disabled ? 'disabled' : ''}"
                points="${c.points}"
                fill="${c.hex}"
                data-wheel-color="${c.hex}"
              ><title>${escapeHtml(`~${name} (${c.hex})`)}</title></polygon>`;
            })
            .join('')}
        </svg>
        <div class="neutral-swatches">
          <div class="muted" style="font-size:0.75rem;margin-bottom:6px">Neutrals &amp; Metals</div>
          <div class="neutral-grid">
            ${NEUTRAL_COLORS.map((c) => {
              const active = selected.includes(c.hex);
              const disabled = !active && maxSelected;
              return `<button
                class="neutral-chip ${active ? 'active' : ''} ${disabled ? 'disabled' : ''}"
                data-wheel-color="${c.hex}"
                type="button"
              >
                <span class="neutral-dot" style="background:${c.hex}"></span>${escapeHtml(c.name)}
              </button>`;
            }).join('')}
          </div>
          ${
            selected.length
              ? `<div class="selected-colors-row">
                  ${selected
                    .map((hex) => {
                      const label = closestColorName(hex);
                      return `<button class="neutral-chip active" data-wheel-color="${hex}" type="button">
                        <span class="neutral-dot" style="background:${hex}"></span>~${escapeHtml(label)} ×
                      </button>`;
                    })
                    .join('')}
                </div>`
              : `<p class="muted" style="margin:10px 0 0;font-size:0.8rem">Tap up to 3 hexagons to filter polishes with similar color tags.</p>`
          }
        </div>
      </div>
    </div>
  `;
}

function renderCollectionTab() {
  const filtered = state.polishes.filter((p) => {
    if (state.danOnly && !p.is_dan_color) return false;
    if (state.magneticOnly && !p.is_magnetic) return false;
    if (state.unwornOnly && p.last_worn_at) return false;
    if (state.ratedOnly && (p.rating === null || p.rating === undefined)) return false;
    if (state.statusFilter && p.status !== state.statusFilter) return false;
    if (state.seasonFilter && !(p.seasons || []).includes(state.seasonFilter)) return false;
    if (state.selectedColors.length > 0 && !polishMatchesHexColors(p, state.selectedColors)) {
      return false;
    }
    if (state.search) {
      const q = state.search.toLowerCase();
      const hay = `${p.name} ${p.brand} ${(p.colors || []).join(' ')} ${(p.types || []).join(' ')} ${p.notes || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Sort
  filtered.sort((a, b) => {
    if (state.sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
    if (state.sortBy === 'brand') return (a.brand || '').localeCompare(b.brand || '') || (a.name || '').localeCompare(b.name || '');
    if (state.sortBy === 'rating') return (Number(b.rating ?? -1) - Number(a.rating ?? -1));
    if (state.sortBy === 'most_worn') return (b.wear_count || 0) - (a.wear_count || 0);
    if (state.sortBy === 'least_worn') {
      const ad = a.last_worn_at || '0000-01-01';
      const bd = b.last_worn_at || '0000-01-01';
      return ad.localeCompare(bd);
    }
    if (state.sortBy === 'recent' && state.selectedColors.length > 0) {
      return minPolishColorDistance(a, state.selectedColors) - minPolishColorDistance(b, state.selectedColors);
    }
    return 0; // 'recent' keeps API order
  });

  const shown = filtered.slice(0, state.page * state.pageSize);
  const activeCount = getActiveFilterCount();

  return `
    <div class="container">
      <div class="collection-toolbar">
        <input id="searchInput" class="search-input" type="search" placeholder="Search name, brand, color, type, notes..." value="${escapeHtml(state.search)}" />
        <div class="toolbar-actions">
          <button class="chip chip-emoji ${state.showColorWheel || state.selectedColors.length ? 'active' : ''}" id="toggleWheelBtn" type="button" title="Filter by color" aria-label="Filter by color${state.selectedColors.length ? ` (${state.selectedColors.length} selected)` : ''}">
            <span aria-hidden="true">🎨</span>${state.selectedColors.length ? `<span class="chip-count">${state.selectedColors.length}</span>` : ''}
          </button>
          <button class="chip ${state.showFilters || activeCount ? 'active' : ''}" id="toggleFiltersBtn" type="button">
            Filters${activeCount ? ` <span class="chip-count">(${activeCount})</span>` : ''}
          </button>
          <div class="sort-select-wrap">
            <select id="sortSelect" class="sort-select" aria-label="Sort polishes">
              <option value="recent" ${state.sortBy === 'recent' ? 'selected' : ''}>Newest</option>
              <option value="name" ${state.sortBy === 'name' ? 'selected' : ''}>Name A–Z</option>
              <option value="brand" ${state.sortBy === 'brand' ? 'selected' : ''}>Brand A–Z</option>
              <option value="rating" ${state.sortBy === 'rating' ? 'selected' : ''}>Top Rated</option>
              <option value="most_worn" ${state.sortBy === 'most_worn' ? 'selected' : ''}>Most Worn</option>
              <option value="least_worn" ${state.sortBy === 'least_worn' ? 'selected' : ''}>Least Recent</option>
            </select>
            <span class="sort-select-chevron" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg></span>
          </div>
          ${activeCount || state.search ? `<button class="btn-link" id="resetFiltersBtn" type="button">Reset</button>` : ''}
        </div>
      </div>

      ${state.showColorWheel ? renderColorWheel() : ''}

      ${
        state.showFilters
          ? `
        <div class="card filter-panel">
          <div class="filter-group">
            <div class="filter-group-label">Quick Flags</div>
            <div class="filter-chips-wrap">
              <button class="chip chip-emoji ${state.danOnly ? 'active' : ''}" id="danChip" type="button" title="Dan Color" aria-label="Dan Color" aria-pressed="${state.danOnly}">🩷</button>
              <button class="chip chip-emoji ${state.magneticOnly ? 'active' : ''}" id="magneticChip" type="button" title="Magnetic" aria-label="Magnetic" aria-pressed="${state.magneticOnly}">🧲</button>
              <button class="chip ${state.unwornOnly ? 'active' : ''}" id="unwornChip" type="button" aria-pressed="${state.unwornOnly}">Unworn</button>
              <button class="chip chip-emoji ${state.ratedOnly ? 'active' : ''}" id="ratedChip" type="button" title="Rated" aria-label="Rated" aria-pressed="${state.ratedOnly}">⭐</button>
            </div>
          </div>
          <div class="filter-group">
            <div class="filter-group-label">Status</div>
            <div class="filter-chips-wrap">
              ${['owned', 'wishlist', 'low', 'destashed']
                .map(
                  (st) =>
                    `<button class="chip ${state.statusFilter === st ? 'active' : ''}" data-status-filter="${st}" type="button">${st}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="filter-group">
            <div class="filter-group-label">Season</div>
            <div class="filter-chips-wrap">
              ${SEASONS.map(
                (s) =>
                  `<button class="chip ${state.seasonFilter === s ? 'active' : ''}" data-season="${s}" type="button">${s}</button>`
              ).join('')}
            </div>
          </div>
        </div>
      `
          : `
        <div class="chips">
          <button class="chip chip-emoji ${state.danOnly ? 'active' : ''}" id="danChip" type="button" title="Dan Color" aria-label="Dan Color" aria-pressed="${state.danOnly}">🩷</button>
          <button class="chip chip-emoji ${state.magneticOnly ? 'active' : ''}" id="magneticChip" type="button" title="Magnetic" aria-label="Magnetic" aria-pressed="${state.magneticOnly}">🧲</button>
          <button class="chip ${state.unwornOnly ? 'active' : ''}" id="unwornChip" type="button" aria-pressed="${state.unwornOnly}">Unworn</button>
          <button class="chip chip-emoji ${state.ratedOnly ? 'active' : ''}" id="ratedChip" type="button" title="Rated" aria-label="Rated" aria-pressed="${state.ratedOnly}">⭐</button>
          ${SEASONS.map(
            (s) =>
              `<button class="chip ${state.seasonFilter === s ? 'active' : ''}" data-season="${s}" type="button">${s}</button>`
          ).join('')}
        </div>
      `
      }

      ${
        state.showAddForm
          ? `
        <form class="card" id="addPolishForm">
          <h3 style="margin-top:0">Add Polish</h3>
          <div id="dupWarning"></div>
          <div class="field">
            <label>Nails photo (auto-compressed)</label>
            <input type="file" name="photo" id="addPhoto" accept="image/*" />
          </div>
          <div class="field">
            <label>Bottle photo (optional)</label>
            <input type="file" name="bottle_photo" accept="image/*" />
          </div>
          <div class="field">
            <label>Brand</label>
            <input name="brand" id="addBrand" value="${escapeHtml(state.lastBrand)}" placeholder="e.g., ILNP, Mooncat" />
          </div>
          <div class="field">
            <label>Name *</label>
            <input name="name" id="addName" required placeholder="e.g., Velvet Midnight" />
          </div>
          <div class="field">
            <label>Colors (comma-separated)</label>
            <input name="colors" placeholder="${DEFAULT_COLORS.slice(0, 4).join(', ')}..." />
          </div>
          <div class="field">
            <label>Types (comma-separated)</label>
            <input name="types" placeholder="${DEFAULT_TYPES.slice(0, 4).join(', ')}..." />
          </div>
          <div class="field">
            <label>Glitter Size</label>
            <select name="glitter_size">
              ${GLITTER_SIZES.map((g) => `<option value="${g}">${g}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Seasons (comma-separated)</label>
            <input name="seasons" placeholder="${SEASONS.join(', ')}" />
          </div>
          <div class="field" style="display:flex;gap:10px;flex-wrap:wrap">
            <label class="inline-check" title="Dan Color" aria-label="Dan Color"><input type="checkbox" name="is_dan_color" /> <span aria-hidden="true">🩷</span></label>
            <label class="inline-check" title="Magnetic" aria-label="Magnetic"><input type="checkbox" name="is_magnetic" /> <span aria-hidden="true">🧲</span></label>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" type="submit" data-mode="close" ${state.savingPolish ? 'disabled' : ''}>
              ${state.savingPolish ? 'Saving...' : 'Save'}
            </button>
            <button class="btn" type="submit" data-mode="another" ${state.savingPolish ? 'disabled' : ''}>Save & Add Another</button>
            <button class="btn" type="button" id="cancelAdd">Cancel</button>
          </div>
        </form>
      `
          : ''
      }

      <p class="muted" style="margin:8px 0 4px">${state.loadingData ? 'Loading collection...' : `${filtered.length} polish(es) shown`}</p>
      <div class="grid">
        ${shown
          .map((p) => {
            const hasRating = p.rating !== null && p.rating !== undefined;
            const tagsLine = [...(p.colors || []).slice(0, 2), ...(p.types || []).slice(0, 1)].join(' · ');

            return `
              <div class="tile tile-clickable" data-open-polish="${p.id}" role="button" tabindex="0">
                <div class="tile-media">
                  ${
                    p.cover_thumb_url
                      ? `<img class="tile-img" src="${escapeHtml(p.cover_thumb_url)}" alt="${escapeHtml(p.name)}" loading="lazy" decoding="async" />`
                      : `<div class="tile-img tile-img-empty"><span aria-hidden="true">💅</span><small>No photo</small></div>`
                  }
                  ${polishOverlayHtml(p)}
                </div>
                <div class="tile-meta">
                  <div class="tile-name">${escapeHtml(p.name)}</div>
                  <div class="tile-subrow">
                    <span class="tile-brand">${escapeHtml(p.brand || '—')}</span>
                    <span class="tile-badges">
                      ${hasRating ? `<span class="tile-badge">★${Number(p.rating)}</span>` : ''}
                      ${p.is_magnetic ? `<span class="tile-badge" title="Magnetic">🧲</span>` : ''}
                      ${p.is_dan_color ? `<span class="tile-badge" title="Dan Color">🩷</span>` : ''}
                    </span>
                  </div>
                  ${tagsLine ? `<div class="tile-tags">${escapeHtml(tagsLine)}</div>` : ''}
                </div>
              </div>`;
          })
          .join('')}
      </div>

      ${
        shown.length < filtered.length
          ? `<div style="text-align:center;margin-top:14px">
               <button class="btn" id="loadMoreBtn" type="button">Load more (${filtered.length - shown.length} left)</button>
             </div>`
          : ''
      }
    </div>
    <button class="fab" id="fabAdd" type="button" aria-label="Add polish">+</button>
  `;
}

function polishOverlayHtml(p) {
  const hasRating = p.rating !== null && p.rating !== undefined;
  const lines = [
    p.colors?.length ? `Colors: ${p.colors.join(', ')}` : '',
    p.types?.length ? `Type: ${p.types.join(', ')}` : '',
    p.finish ? `Finish: ${p.finish}` : '',
    p.seasons?.length ? `Seasons: ${p.seasons.join(', ')}` : '',
    hasRating ? `Rating: ★ ${Number(p.rating)}/10` : '',
    p.wear_count ? `Worn: ${p.wear_count}×` : 'Unworn'
  ].filter(Boolean);
  return `<div class="tile-overlay">
    <div class="tile-overlay-brand">${escapeHtml(p.brand || '—')}</div>
    ${lines.map((line) => `<div class="tile-overlay-line">${escapeHtml(line)}</div>`).join('')}
  </div>`;
}

function renderPickTab() {
  const season = getCurrentSeason();
  const picks = scorePolishes(
    state.polishes,
    { danOnly: state.recDanOnly, magneticOnly: state.recMagneticOnly, unwornOnly: state.recUnwornOnly },
    state.customTags
  ).slice(0, 5);

  return `
    <div class="container">
      <div class="card">
        <h2 style="margin-top:0">Pick for Me</h2>
        <p class="muted">Season right now: <strong>${season}</strong>. Rule-based picks with zero AI cost.</p>
        <div class="chips">
          <button class="chip chip-emoji ${state.recDanOnly ? 'active' : ''}" id="recDanChip" type="button" title="Dan Color only" aria-label="Dan Color only" aria-pressed="${state.recDanOnly}">🩷</button>
          <button class="chip chip-emoji ${state.recMagneticOnly ? 'active' : ''}" id="recMagneticChip" type="button" title="Magnetic only" aria-label="Magnetic only" aria-pressed="${state.recMagneticOnly}">🧲</button>
          <button class="chip ${state.recUnwornOnly ? 'active' : ''}" id="recUnwornChip" type="button" aria-pressed="${state.recUnwornOnly}">Unworn</button>
        </div>
      </div>

      ${
        picks.length === 0
          ? `<div class="card muted empty-state">No matching owned polishes yet. Add some polishes in Collection!</div>`
          : picks
              .map(
                ({ polish, score, reasons }) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong>${escapeHtml(polish.name)}</strong>
              <span class="muted">Score: ${score}</span>
            </div>
            <div class="muted">${escapeHtml(polish.brand || 'Unknown brand')}</div>
            <div style="margin-top:6px;font-size:0.86rem">${escapeHtml(reasons.join(' • '))}</div>
          </div>`
              )
              .join('')
      }
    </div>
  `;
}

function renderHistoryTab() {
  const totalOwned = state.polishes.filter((p) => p.status === 'owned').length;
  const unworn = state.polishes.filter((p) => p.status === 'owned' && !p.last_worn_at).length;
  const danCount = state.polishes.filter((p) => p.is_dan_color).length;
  const today = new Date().toISOString().slice(0, 10);
  const polishById = new Map(state.polishes.map((p) => [p.id, p]));

  const maniWithDan = state.wearLogs.filter((log) =>
    (log.wear_log_polishes || []).some((wp) => polishById.get(wp.polish_id)?.is_dan_color)
  ).length;
  const danPct = state.wearLogs.length ? Math.round((maniWithDan / state.wearLogs.length) * 100) : 0;

  return `
    <div class="container">
      <div class="stats-grid">
        <div class="stat"><div class="stat-value">${totalOwned}</div><div class="stat-label">Owned polishes</div></div>
        <div class="stat"><div class="stat-value">${unworn}</div><div class="stat-label">Unworn gems</div></div>
        <div class="stat"><div class="stat-value">${danCount}</div><div class="stat-label">Dan colors</div></div>
        <div class="stat"><div class="stat-value">${state.wearLogs.length}</div><div class="stat-label">Manis logged (${danPct}% Dan)</div></div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h3 style="margin:0">Wear History</h3>
          <button class="btn btn-primary" id="toggleWearForm" type="button">
            ${state.showWearForm ? 'Close' : '+ Log Manicure'}
          </button>
        </div>
        ${state.wearMessage ? `<p class="muted" style="margin-bottom:0">${escapeHtml(state.wearMessage)}</p>` : ''}
      </div>

      ${
        state.showWearForm
          ? `
        <form class="card" id="wearLogForm">
          <h3 style="margin-top:0">Log a Manicure</h3>
          <div class="field">
            <label>Date worn</label>
            <input type="date" name="worn_date" value="${today}" required />
          </div>
          <div class="field">
            <label>Polishes used (add 1 or more)</label>
            ${state.wearItems
              .map(
                (item, idx) => `
              <div class="wear-item-row">
                <select data-wear-idx="${idx}" data-wear-field="polish_id" required>
                  <option value="">Select polish...</option>
                  ${state.polishes
                    .map(
                      (p) =>
                        `<option value="${p.id}" ${item.polish_id === p.id ? 'selected' : ''}>${escapeHtml(p.brand ? `${p.brand} — ${p.name}` : p.name)}</option>`
                    )
                    .join('')}
                </select>
                <select data-wear-idx="${idx}" data-wear-field="role">
                  ${WEAR_ROLES.map(
                    (r) => `<option value="${r.value}" ${item.role === r.value ? 'selected' : ''}>${r.label}</option>`
                  ).join('')}
                </select>
                <input type="number" min="1" max="10" placeholder="Coats" value="${escapeHtml(item.coats)}" data-wear-idx="${idx}" data-wear-field="coats" />
                ${
                  state.wearItems.length > 1
                    ? `<button class="btn" type="button" data-remove-wear="${idx}" style="padding:6px 10px">×</button>`
                    : `<span></span>`
                }
              </div>`
              )
              .join('')}
            <button class="btn" id="addWearItemBtn" type="button">+ Add another polish</button>
          </div>
          <div class="field">
            <label>Rating (1–5, optional)</label>
            <select name="rating">
              <option value="">No rating</option>
              <option value="5">5 — Loved it</option>
              <option value="4">4 — Great</option>
              <option value="3">3 — Good</option>
              <option value="2">2 — Meh</option>
              <option value="1">1 — Skip next time</option>
            </select>
          </div>
          <div class="field">
            <label>Mani selfie (optional, auto-compressed to WebP)</label>
            <input type="file" name="photo" accept="image/*" />
          </div>
          <div class="field">
            <label>Notes</label>
            <textarea name="notes" rows="2" placeholder="e.g., lasted 6 days, magnetized velvet style"></textarea>
          </div>
          <button class="btn btn-primary" type="submit" ${state.savingWear ? 'disabled' : ''}>
            ${state.savingWear ? 'Saving...' : 'Save Manicure'}
          </button>
        </form>
      `
          : ''
      }

      ${
        state.wearLogs.length === 0
          ? `<div class="card muted empty-state">No manicures logged yet. Tap <strong>+ Log Manicure</strong> above to record your first combo!</div>`
          : state.wearLogs
              .map((log) => {
                const combos = (log.wear_log_polishes || [])
                  .map((wp) => {
                    const p = polishById.get(wp.polish_id);
                    const name = p ? (p.brand ? `${p.brand} — ${p.name}` : p.name) : 'Polish';
                    const roleLabel = WEAR_ROLES.find((r) => r.value === wp.role)?.label || wp.role;
                    const coats = wp.coats ? ` (${wp.coats}c)` : '';
                    return `<li><strong>${escapeHtml(name)}</strong> · ${escapeHtml(roleLabel)}${escapeHtml(coats)}</li>`;
                  })
                  .join('');
                return `
                  <div class="card">
                    <div style="display:flex;justify-content:space-between;align-items:center">
                      <strong>${escapeHtml(log.worn_date)}</strong>
                      ${log.rating !== null && log.rating !== undefined ? `<span class="muted">★ ${Number(log.rating)} / 10</span>` : ''}
                    </div>
                    ${
                      log.photo_thumb_url
                        ? `<img src="${escapeHtml(log.photo_thumb_url)}" alt="Manicure photo" loading="lazy" style="width:96px;height:96px;object-fit:cover;border-radius:10px;margin-top:8px" />`
                        : ''
                    }
                    <ul style="margin:8px 0 0;padding-left:18px;font-size:0.9rem">${combos}</ul>
                    ${log.notes ? `<p class="muted" style="margin:6px 0 0">${escapeHtml(log.notes)}</p>` : ''}
                  </div>`;
              })
              .join('')
      }
    </div>
  `;
}

function renderSettingsTab() {
  return `
    <div class="container">
      <div class="card">
        <h3 style="margin-top:0">Theme</h3>
        <div class="btn-row" style="margin-bottom:10px">
          ${THEME_MODES.map(
            (m) =>
              `<button class="chip ${state.theme === m ? 'active' : ''}" data-theme-set="${m}" type="button">${m}</button>`
          ).join('')}
        </div>
        <div class="muted" style="margin-bottom:6px">Pastel sub-palette:</div>
        <div class="btn-row">
          ${PASTEL_SUBS.map(
            (sub) =>
              `<button class="chip ${state.theme === 'pastel' && state.pastel === sub ? 'active' : ''}" data-pastel-set="${sub}" type="button">${sub}</button>`
          ).join('')}
        </div>
      </div>

      <div class="card">
        <h3 style="margin-top:0">Import from CSV</h3>
        <p class="muted">
          Upload a spreadsheet exported as <code>.csv</code>. Expected columns (any order, optional except <code>name</code>):
          <code>name, brand, colors, types, glitter_size, is_dan_color, is_magnetic, seasons, holidays, moods, status, notes</code>.
          Duplicates matching the same brand + name are automatically skipped.
        </p>
        <input type="file" id="csvFileInput" accept=".csv,text/csv" ${state.importingCsv ? 'disabled' : ''} />
        ${state.csvStatus ? `<p class="muted" style="margin-bottom:0;margin-top:8px">${escapeHtml(state.csvStatus)}</p>` : ''}
      </div>

      <div class="card">
        <h3 style="margin-top:0">Custom Tags & Holidays</h3>
        <p class="muted">Default moods available: ${DEFAULT_MOODS.join(', ')}.</p>
        <p class="muted">${state.customTags.length} custom tag(s) saved in Supabase.</p>
      </div>

      <div class="card">
        <h3 style="margin-top:0">Account</h3>
        <p class="muted">Signed in as <strong>${escapeHtml(state.user?.email || '')}</strong></p>
        <button class="btn" id="signOutBtn" type="button">Sign out</button>
      </div>
    </div>
  `;
}

const RATING_OPTIONS = ['', ...Array.from({ length: 21 }, (_, i) => (i * 0.5).toString())];

const DETAIL_FIELD_CONFIG = [
  { key: 'name', label: 'Name', type: 'text', placeholder: 'Polish name' },
  { key: 'brand', label: 'Brand', type: 'text', placeholder: 'e.g., ILNP, Mooncat' },
  { key: 'rating', label: 'Rating (0–10)', type: 'rating', options: RATING_OPTIONS },
  { key: 'status', label: 'Status', type: 'select', options: ['owned', 'wishlist', 'low', 'destashed'] },
  { key: 'colors', label: 'Colors', type: 'array', placeholder: 'Comma-separated (e.g., Red, Berry)' },
  { key: 'types', label: 'Types / Effects', type: 'array', placeholder: 'Comma-separated (e.g., Shimmer, Holo)' },
  { key: 'glitter_size', label: 'Glitter Size', type: 'select', options: GLITTER_SIZES },
  { key: 'finish', label: 'Finish', type: 'select', options: ['glossy', 'matte', 'satin', 'textured'] },
  { key: 'opacity', label: 'Opacity / Coats', type: 'select', options: ['1 coat', '2 coats', '3+ coats', 'sheer/topper'] },
  { key: 'depth', label: 'Depth', type: 'select', options: ['', 'light', 'medium', 'dark'] },
  { key: 'undertone', label: 'Undertone', type: 'select', options: ['', 'cool', 'warm', 'neutral'] },
  { key: 'seasons', label: 'Seasons', type: 'array', placeholder: SEASONS.join(', ') },
  { key: 'holidays', label: 'Holidays / Occasions', type: 'array', placeholder: 'Comma-separated' },
  { key: 'moods', label: 'Moods / Vibes', type: 'array', placeholder: DEFAULT_MOODS.join(', ') },
  { key: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Formula quirks, staining warning, pairing ideas...' }
];

async function updatePolishField(polishId, key, rawValue, type = 'text') {
  const polish = state.polishes.find((p) => p.id === polishId);
  if (!polish || !supabase || !state.user) return;

  let value = rawValue;
  if (type === 'rating') {
    value = rawValue === '' || rawValue === null || rawValue === undefined ? null : Number(rawValue);
  } else if (type === 'array') {
    value = String(rawValue || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (type === 'text' || type === 'textarea') {
    value = String(rawValue ?? '').trim();
    if (key === 'name' && !value) {
      state.editingField = null;
      render();
      return;
    }
  }

  polish[key] = value;
  state.detailSaveStatus = 'Saving...';
  const statusEl = document.getElementById('detailSaveStatus');
  if (statusEl) statusEl.textContent = 'Saving...';

  const { error } = await supabase.from('polishes').update({ [key]: value }).eq('id', polishId);
  if (error) {
    state.detailSaveStatus = `Error: ${error.message}`;
  } else {
    state.detailSaveStatus = 'Saved';
  }
  const updatedStatusEl = document.getElementById('detailSaveStatus');
  if (updatedStatusEl) updatedStatusEl.textContent = state.detailSaveStatus;
}

function detailPhoto(p, kind, src) {
  const label = kind === 'nails' ? 'Nails' : 'Bottle';
  return `
    <div class="detail-photo-col">
      <span class="detail-photo-caption">${label}</span>
      ${
        src
          ? `<img class="detail-photo" src="${escapeHtml(src)}" alt="${label}: ${escapeHtml(p.name)}" />`
          : `<div class="detail-photo detail-photo-empty">No ${label.toLowerCase()} photo</div>`
      }
      <label class="photo-btn">
        ${src ? 'Edit' : 'Add'} ${label.toLowerCase()}
        <input type="file" accept="image/*" hidden data-photo-input="${kind}" data-polish-id="${p.id}" />
      </label>
    </div>`;
}

function renderPolishDetailModal() {
  if (!state.selectedPolishId) return '';
  const p = state.polishes.find((x) => x.id === state.selectedPolishId);
  if (!p) return '';

  return `
    <div class="drawer-backdrop" id="detailBackdrop"></div>
    <div class="detail-modal" role="dialog" aria-modal="true" aria-label="Polish details">
      <div class="detail-header">
        <div>
          <div class="muted" style="font-size:0.78rem">${escapeHtml(p.brand || 'No brand')}</div>
          <h2 style="margin:0;font-size:1.15rem">${escapeHtml(p.name)}</h2>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="detail-save-status" id="detailSaveStatus">${escapeHtml(state.detailSaveStatus)}</span>
          <button class="icon-btn" id="closeDetailBtn" type="button" aria-label="Close details">✕</button>
        </div>
      </div>

      <div class="detail-body">
        <div class="detail-photo-row">
          ${detailPhoto(p, 'nails', p.cover_photo_url || p.cover_thumb_url)}
          ${detailPhoto(p, 'bottle', p.bottle_photo_url || p.bottle_thumb_url)}
        </div>

        <div class="detail-toggles">
          <button class="chip chip-emoji ${p.is_dan_color ? 'active' : ''}" id="detailToggleDan" type="button" title="Dan Color" aria-label="Toggle Dan Color" aria-pressed="${Boolean(p.is_dan_color)}">
            🩷
          </button>
          <button class="chip chip-emoji ${p.is_magnetic ? 'active' : ''}" id="detailToggleMagnetic" type="button" title="Magnetic" aria-label="Toggle Magnetic" aria-pressed="${Boolean(p.is_magnetic)}">
            🧲
          </button>
        </div>

        <p class="muted" style="margin:8px 0 10px;font-size:0.8rem">Tap any field below to edit live:</p>

        <div class="detail-fields">
          ${DETAIL_FIELD_CONFIG.map((f) => {
            const isEditing = state.editingField === f.key;
            const rawVal = p[f.key];
            const displayVal = Array.isArray(rawVal)
              ? rawVal.length
                ? rawVal.join(', ')
                : ''
              : rawVal ?? '';

            let valueHtml = '';
            if (isEditing) {
              if (f.type === 'rating') {
                const startVal = displayVal !== '' && displayVal !== null && displayVal !== undefined ? Number(displayVal) : 5;
                valueHtml = `
                  <div class="rating-slider-row" id="detailRatingWrap">
                    <input class="detail-range" id="activeEditInput" type="range" min="0" max="10" step="0.5" value="${startVal}" data-edit-key="${f.key}" data-edit-type="${f.type}" />
                    <span class="rating-slider-val" id="detailRatingVal">★ ${startVal} / 10</span>
                    <button class="btn-link" type="button" id="clearDetailRatingBtn">Clear</button>
                  </div>`;
              } else if (f.type === 'select') {
                valueHtml = `
                  <select class="detail-inline-input" id="activeEditInput" data-edit-key="${f.key}" data-edit-type="${f.type}">
                    ${f.options
                      .map(
                        (opt) =>
                          `<option value="${escapeHtml(opt)}" ${String(displayVal) === String(opt) ? 'selected' : ''}>${opt === '' ? '— none —' : opt}</option>`
                      )
                      .join('')}
                  </select>`;
              } else if (f.type === 'textarea') {
                valueHtml = `<textarea class="detail-inline-input" id="activeEditInput" rows="3" data-edit-key="${f.key}" data-edit-type="${f.type}" placeholder="${escapeHtml(f.placeholder || '')}">${escapeHtml(displayVal)}</textarea>`;
              } else {
                valueHtml = `<input class="detail-inline-input" id="activeEditInput" type="text" data-edit-key="${f.key}" data-edit-type="${f.type}" value="${escapeHtml(displayVal)}" placeholder="${escapeHtml(f.placeholder || '')}" />`;
              }
            } else {
              const hasVal = displayVal !== '' && displayVal !== null && displayVal !== undefined;
              const shownText = hasVal
                ? f.type === 'rating'
                  ? `★ ${Number(displayVal)} / 10`
                  : displayVal
                : '';
              valueHtml = `<div class="detail-value ${hasVal ? '' : 'detail-value-empty'}">${hasVal ? escapeHtml(shownText) : 'Tap to add'}</div>`;
            }

            return `
              <div class="detail-row ${isEditing ? 'editing' : ''}" data-start-edit="${f.key}">
                <div class="detail-label">${f.label}</div>
                <div class="detail-control">${valueHtml}</div>
              </div>`;
          }).join('')}
        </div>

        <div class="detail-meta-footer">
          <span class="muted">Worn <strong>${p.wear_count || 0}</strong> time(s) · Last worn: <strong>${escapeHtml(p.last_worn_at || 'Never')}</strong></span>
          <button class="btn btn-danger" id="deletePolishBtn" type="button">Delete</button>
        </div>
      </div>
    </div>
  `;
}

function render() {
  const app = document.getElementById('app');
  if (!app) return;

  // UX: remember focus, caret, and scroll positions so re-rendering never feels jumpy.
  const prevActive = document.activeElement;
  const prevId = prevActive && prevActive !== document.body ? prevActive.id : '';
  const prevSel = prevId && 'selectionStart' in prevActive ? [prevActive.selectionStart, prevActive.selectionEnd] : null;
  const prevBody = document.querySelector('.detail-body');
  const prevBodyScroll = prevBody ? prevBody.scrollTop : 0;
  const modalWasOpen = Boolean(document.querySelector('.detail-modal'));

  try {
    let body = '';

    if (!isConfigured) {
      body = renderSetupCard();
    } else if (state.authLoading) {
      body = `<div class="container"><div class="card muted">Checking session...</div></div>`;
    } else if (!state.user) {
      body = renderAuthScreen();
    } else if (state.tab === 'collection') {
      body = renderCollectionTab();
    } else if (state.tab === 'pick') {
      body = renderPickTab();
    } else if (state.tab === 'history') {
      body = renderHistoryTab();
    } else {
      body = renderSettingsTab();
    }

    const showNav = isConfigured && state.user;
    const errorBanner = state.dataError
      ? `<div class="container" style="padding-bottom:0"><div class="warn-banner">${escapeHtml(state.dataError)}</div></div>`
      : '';

    if (showNav) {
      app.innerHTML = `
        <div class="app-shell" data-sidebar="${state.sidebarMode}">
          ${renderSidebar()}
          <div class="app-main">
            ${renderTopbar(true)}
            <main class="app-content">${errorBanner}${body}</main>
          </div>
        </div>
        ${renderMobileDrawer()}
        ${renderPolishDetailModal()}
      `;
    } else {
      app.innerHTML = `${renderTopbar(false)}${errorBanner}${body}`;
    }
    bindEvents();
  } catch (err) {
    console.error('Render error:', err);
    app.innerHTML = `
      <div class="container" style="max-width:480px;margin-top:32px">
        <div class="card">
          <h2 style="margin-top:0">Something went wrong</h2>
          <p class="warn-banner">${escapeHtml(err?.message || String(err))}</p>
          <button class="btn btn-primary" type="button" onclick="location.reload()">Reload</button>
        </div>
      </div>
    `;
  }
  document.body.classList.toggle('modal-open', Boolean(state.selectedPolishId));
  const modalEl = document.querySelector('.detail-modal');
  if (modalEl) {
    if (modalWasOpen) modalEl.classList.add('no-anim');
    const b = modalEl.querySelector('.detail-body');
    if (b) b.scrollTop = prevBodyScroll;
  }
  if (prevId && prevId !== 'activeEditInput') {
    const el = document.getElementById(prevId);
    if (el && !document.getElementById('activeEditInput')) {
      el.focus({ preventScroll: true });
      if (prevSel && el.setSelectionRange) {
        try { el.setSelectionRange(prevSel[0], prevSel[1]); } catch (_) { /* non-text input */ }
      }
    }
  }
  const activeInput = document.getElementById('activeEditInput');
  if (activeInput) {
    activeInput.focus();
    if (activeInput.tagName === 'INPUT') {
      const len = activeInput.value.length;
      activeInput.setSelectionRange(len, len);
    }
  }
}

let searchTimer = null;

function bindEvents() {
  if (!window.__escBound) {
    window.__escBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.selectedPolishId && !state.editingField) {
        state.selectedPolishId = null;
        state.detailSaveStatus = '';
        render();
      }
    });
  }
  document.getElementById('themeBtn')?.addEventListener('click', cycleTheme);

  // Auth events
  document.getElementById('toggleAuthMode')?.addEventListener('click', () => {
    state.authMode = state.authMode === 'signin' ? 'signup' : 'signin';
    state.authError = '';
    state.authMessage = '';
    render();
  });

  document.getElementById('authForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim();
    const password = String(data.get('password') || '');
    state.authError = '';
    state.authMessage = '';

    if (!supabase) {
      state.authError = 'Supabase is not configured.';
      render();
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = state.authMode === 'signup' ? 'Creating account...' : 'Signing in...';
    }

    const withTimeout = (promise, ms = 8000) =>
      Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('Sign in timed out. Check your connection and try again.')), ms))
      ]);

    try {
      if (state.authMode === 'signup') {
        const { data: res, error } = await withTimeout(supabase.auth.signUp({ email, password }));
        if (error) {
          state.authError = error.message;
        } else if (!res.session) {
          state.authMessage = 'Account created! Check your email to confirm, then sign in.';
        } else {
          state.user = res.user;
          await loadUserData();
          return;
        }
      } else {
        const { data: res, error } = await withTimeout(supabase.auth.signInWithPassword({ email, password }));
        if (error) {
          state.authError = error.message;
        } else if (res?.user) {
          state.user = res.user;
          await loadUserData();
          return;
        }
      }
    } catch (err) {
      state.authError = err?.message || 'Sign in failed. Please try again.';
    }
    render();
  });

  document.getElementById('signOutBtn')?.addEventListener('click', async () => {
    await supabase.auth.signOut();
  });
  document.getElementById('sidebarSignOutBtn')?.addEventListener('click', async () => {
    await supabase.auth.signOut();
  });
  document.getElementById('drawerSignOutBtn')?.addEventListener('click', async () => {
    state.mobileMenuOpen = false;
    await supabase.auth.signOut();
  });

  // 3-state sidebar active toggle (expanded <-> collapsed; tablet auto-compacts via CSS)
  const toggleSidebar = () => {
    state.sidebarMode = state.sidebarMode === 'collapsed' ? 'expanded' : 'collapsed';
    localStorage.setItem('gp_sidebar', state.sidebarMode);
    const shell = document.querySelector('.app-shell');
    const aside = document.querySelector('.sidebar');
    if (shell) shell.setAttribute('data-sidebar', state.sidebarMode);
    if (aside) aside.setAttribute('aria-hidden', String(state.sidebarMode === 'collapsed'));
  };
  document.getElementById('sidebarToggleBtn')?.addEventListener('click', toggleSidebar);
  document.getElementById('topbarSidebarToggle')?.addEventListener('click', toggleSidebar);

  // Mobile drawer
  document.getElementById('menuBtn')?.addEventListener('click', () => {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    render();
  });
  document.getElementById('closeDrawerBtn')?.addEventListener('click', () => {
    state.mobileMenuOpen = false;
    render();
  });
  document.getElementById('drawerBackdrop')?.addEventListener('click', () => {
    state.mobileMenuOpen = false;
    render();
  });

  // Navigation & Theme
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
      state.mobileMenuOpen = false;
      render();
    });
  });

  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme = btn.dataset.themeSet;
      localStorage.setItem('gp_theme', state.theme);
      applyTheme();
      render();
    });
  });

  document.querySelectorAll('[data-pastel-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme = 'pastel';
      state.pastel = btn.dataset.pastelSet;
      localStorage.setItem('gp_theme', state.theme);
      localStorage.setItem('gp_pastel', state.pastel);
      applyTheme();
      render();
    });
  });

  // Collection filters
  document.getElementById('searchInput')?.addEventListener('input', (e) => {
    state.search = e.target.value;
    state.page = 1;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(render, 180);
  });

  document.getElementById('danChip')?.addEventListener('click', () => {
    state.danOnly = !state.danOnly;
    state.page = 1;
    render();
  });

  document.getElementById('magneticChip')?.addEventListener('click', () => {
    state.magneticOnly = !state.magneticOnly;
    state.page = 1;
    render();
  });

  document.getElementById('unwornChip')?.addEventListener('click', () => {
    state.unwornOnly = !state.unwornOnly;
    state.page = 1;
    render();
  });

  document.getElementById('ratedChip')?.addEventListener('click', () => {
    state.ratedOnly = !state.ratedOnly;
    state.page = 1;
    render();
  });

  document.querySelectorAll('[data-status-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = btn.dataset.statusFilter;
      state.statusFilter = state.statusFilter === st ? '' : st;
      state.page = 1;
      render();
    });
  });

  document.getElementById('toggleWheelBtn')?.addEventListener('click', () => {
    state.showColorWheel = !state.showColorWheel;
    render();
  });

  document.getElementById('toggleFiltersBtn')?.addEventListener('click', () => {
    state.showFilters = !state.showFilters;
    render();
  });

  document.getElementById('sortSelect')?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    state.page = 1;
    render();
  });

  document.getElementById('resetFiltersBtn')?.addEventListener('click', () => {
    state.search = '';
    state.danOnly = false;
    state.magneticOnly = false;
    state.unwornOnly = false;
    state.ratedOnly = false;
    state.statusFilter = '';
    state.seasonFilter = '';
    state.selectedColors = [];
    state.sortBy = 'recent';
    state.page = 1;
    render();
  });

  document.querySelectorAll('[data-wheel-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = btn.dataset.wheelColor;
      if (state.selectedColors.includes(c)) {
        state.selectedColors = state.selectedColors.filter((x) => x !== c);
      } else if (state.selectedColors.length < 3) {
        state.selectedColors = [...state.selectedColors, c];
      }
      state.page = 1;
      render();
    });
  });

  document.getElementById('clearColorsBtn')?.addEventListener('click', () => {
    state.selectedColors = [];
    state.page = 1;
    render();
  });

  document.querySelectorAll('[data-season]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = btn.dataset.season;
      state.seasonFilter = state.seasonFilter === s ? '' : s;
      state.page = 1;
      render();
    });
  });

  document.getElementById('loadMoreBtn')?.addEventListener('click', () => {
    state.page += 1;
    render();
  });

  // Add Polish form
  document.getElementById('fabAdd')?.addEventListener('click', () => {
    state.showAddForm = !state.showAddForm;
    render();
  });

  document.getElementById('cancelAdd')?.addEventListener('click', () => {
    state.showAddForm = false;
    render();
  });

  const checkDups = () => {
    const brand = document.getElementById('addBrand')?.value || '';
    const name = document.getElementById('addName')?.value || '';
    const dupEl = document.getElementById('dupWarning');
    if (!dupEl) return;
    const dups = findDuplicates(brand, name);
    dupEl.innerHTML =
      dups.length > 0
        ? `<div class="warn-banner">Possible duplicate found: ${dups.map((d) => escapeHtml(`${d.brand} ${d.name}`)).join(', ')}</div>`
        : '';
  };

  document.getElementById('addBrand')?.addEventListener('input', checkDups);
  document.getElementById('addName')?.addEventListener('input', checkDups);

  document.getElementById('addPolishForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.savingPolish) return;
    const form = e.target;
    const mode = e.submitter?.dataset?.mode || 'close';
    const data = new FormData(form);
    const brand = String(data.get('brand') || '').trim();
    const name = String(data.get('name') || '').trim();
    if (!name || !supabase || !state.user) return;

    state.savingPolish = true;
    state.lastBrand = brand;
    render();

    try {
      const photoFile = data.get('photo');
      let uploaded = null;
      if (photoFile instanceof File && photoFile.size > 0) {
        uploaded = await uploadTwoSizePhoto(supabase, state.user.id, photoFile, 'polishes');
      }
      const bottleFile = data.get('bottle_photo');
      let uploadedBottle = null;
      if (bottleFile instanceof File && bottleFile.size > 0) {
        uploadedBottle = await uploadTwoSizePhoto(supabase, state.user.id, bottleFile, 'bottles');
      }

      const newPolish = {
        id: crypto.randomUUID(),
        owner_id: state.user.id,
        name,
        brand,
        colors: String(data.get('colors') || '').split(',').map((s) => s.trim()).filter(Boolean),
        types: String(data.get('types') || '').split(',').map((s) => s.trim()).filter(Boolean),
        glitter_size: String(data.get('glitter_size') || 'none'),
        is_dan_color: Boolean(data.get('is_dan_color')),
        status: 'owned',
        seasons: String(data.get('seasons') || '').split(',').map((s) => s.trim()).filter(Boolean),
        holidays: [],
        moods: [],
        cover_thumb_url: uploaded?.thumbUrl || null,
        cover_photo_url: uploaded?.fullUrl || null,
        bottle_thumb_url: uploadedBottle?.thumbUrl || null,
        bottle_photo_url: uploadedBottle?.fullUrl || null,
        last_worn_at: null,
        wear_count: 0
      };

      const { error } = await supabase.from('polishes').insert(newPolish);
      if (error) throw error;

      if (uploaded) {
        await supabase.from('polish_photos').insert({
          owner_id: state.user.id,
          polish_id: newPolish.id,
          thumb_path: uploaded.thumbPath,
          thumb_url: uploaded.thumbUrl,
          full_path: uploaded.fullPath,
          full_url: uploaded.fullUrl,
          is_cover: true
        });
      }

      state.polishes.unshift(newPolish);
      state.showAddForm = mode === 'another';
    } catch (err) {
      alert(`Could not save polish: ${err.message || err}`);
    } finally {
      state.savingPolish = false;
      render();
    }
  });

  // Pick for Me filters
  document.getElementById('recDanChip')?.addEventListener('click', () => {
    state.recDanOnly = !state.recDanOnly;
    render();
  });

  document.getElementById('recMagneticChip')?.addEventListener('click', () => {
    state.recMagneticOnly = !state.recMagneticOnly;
    render();
  });

  document.getElementById('recUnwornChip')?.addEventListener('click', () => {
    state.recUnwornOnly = !state.recUnwornOnly;
    render();
  });

  // Multi-polish Wear Log events
  document.getElementById('toggleWearForm')?.addEventListener('click', () => {
    state.showWearForm = !state.showWearForm;
    state.wearMessage = '';
    render();
  });

  document.getElementById('addWearItemBtn')?.addEventListener('click', () => {
    state.wearItems.push({ polish_id: '', role: 'topper', coats: '1' });
    render();
  });

  document.querySelectorAll('[data-remove-wear]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.removeWear);
      state.wearItems.splice(idx, 1);
      render();
    });
  });

  document.querySelectorAll('[data-wear-field]').forEach((el) => {
    el.addEventListener('change', (e) => {
      const idx = Number(e.target.dataset.wearIdx);
      const field = e.target.dataset.wearField;
      state.wearItems[idx][field] = e.target.value;
    });
  });

  document.getElementById('wearLogForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.savingWear || !supabase || !state.user) return;
    const validItems = state.wearItems.filter((item) => item.polish_id);
    if (validItems.length === 0) {
      state.wearMessage = 'Please choose at least one polish.';
      render();
      return;
    }

    const data = new FormData(e.target);
    const worn_date = String(data.get('worn_date') || new Date().toISOString().slice(0, 10));
    const ratingVal = data.get('rating');
    const rating = ratingVal !== '' && ratingVal !== null ? Number(ratingVal) : null;
    const notes = String(data.get('notes') || '').trim();
    const photoFile = data.get('photo');

    state.savingWear = true;
    state.wearMessage = '';
    render();

    try {
      let uploaded = null;
      if (photoFile instanceof File && photoFile.size > 0) {
        uploaded = await uploadTwoSizePhoto(supabase, state.user.id, photoFile, 'manis');
      }

      const logRow = {
        id: crypto.randomUUID(),
        owner_id: state.user.id,
        worn_date,
        rating,
        notes,
        photo_thumb_url: uploaded?.thumbUrl || null,
        photo_full_url: uploaded?.fullUrl || null
      };

      const { error: logErr } = await supabase.from('wear_logs').insert(logRow);
      if (logErr) throw logErr;

      const joinRows = validItems.map((item) => ({
        owner_id: state.user.id,
        wear_log_id: logRow.id,
        polish_id: item.polish_id,
        role: item.role || 'full_hand',
        coats: item.coats ? Number(item.coats) : null
      }));

      const { error: joinErr } = await supabase.from('wear_log_polishes').insert(joinRows);
      if (joinErr) throw joinErr;

      // Update last_worn_at and wear_count on each polish used
      const uniquePolishIds = [...new Set(validItems.map((i) => i.polish_id))];
      for (const pid of uniquePolishIds) {
        const p = state.polishes.find((x) => x.id === pid);
        if (!p) continue;
        const nextCount = (p.wear_count || 0) + 1;
        const nextDate = !p.last_worn_at || worn_date >= p.last_worn_at ? worn_date : p.last_worn_at;
        await supabase
          .from('polishes')
          .update({ wear_count: nextCount, last_worn_at: nextDate })
          .eq('id', pid);
        p.wear_count = nextCount;
        p.last_worn_at = nextDate;
      }

      state.wearLogs.unshift({ ...logRow, wear_log_polishes: joinRows });
      state.wearItems = [{ polish_id: '', role: 'full_hand', coats: '2' }];
      state.showWearForm = false;
      state.wearMessage = 'Manicure saved!';
    } catch (err) {
      state.wearMessage = `Could not save manicure: ${err.message || err}`;
    } finally {
      state.savingWear = false;
      render();
    }
  });

  // CSV Import
  document.getElementById('csvFileInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || !supabase || !state.user) return;
    state.importingCsv = true;
    state.csvStatus = 'Reading CSV...';
    render();

    try {
      const text = await file.text();
      const rows = parseCSV(text);
      const { toInsert, skippedDuplicates, skippedBlank } = mapCsvRowsToPolishes(
        rows,
        state.polishes,
        state.user.id
      );

      if (toInsert.length === 0) {
        state.csvStatus = `Nothing new to import (${skippedDuplicates} duplicate(s) skipped, ${skippedBlank} blank row(s)).`;
      } else {
        const { data, error } = await supabase.from('polishes').insert(toInsert).select('*');
        if (error) throw error;
        state.polishes = [...(data || []), ...state.polishes];
        state.csvStatus = `Imported ${toInsert.length} polish(es)! Skipped ${skippedDuplicates} duplicate(s) and ${skippedBlank} blank row(s).`;
      }
    } catch (err) {
      state.csvStatus = `Import failed: ${err.message || err}`;
    } finally {
      state.importingCsv = false;
      render();
    }
  });

  // Polish Detail Modal (open, close, toggles, click-to-edit live save, photo replace, delete)
  document.querySelectorAll('[data-open-polish]').forEach((card) => {
    let holdTimer = null;
    let didHold = false;

    const open = () => {
      if (didHold) {
        didHold = false;
        return;
      }
      state.selectedPolishId = card.dataset.openPolish;
      state.editingField = null;
      state.detailSaveStatus = '';
      render();
    };

    card.addEventListener('touchstart', () => {
      didHold = false;
      holdTimer = setTimeout(() => {
        didHold = true;
        card.classList.add('is-holding');
      }, 320);
    }, { passive: true });

    const endHold = () => {
      clearTimeout(holdTimer);
      if (card.classList.contains('is-holding')) {
        setTimeout(() => card.classList.remove('is-holding'), 1200);
      }
    };
    card.addEventListener('touchend', endHold, { passive: true });
    card.addEventListener('touchcancel', endHold, { passive: true });

    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });

  const closeDetail = () => {
    state.selectedPolishId = null;
    state.editingField = null;
    state.detailSaveStatus = '';
    render();
  };
  document.getElementById('closeDetailBtn')?.addEventListener('click', closeDetail);
  document.getElementById('detailBackdrop')?.addEventListener('click', closeDetail);

  document.getElementById('detailToggleDan')?.addEventListener('click', async () => {
    const p = state.polishes.find((x) => x.id === state.selectedPolishId);
    if (!p) return;
    await updatePolishField(p.id, 'is_dan_color', !p.is_dan_color, 'boolean');
    render();
  });

  document.getElementById('detailToggleMagnetic')?.addEventListener('click', async () => {
    const p = state.polishes.find((x) => x.id === state.selectedPolishId);
    if (!p) return;
    await updatePolishField(p.id, 'is_magnetic', !p.is_magnetic, 'boolean');
    render();
  });

  document.querySelectorAll('[data-start-edit]').forEach((row) => {
    row.addEventListener('click', () => {
      const key = row.dataset.startEdit;
      if (state.editingField === key) return;
      state.editingField = key;
      render();
    });
  });

  const activeEdit = document.getElementById('activeEditInput');
  if (activeEdit) {
    activeEdit.addEventListener('click', (e) => e.stopPropagation());
    const key = activeEdit.dataset.editKey;
    const type = activeEdit.dataset.editType;
    const pid = state.selectedPolishId;

    const commit = async () => {
      await updatePolishField(pid, key, activeEdit.value, type);
      if (state.editingField === key) {
        state.editingField = null;
        render();
      }
    };

    if (activeEdit.type === 'range') {
      const valEl = document.getElementById('detailRatingVal');
      activeEdit.addEventListener('input', () => {
        if (valEl) valEl.textContent = `★ ${activeEdit.value} / 10`;
      });
      activeEdit.addEventListener('change', commit);
      document.getElementById('clearDetailRatingBtn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        await updatePolishField(pid, key, '', 'rating');
        state.editingField = null;
        render();
      });
    } else if (activeEdit.tagName === 'SELECT') {
      activeEdit.addEventListener('change', commit);
      activeEdit.addEventListener('blur', () => {
        if (state.editingField === key) {
          state.editingField = null;
          render();
        }
      });
    } else {
      activeEdit.addEventListener('blur', commit);
      activeEdit.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          state.editingField = null;
          render();
        } else if (e.key === 'Enter' && activeEdit.tagName === 'INPUT') {
          e.preventDefault();
          activeEdit.blur();
        }
      });
    }
  }

  // Photo add/edit buttons (cards + detail modal). Buttons must not open the detail modal.
  document.querySelectorAll('[data-stop]').forEach((el) => {
    el.addEventListener('click', (e) => e.stopPropagation());
    el.addEventListener('keydown', (e) => e.stopPropagation());
  });
  document.querySelectorAll('[data-photo-input]').forEach((input) => {
    input.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const kind = input.dataset.photoInput;
      const p = state.polishes.find((x) => x.id === input.dataset.polishId);
      if (!file || !p || !supabase || !state.user) return;
      state.detailSaveStatus = 'Uploading photo...';
      const statusEl = document.getElementById('detailSaveStatus');
      if (statusEl) statusEl.textContent = state.detailSaveStatus;
      const label = input.closest('.photo-btn');
      if (label) label.classList.add('is-busy');
      try {
        const uploaded = await uploadTwoSizePhoto(supabase, state.user.id, file, kind === 'bottle' ? 'bottles' : 'polishes');
        const patch =
          kind === 'bottle'
            ? { bottle_thumb_url: uploaded.thumbUrl, bottle_photo_url: uploaded.fullUrl }
            : { cover_thumb_url: uploaded.thumbUrl, cover_photo_url: uploaded.fullUrl };
        const { error } = await supabase.from('polishes').update(patch).eq('id', p.id);
        if (error) throw error;
        if (kind !== 'bottle') {
          await supabase.from('polish_photos').insert({
            owner_id: state.user.id,
            polish_id: p.id,
            thumb_path: uploaded.thumbPath,
            thumb_url: uploaded.thumbUrl,
            full_path: uploaded.fullPath,
            full_url: uploaded.fullUrl,
            is_cover: true
          });
        }
        Object.assign(p, patch);
        state.detailSaveStatus = 'Photo saved';
      } catch (err) {
        state.detailSaveStatus = `Photo failed: ${err.message || err}`;
        alert(state.detailSaveStatus);
      }
      render();
    });
  });

  document.getElementById('deletePolishBtn')?.addEventListener('click', async () => {
    const p = state.polishes.find((x) => x.id === state.selectedPolishId);
    if (!p || !supabase || !state.user) return;
    if (!confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    await supabase.from('polishes').delete().eq('id', p.id);
    state.polishes = state.polishes.filter((x) => x.id !== p.id);
    closeDetail();
  });
}

// Initialize app + Supabase auth listener
function boot() {
  applyTheme();
  render();
}

window.addEventListener('error', (e) => {
  const app = document.getElementById('app');
  if (app && !app.innerHTML.trim()) {
    app.innerHTML = `<div class="container" style="max-width:480px;margin-top:32px"><div class="card"><h2 style="margin-top:0">Load error</h2><p class="warn-banner">${escapeHtml(e.message || 'Unknown error')}</p><button class="btn btn-primary" type="button" onclick="location.reload()">Reload</button></div></div>`;
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

if (isConfigured && supabase) {
  const finishAuthCheck = (session) => {
    if (!state.authLoading) return;
    state.user = session?.user ?? null;
    state.authLoading = false;
    if (state.user) {
      loadUserData();
    } else {
      render();
    }
  };

  const sessionTimeout = setTimeout(() => {
    finishAuthCheck(null);
  }, 3500);

  supabase.auth
    .getSession()
    .then(({ data, error }) => {
      clearTimeout(sessionTimeout);
      if (error) {
        state.authError = error.message;
        finishAuthCheck(null);
        return;
      }
      finishAuthCheck(data?.session ?? null);
    })
    .catch((err) => {
      clearTimeout(sessionTimeout);
      state.authError = err?.message || 'Could not verify session. Please sign in.';
      finishAuthCheck(null);
    });

  supabase.auth.onAuthStateChange((_event, session) => {
    clearTimeout(sessionTimeout);
    const prevId = state.user?.id;
    state.user = session?.user ?? null;
    state.authLoading = false;
    if (state.user && state.user.id !== prevId) {
      loadUserData();
    } else if (!state.user) {
      state.polishes = [];
      state.wearLogs = [];
      state.customTags = [];
      render();
    }
  });
}
