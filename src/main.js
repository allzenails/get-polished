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
  polishes: [],
  wearLogs: [],
  customTags: [],
  search: '',
  danOnly: false,
  magneticOnly: false,
  seasonFilter: '',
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
  mobileMenuOpen: false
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

    if (!polishesRes.error && polishesRes.data) state.polishes = polishesRes.data;
    if (!logsRes.error && logsRes.data) state.wearLogs = logsRes.data;
    if (!tagsRes.error && tagsRes.data) state.customTags = tagsRes.data;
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
  return `<span class="brand-mark" aria-hidden="true">💅</span>`;
}

function renderBrandTitle() {
  return `<span class="brand-title"><span class="brand-get">Get</span> <em class="brand-polished">Polished</em><span class="brand-bang">!</span></span>`;
}

function renderTopbar(showNav = false) {
  const label = state.theme === 'pastel' ? `Pastel (${state.pastel})` : state.theme;
  const icon = THEME_ICONS[state.theme] || '◐';
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-left">
          ${
            showNav
              ? `<button class="icon-btn menu-btn" id="menuBtn" type="button" aria-label="Open menu" aria-expanded="${state.mobileMenuOpen}">☰</button>`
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
  return `
    <aside class="sidebar" aria-label="Main navigation">
      <div class="sidebar-brand">
        ${renderBrandMark()}
        <span class="sidebar-title">${renderBrandTitle()}</span>
      </div>
      <nav class="sidebar-nav">
        ${NAV_TABS.map(
          (t) => `
          <button class="sidebar-item ${state.tab === t.id ? 'active' : ''}" data-tab="${t.id}" type="button">
            <span class="sidebar-icon">${t.icon}</span>
            <span>${t.label}</span>
          </button>`
        ).join('')}
      </nav>
      <div class="sidebar-footer">
        <div class="sidebar-user">${escapeHtml(state.user?.email || '')}</div>
        <button class="sidebar-signout" id="sidebarSignOutBtn" type="button">Sign out</button>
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
            <span class="sidebar-icon">${t.icon}</span>
            <span>${t.label}</span>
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

function renderCollectionTab() {
  const filtered = state.polishes.filter((p) => {
    if (state.danOnly && !p.is_dan_color) return false;
    if (state.magneticOnly && !p.is_magnetic) return false;
    if (state.seasonFilter && !(p.seasons || []).includes(state.seasonFilter)) return false;
    if (state.search) {
      const q = state.search.toLowerCase();
      const hay = `${p.name} ${p.brand} ${p.notes || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const shown = filtered.slice(0, state.page * state.pageSize);

  return `
    <div class="container">
      <input id="searchInput" class="search-input" type="search" placeholder="Search name, brand, notes..." value="${escapeHtml(state.search)}" />
      <div class="chips">
        <button class="chip ${state.danOnly ? 'active' : ''}" id="danChip" type="button">Dan Color</button>
        <button class="chip ${state.magneticOnly ? 'active' : ''}" id="magneticChip" type="button">Magnetic</button>
        ${SEASONS.map(
          (s) =>
            `<button class="chip ${state.seasonFilter === s ? 'active' : ''}" data-season="${s}" type="button">${s}</button>`
        ).join('')}
      </div>

      ${
        state.showAddForm
          ? `
        <form class="card" id="addPolishForm">
          <h3 style="margin-top:0">Add Polish</h3>
          <div id="dupWarning"></div>
          <div class="field">
            <label>Photo (auto-compressed to 2 WebP sizes)</label>
            <input type="file" name="photo" id="addPhoto" accept="image/*" />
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
          <div class="field" style="display:flex;gap:16px;flex-wrap:wrap">
            <label><input type="checkbox" name="is_dan_color" style="width:auto" /> Dan Color</label>
            <label><input type="checkbox" name="is_magnetic" style="width:auto" /> Magnetic</label>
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

      <p class="muted">${state.loadingData ? 'Loading collection...' : `${filtered.length} polish(es) shown`}</p>
      <div class="grid">
        ${shown
          .map(
            (p) => `
          <div class="tile">
            ${
              p.cover_thumb_url
                ? `<img class="tile-img" src="${escapeHtml(p.cover_thumb_url)}" alt="${escapeHtml(p.name)}" loading="lazy" />`
                : `<div class="tile-img">No photo</div>`
            }
            <div class="tile-meta">
              <div class="tile-name">${escapeHtml(p.name)}</div>
              <div class="tile-brand">${escapeHtml(p.brand || '—')}</div>
            </div>
          </div>`
          )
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
          <button class="chip ${state.recDanOnly ? 'active' : ''}" id="recDanChip" type="button">Dan Color only</button>
          <button class="chip ${state.recMagneticOnly ? 'active' : ''}" id="recMagneticChip" type="button">Magnetic only</button>
          <button class="chip ${state.recUnwornOnly ? 'active' : ''}" id="recUnwornChip" type="button">Unworn only</button>
        </div>
      </div>

      ${
        picks.length === 0
          ? `<div class="card muted">No matching owned polishes yet. Add some polishes in Collection!</div>`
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
              <div style="display:grid;grid-template-columns:1.5fr 1fr 0.6fr auto;gap:6px;margin-bottom:6px">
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
          ? `<div class="card muted">No manicures logged yet. Tap <strong>+ Log Manicure</strong> above to record your first combo!</div>`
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
                      ${log.rating ? `<span class="muted">${'★'.repeat(log.rating)}</span>` : ''}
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

function render() {
  const app = document.getElementById('app');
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
  if (showNav) {
    app.innerHTML = `
      <div class="app-shell">
        ${renderSidebar()}
        <div class="app-main">
          ${renderTopbar(true)}
          <main class="app-content">${body}</main>
        </div>
      </div>
      ${renderMobileDrawer()}
    `;
  } else {
    app.innerHTML = `${renderTopbar(false)}${body}`;
  }
  bindEvents();
}

function bindEvents() {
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
    const data = new FormData(e.target);
    const email = String(data.get('email') || '').trim();
    const password = String(data.get('password') || '');
    state.authError = '';
    state.authMessage = '';

    if (state.authMode === 'signup') {
      const { data: res, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        state.authError = error.message;
      } else if (!res.session) {
        state.authMessage = 'Account created! Check your email to confirm, then sign in.';
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) state.authError = error.message;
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
    render();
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
    const rating = ratingVal ? Number(ratingVal) : null;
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
}

// Initialize app + Supabase auth listener
applyTheme();
render();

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
