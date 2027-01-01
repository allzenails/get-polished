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

const THEME_MODES = ['system', 'light', 'dark', 'pastel'];
const PASTEL_SUBS = ['soft', 'complementary', 'contrasting'];

const state = {
  tab: 'collection',
  theme: localStorage.getItem('gp_theme') || 'system',
  pastel: localStorage.getItem('gp_pastel') || 'soft',
  user: null,
  polishes: [],
  customTags: [],
  search: '',
  danOnly: false,
  seasonFilter: '',
  pageSize: 48,
  page: 1,
  recDanOnly: false,
  recUnwornOnly: false,
  showAddForm: false,
  lastBrand: ''
};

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

function renderTopbar() {
  const label = state.theme === 'pastel' ? `Pastel (${state.pastel})` : state.theme;
  return `
    <header class="topbar">
      <h1>Get Polished</h1>
      <button class="theme-btn" id="themeBtn" type="button">Theme: ${label}</button>
    </header>
  `;
}

function renderBottomNav() {
  const tabs = [
    { id: 'collection', icon: '💅', label: 'Collection' },
    { id: 'pick', icon: '✨', label: 'Pick for Me' },
    { id: 'history', icon: '📅', label: 'History' },
    { id: 'settings', icon: '⚙️', label: 'Settings' }
  ];
  return `
    <nav class="bottom-nav">
      ${tabs
        .map(
          (t) => `
        <button class="nav-item ${state.tab === t.id ? 'active' : ''}" data-tab="${t.id}" type="button">
          <span>${t.icon}</span>
          <span>${t.label}</span>
        </button>`
        )
        .join('')}
    </nav>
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
          then copy <code>.env.example</code> to <code>.env</code> with your public URL and anon key.
        </p>
        <p class="muted">
          Once configured, reload the page to sign in and start organizing your 500+ polishes.
        </p>
      </div>
    </div>
  `;
}

