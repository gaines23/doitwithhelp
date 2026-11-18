const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// "today", "yesterday", "3 days ago", "last week", "2 weeks ago", "last month", "5 months ago", "last year"
// Wording follows the browser's language. `now` is a parameter so tests can pin it.
export function timeAgo(iso, now = new Date()) {
    // Calendar days, not 24-hour blocks, so something from 11pm still reads "yesterday" at 1am.
    // Math.round absorbs the 23- or 25-hour days around daylight saving.
    const days = Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / DAY_MS);  // negative = past

    if (days > -7) return rtf.format(days, "day");
    if (days > -30) return rtf.format(Math.round(days / 7), "week");
    if (days > -365) return rtf.format(Math.round(days / 30), "month");
    return rtf.format(Math.round(days / 365), "year");
}
