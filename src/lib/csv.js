/**
 * Lightweight RFC-4180 style CSV parser with zero dependencies.
 * Handles quoted values containing commas and escaped quotes ("").
 */
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

function splitList(val) {
  if (!val) return [];
  return String(val)
    .split(/[;|,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseBool(val) {
  const v = String(val || '').trim().toLowerCase();
  return v === 'true' || v === 'yes' || v === '1' || v === 'y';
}

const VALID_STATUSES = ['owned', 'wishlist', 'low', 'destashed'];

/**
 * Convert parsed CSV rows into polish insert objects ready for Supabase.
 * Skips rows missing a name or already present in `existingPolishes` (brand+name).
 */
export function mapCsvRowsToPolishes(csvRows, existingPolishes, ownerId) {
  const existingKeys = new Set(
    existingPolishes.map((p) => `${(p.brand || '').trim().toLowerCase()}||${(p.name || '').trim().toLowerCase()}`)
  );

  const toInsert = [];
  let skippedDuplicates = 0;
  let skippedBlank = 0;

  for (const r of csvRows) {
    const name = (r.name || r.polish_name || r.polish || '').trim();
    if (!name) {
      skippedBlank++;
      continue;
    }
    const brand = (r.brand || r.maker || '').trim();
    const key = `${brand.toLowerCase()}||${name.toLowerCase()}`;
    if (existingKeys.has(key)) {
      skippedDuplicates++;
      continue;
    }
    existingKeys.add(key);

    const rawStatus = (r.status || 'owned').trim().toLowerCase();
    const status = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'owned';

    toInsert.push({
      owner_id: ownerId,
      name,
      brand,
      colors: splitList(r.colors || r.color),
      types: splitList(r.types || r.type || r.finish_type || r.effects),
      glitter_size: (r.glitter_size || r.glitter || 'none').trim().toLowerCase() || 'none',
      is_dan_color: parseBool(r.is_dan_color || r.dan_color || r.dan),
      is_magnetic: parseBool(r.is_magnetic || r.magnetic),
      finish: (r.finish || 'glossy').trim().toLowerCase(),
      opacity: (r.opacity || r.coats || '2 coats').trim(),
      seasons: splitList(r.seasons || r.season),
      holidays: splitList(r.holidays || r.holiday || r.occasions),
      moods: splitList(r.moods || r.mood),
      status,
      notes: (r.notes || r.note || '').trim()
    });
  }

  return { toInsert, skippedDuplicates, skippedBlank };
}
