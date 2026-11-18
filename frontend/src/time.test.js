// timeAgo with a pinned "now", in local time. Expected strings are what en-US produces;
// the test environment's language is pinned below so they don't depend on the machine.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

let timeAgo;
const NOW = new Date(2026, 10, 18, 1, 0);  // Nov 18 2026, 1:00am local

beforeAll(async () => {
    // RelativeTimeFormat is created when the module loads, so pin the language first.
    const Real = Intl.RelativeTimeFormat;
    // A `function`, not an arrow: time.js calls it with `new`.
    vi.spyOn(Intl, "RelativeTimeFormat").mockImplementation(function (_, options) {
        return new Real("en-US", options);
    });
    ({ timeAgo } = await import('./time'));
});
afterAll(() => vi.restoreAllMocks());

const at = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();

describe("timeAgo", () => {
    it.each([
        ["earlier today", at(2026, 10, 18, 0), "today"],
        ["11pm the night before, seen at 1am", at(2026, 10, 17, 23), "yesterday"],
        ["3 days ago", at(2026, 10, 15), "3 days ago"],
        ["6 days ago", at(2026, 10, 12), "6 days ago"],
        ["7 days ago", at(2026, 10, 11), "last week"],
        ["16 days ago", at(2026, 10, 2), "2 weeks ago"],
        ["30 days ago", at(2026, 9, 19), "last month"],
        ["about 5 months ago", at(2026, 5, 18), "5 months ago"],
        ["about 1 year ago", at(2025, 10, 18), "last year"],
        ["3 years ago", at(2023, 10, 18), "3 years ago"],
    ])("%s → %s", (_, iso, expected) => {
        expect(timeAgo(iso, NOW)).toBe(expected);
    });

    it("reads the ISO strings Django sends", () => {
        expect(timeAgo("2026-11-17T23:30:00Z", new Date("2026-11-18T12:00:00Z"))).toMatch(/today|yesterday/);
    });
});
