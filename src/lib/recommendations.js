import { DEFAULT_HOLIDAYS } from './constants.js';

export function getCurrentSeason(date = new Date()) {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return 'Spring';
  if (m >= 6 && m <= 8) return 'Summer';
  if (m >= 9 && m <= 11) return 'Fall';
  return 'Winter';
}

export function getUpcomingHolidays(customTags = [], date = new Date(), windowDays = 21) {
  const customHolidays = customTags
    .filter((t) => (t.category === 'holiday' || t.category === 'occasion') && t.month_day)
    .map((t) => ({ label: t.label, month_day: t.month_day }));

  const all = [...DEFAULT_HOLIDAYS, ...customHolidays];
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  return all.filter((h) => {
    const [mm, dd] = h.month_day.split('-').map(Number);
    if (!mm || !dd) return false;
    let target = new Date(today.getFullYear(), mm - 1, dd);
    if (target < today) {
      target = new Date(today.getFullYear() + 1, mm - 1, dd);
    }
    const diffDays = (target - today) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= windowDays;
  });
}

function daysSince(dateStr, now = new Date()) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  return Math.floor((now - d) / (1000 * 60 * 60 * 24));
}

export function scorePolishes(polishes, filters = {}, customTags = [], now = new Date()) {
  const currentSeason = getCurrentSeason(now);
  const upcoming = getUpcomingHolidays(customTags, now, 21);
  const upcomingLabels = new Set(upcoming.map((h) => h.label.toLowerCase()));

  const candidates = polishes.filter((p) => {
    if (p.status !== 'owned') return false;
    if (filters.danOnly && !p.is_dan_color) return false;
    if (filters.magneticOnly && !p.is_magnetic) return false;
    if (filters.unwornOnly && p.last_worn_at) return false;
    if (filters.type && !(p.types || []).includes(filters.type)) return false;
    if (filters.mood && !(p.moods || []).includes(filters.mood)) return false;
    return true;
  });

  const scored = candidates.map((p) => {
    let score = 0;
    const reasons = [];

    const holidays = p.holidays || [];
    const matchedHoliday = holidays.find((h) => upcomingLabels.has(h.toLowerCase()));
    if (matchedHoliday && filters.useHolidays !== false) {
      score += 30;
      reasons.push(`Great for ${matchedHoliday}`);
    }

    const seasons = p.seasons || [];
    if (filters.useSeason !== false) {
      if (seasons.includes(currentSeason)) {
        score += 20;
        reasons.push(`Matches ${currentSeason}`);
      } else if (seasons.includes('All-Season')) {
        score += 5;
        reasons.push('All-season favorite');
      }
    }

    const age = daysSince(p.last_worn_at, now);
    if (age === null) {
      score += 25;
      reasons.push('Never worn yet!');
    } else if (age >= 180) {
      score += 20;
      reasons.push('Unworn in 6+ months');
    } else if (age >= 90) {
      score += 12;
      reasons.push("Haven't worn in a while");
    } else if (age >= 30) {
      score += 5;
      reasons.push('Ready for a rotation');
    } else {
      score -= 25;
      reasons.push('Recently worn');
    }

    if (filters.danOnly && p.is_dan_color) score += 10;
    if (filters.mood && (p.moods || []).includes(filters.mood)) score += 10;
    if (filters.type && (p.types || []).includes(filters.type)) score += 10;

    return { polish: p, score, reasons };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aDate = a.polish.last_worn_at || '0000-01-01';
    const bDate = b.polish.last_worn_at || '0000-01-01';
    if (aDate !== bDate) return aDate.localeCompare(bDate);
    return a.polish.name.localeCompare(b.polish.name);
  });

  return scored;
}
