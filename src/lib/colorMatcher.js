/**
 * Approximate RGB color matching for nail polish color tags.
 * Supports modifiers like "light", "dark", "deep", "bright", "dusty", "very dark", etc.
 */

const BASE_COLOR_MAP = {
  // Reds & berries
  red: [220, 38, 38],
  crimson: [190, 18, 60],
  ruby: [180, 20, 50],
  cherry: [210, 25, 45],
  scarlet: [235, 45, 35],
  burgundy: [120, 20, 45],
  maroon: [110, 20, 30],
  wine: [115, 22, 50],
  cranberry: [165, 30, 60],
  berry: [155, 35, 95],

  // Oranges, corals, yellows
  coral: [255, 110, 95],
  salmon: [250, 128, 114],
  peach: [255, 185, 150],
  orange: [245, 120, 20],
  amber: [235, 145, 25],
  rust: [175, 65, 30],
  copper: [185, 105, 55],
  yellow: [250, 220, 30],
  lemon: [255, 240, 75],
  gold: [212, 175, 55],
  bronze: [170, 120, 55],
  champagne: [230, 205, 170],

  // Greens & teals
  green: [40, 175, 70],
  lime: [130, 220, 40],
  kelly: [25, 165, 70],
  emerald: [15, 155, 95],
  forest: [25, 95, 45],
  olive: [115, 125, 45],
  sage: [145, 175, 140],
  mint: [150, 230, 195],
  teal: [15, 150, 150],
  aqua: [55, 215, 220],
  turquoise: [35, 205, 205],
  cyan: [0, 200, 235],
  seafoam: [130, 215, 195],

  // Blues
  blue: [35, 115, 225],
  navy: [20, 40, 110],
  cobalt: [20, 75, 200],
  royal: [45, 85, 210],
  sky: [115, 195, 250],
  periwinkle: [140, 155, 240],
  indigo: [65, 45, 155],

  // Purples & pinks
  purple: [135, 60, 210],
  purply: [145, 80, 205],
  violet: [150, 55, 225],
  lavender: [185, 155, 235],
  lilac: [200, 165, 230],
  plum: [130, 50, 115],
  mauve: [175, 115, 145],
  magenta: [225, 25, 185],
  fuchsia: [230, 35, 170],
  pink: [240, 105, 165],
  pinky: [240, 130, 180],
  flamingo: [252, 125, 165],
  blush: [245, 185, 190],
  rose: [225, 110, 135],
  'rose gold': [215, 155, 145],
  'hot pink': [250, 50, 145],

  // Browns, neutrals, grays, black/white
  brown: [130, 75, 40],
  chocolate: [95, 50, 25],
  tan: [195, 160, 120],
  sand: [215, 190, 150],
  sandy: [215, 190, 150],
  nude: [218, 182, 155],
  beige: [222, 205, 175],
  taupe: [155, 135, 125],
  white: [250, 250, 252],
  ivory: [248, 244, 230],
  cream: [248, 240, 215],
  silver: [195, 202, 212],
  silvery: [198, 205, 215],
  silvered: [185, 192, 205],
  gray: [130, 135, 145],
  grey: [130, 135, 145],
  charcoal: [65, 68, 76],
  slate: [95, 108, 125],
  black: [24, 24, 30]
};

export function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length !== 6) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function clamp(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function mixRgb(rgb, target, amount) {
  return [
    clamp(rgb[0] + (target[0] - rgb[0]) * amount),
    clamp(rgb[1] + (target[1] - rgb[1]) * amount),
    clamp(rgb[2] + (target[2] - rgb[2]) * amount)
  ];
}

/**
 * Convert a free-text polish color tag (e.g., "Dark berry", "Super light teal", "Dusty pink")
 * into an approximate [r, g, b] tuple.
 */
export function colorTagToRgb(tag) {
  const lower = String(tag || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!lower) return null;

  let base = BASE_COLOR_MAP[lower] || null;
  if (!base) {
    // Check multi-word keys first, then single words
    const keys = Object.keys(BASE_COLOR_MAP).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      if (lower.includes(k)) {
        base = BASE_COLOR_MAP[k];
        break;
      }
    }
  }
  if (!base) return null;

  let rgb = [...base];
  if (lower.includes('super light') || lower.includes('very light')) {
    rgb = mixRgb(rgb, [255, 255, 255], 0.62);
  } else if (lower.includes('light') || lower.includes('pale') || lower.includes('soft') || lower.includes('pastel')) {
    rgb = mixRgb(rgb, [255, 255, 255], 0.42);
  }

  if (lower.includes('very dark')) {
    rgb = mixRgb(rgb, [0, 0, 0], 0.58);
  } else if (lower.includes('darker') || lower.includes('deep')) {
    rgb = mixRgb(rgb, [0, 0, 0], 0.4);
  } else if (lower.includes('dark') || lower.includes('darkish')) {
    rgb = mixRgb(rgb, [0, 0, 0], 0.32);
  }

  if (lower.includes('dusty') || lower.includes('muted')) {
    const avg = (rgb[0] + rgb[1] + rgb[2]) / 3;
    rgb = mixRgb(rgb, [avg, avg, avg], 0.35);
  }

  return rgb;
}

/**
 * Perceptual weighted Euclidean distance between two RGB colors (0 to ~765).
 */
export function colorDistance(a, b) {
  const rMean = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db
  );
}

/**
 * Returns the average best perceptual color distance across all picked hex colors.
 * Returns Infinity if any picked color has no mappable polish color tag.
 */
export function minPolishColorDistance(polish, pickedHexes) {
  const targets = pickedHexes.map(hexToRgb).filter(Boolean);
  if (!targets.length) return 0;

  const tagRgbs = (polish.colors || []).map(colorTagToRgb).filter(Boolean);
  if (!tagRgbs.length) return Infinity;

  let total = 0;
  for (const t of targets) {
    let bestForTarget = Infinity;
    for (const rgb of tagRgbs) {
      const d = colorDistance(rgb, t);
      if (d < bestForTarget) bestForTarget = d;
    }
    total += bestForTarget;
  }
  return total / targets.length;
}

/**
 * Returns true if the polish matches ALL picked hex colors (AND logic):
 * every selected color must have at least one color tag within `threshold`.
 */
export function polishMatchesHexColors(polish, pickedHexes, threshold = 195) {
  if (!pickedHexes || pickedHexes.length === 0) return true;
  const targets = pickedHexes.map(hexToRgb).filter(Boolean);
  if (!targets.length) return true;

  const tagRgbs = (polish.colors || []).map(colorTagToRgb).filter(Boolean);
  if (!tagRgbs.length) return false;

  return targets.every((t) => tagRgbs.some((rgb) => colorDistance(rgb, t) <= threshold));
}

/**
 * Return the closest friendly color name for a picked hex (for UI labels).
 */
export function closestColorName(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  let bestName = hex;
  let bestDist = Infinity;
  for (const [name, cRgb] of Object.entries(BASE_COLOR_MAP)) {
    const d = colorDistance(rgb, cRgb);
    if (d < bestDist) {
      bestDist = d;
      bestName = name;
    }
  }
  return bestName;
}
