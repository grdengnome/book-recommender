// Who qualifies for the real-reader check (D3b plan, docs/quality/d3b-real-reader-plan.md;
// decision 3.19). Pure functions: no files, no model calls. The data never feeds the app.
//
// A reader's rated books are sorted by date (read date, else the date added). The split between
// the profile ("earlier") and the hidden books ("afterwards") is the latest point that still
// leaves enough loved and disliked books after it, so the hidden books are the most recent ones.
// Books with the same date never straddle the split: the profile can't peek at a hidden book's day.

export interface Rating {
  bookId: string;
  stars: number; // 1–5 (0 = shelved without a rating; those are dropped before this point)
  time: number; // ms since 1970
}

export interface Rules {
  minProfile: number; // earlier ratings needed
  minLoved: number; // 5★ afterwards
  minDisliked: number; // "disliked" afterwards
  dislikedMax: number; // the highest star rating that counts as disliked (2, or 3 in fallback step 2)
}

// The plan's main rules, then its fallback order (step 3, a second genre, is a data change).
export const RULES: Record<string, Rules> = {
  main: { minProfile: 10, minLoved: 3, minDisliked: 3, dislikedMax: 2 },
  fallback1: { minProfile: 10, minLoved: 2, minDisliked: 2, dislikedMax: 2 },
  fallback2: { minProfile: 10, minLoved: 2, minDisliked: 2, dislikedMax: 3 },
};

export interface Split {
  profile: Rating[];
  hidden: Rating[];
}

// null when the reader doesn't qualify under these rules.
export function splitReader(ratings: Rating[], r: Rules): Split | null {
  const rated = ratings.filter((x) => x.stars >= 1 && x.stars <= 5 && Number.isFinite(x.time));
  const sorted = [...rated].sort((a, b) => a.time - b.time || a.bookId.localeCompare(b.bookId));
  let loved = 0, disliked = 0;
  // Walk back from the most recent until the hidden books are enough, then back off to a date boundary.
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].stars === 5) loved++;
    else if (sorted[i].stars <= r.dislikedMax) disliked++;
    if (loved >= r.minLoved && disliked >= r.minDisliked) {
      let cut = i;
      while (cut > 0 && sorted[cut - 1].time === sorted[cut].time) cut--;
      const profile = sorted.slice(0, cut);
      if (profile.length < r.minProfile) return null;
      return { profile, hidden: sorted.slice(cut) };
    }
  }
  return null;
}

// Goodreads dates look like "Sat Oct 07 00:00:00 -0700 2017"; empty when unknown.
export function parseGoodreadsDate(s: unknown): number {
  if (typeof s !== "string" || !s.trim()) return NaN;
  const m = s.match(/^\w{3} (\w{3}) (\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{4}) (\d{4})$/);
  if (!m) return NaN;
  const [, mon, day, time, tz, year] = m;
  return Date.parse(`${day} ${mon} ${year} ${time} ${tz.slice(0, 3)}:${tz.slice(3)}`);
}

// One interaction line from the data, reduced to a Rating (or null if it isn't a usable rating).
export function toRating(rec: { book_id?: unknown; rating?: unknown; read_at?: unknown; date_added?: unknown }): Rating | null {
  const stars = Number(rec.rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return null;
  const read = parseGoodreadsDate(rec.read_at);
  const time = Number.isFinite(read) ? read : parseGoodreadsDate(rec.date_added);
  if (!Number.isFinite(time) || typeof rec.book_id !== "string") return null;
  return { bookId: rec.book_id, stars, time };
}