function renderCollectionTab() {
  const filtered = state.polishes.filter((p) => {
    if (state.danOnly && !p.is_dan_color) return false;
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
      <input id="searchInput" class="search-input" type="search" placeholder="Search name, brand, notes..." value="${state.search}" />
      <div class="chips">
        <button class="chip ${state.danOnly ? 'active' : ''}" id="danChip" type="button">Dan Color</button>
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
            <label>Brand</label>
            <input name="brand" id="addBrand" value="${state.lastBrand}" placeholder="e.g., ILNP, Mooncat" />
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
            <label><input type="checkbox" name="is_dan_color" style="width:auto" /> Dan Color</label>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" type="submit" data-mode="close">Save</button>
            <button class="btn" type="submit" data-mode="another">Save & Add Another</button>
            <button class="btn" type="button" id="cancelAdd">Cancel</button>
          </div>
        </form>
      `
          : ''
      }

      <p class="muted">${filtered.length} polish(es) shown</p>
      <div class="grid">
        ${shown
          .map(
            (p) => `
          <div class="tile">
            ${
              p.cover_thumb_url
                ? `<img class="tile-img" src="${p.cover_thumb_url}" alt="${p.name}" loading="lazy" />`
                : `<div class="tile-img">No photo</div>`
            }
            <div class="tile-meta">
              <div class="tile-name">${p.name}</div>
              <div class="tile-brand">${p.brand || '—'}</div>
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
    { danOnly: state.recDanOnly, unwornOnly: state.recUnwornOnly },
    state.customTags
  ).slice(0, 5);

  return `
    <div class="container">
      <div class="card">
        <h2 style="margin-top:0">Pick for Me</h2>
        <p class="muted">Season right now: <strong>${season}</strong>. Rule-based picks with zero AI cost.</p>
        <div class="chips">
          <button class="chip ${state.recDanOnly ? 'active' : ''}" id="recDanChip" type="button">Dan Color only</button>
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
              <strong>${polish.name}</strong>
              <span class="muted">Score: ${score}</span>
            </div>
            <div class="muted">${polish.brand || 'Unknown brand'}</div>
            <div style="margin-top:6px;font-size:0.86rem">${reasons.join(' • ')}</div>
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

  return `
    <div class="container">
      <div class="stats-grid">
        <div class="stat"><div class="stat-value">${totalOwned}</div><div class="stat-label">Owned polishes</div></div>
        <div class="stat"><div class="stat-value">${unworn}</div><div class="stat-label">Unworn gems</div></div>
        <div class="stat"><div class="stat-value">${danCount}</div><div class="stat-label">Dan colors</div></div>
        <div class="stat"><div class="stat-value">0</div><div class="stat-label">Manis logged</div></div>
      </div>
      <div class="card muted">
        Multi-polish manicure logging (base, accent, topper, top coat) will appear here once connected to Supabase.
      </div>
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
        ${
          state.theme === 'pastel'
            ? `
          <div class="muted" style="margin-bottom:6px">Pastel sub-palette:</div>
          <div class="btn-row">
            ${PASTEL_SUBS.map(
              (sub) =>
                `<button class="chip ${state.pastel === sub ? 'active' : ''}" data-pastel-set="${sub}" type="button">${sub}</button>`
            ).join('')}
          </div>
        `
            : ''
        }
      </div>

      <div class="card">
        <h3 style="margin-top:0">Custom Tags & Holidays</h3>
        <p class="muted">Default moods available: ${DEFAULT_MOODS.join(', ')}.</p>
        <p class="muted">Custom tag management & CSV import connect to your Supabase <code>custom_tags</code> table.</p>
      </div>
    </div>
  `;
}

function render() {
  const app = document.getElementById('app');
  let body = '';

  if (!isConfigured) {
    body = renderSetupCard();
  } else if (state.tab === 'collection') {
    body = renderCollectionTab();
  } else if (state.tab === 'pick') {
    body = renderPickTab();
  } else if (state.tab === 'history') {
    body = renderHistoryTab();
  } else {
    body = renderSettingsTab();
  }

  app.innerHTML = `${renderTopbar()}${body}${renderBottomNav()}`;
  bindEvents();
}

function bindEvents() {
  document.getElementById('themeBtn')?.addEventListener('click', cycleTheme);

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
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
      state.pastel = btn.dataset.pastelSet;
      localStorage.setItem('gp_pastel', state.pastel);
      applyTheme();
      render();
    });
  });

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
        ? `<div class="warn-banner">Possible duplicate found: ${dups.map((d) => `${d.brand} ${d.name}`).join(', ')}</div>`
        : '';
  };

  document.getElementById('addBrand')?.addEventListener('input', checkDups);
  document.getElementById('addName')?.addEventListener('input', checkDups);

  document.getElementById('addPolishForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const mode = e.submitter?.dataset?.mode || 'close';
    const data = new FormData(form);
    const brand = String(data.get('brand') || '').trim();
    const name = String(data.get('name') || '').trim();
    if (!name) return;

    state.lastBrand = brand;
    const newPolish = {
      id: crypto.randomUUID(),
      name,
      brand,
      colors: String(data.get('colors') || '').split(',').map((s) => s.trim()).filter(Boolean),
      types: String(data.get('types') || '').split(',').map((s) => s.trim()).filter(Boolean),
      glitter_size: String(data.get('glitter_size') || 'none'),
      is_dan_color: Boolean(data.get('is_dan_color')),
      status: 'owned',
      seasons: [],
      holidays: [],
      moods: [],
      last_worn_at: null
    };

    if (supabase && state.user) {
      await supabase.from('polishes').insert({ ...newPolish, owner_id: state.user.id });
    }
    state.polishes.unshift(newPolish);
    state.showAddForm = mode === 'another';
    render();
  });

  document.getElementById('recDanChip')?.addEventListener('click', () => {
    state.recDanOnly = !state.recDanOnly;
    render();
  });

  document.getElementById('recUnwornChip')?.addEventListener('click', () => {
    state.recUnwornOnly = !state.recUnwornOnly;
    render();
  });
}

applyTheme();
render();
