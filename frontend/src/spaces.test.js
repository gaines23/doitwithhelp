// Every image SPACES points at must exist in public/, or the card shows a broken image.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

import { SPACES, FALLBACK_SPACE_IMAGE, spaceImage } from './spaces'

const PUBLIC_DIR = join(__dirname, '..', 'public');

describe("SPACES", () => {
    it.each(Object.entries(SPACES))("%s image exists in public/", (key, { image }) => {
        expect(image).toBe(`/defaults/space-${key}.svg`);
        expect(existsSync(join(PUBLIC_DIR, image))).toBe(true);
    });

    it("fallback image exists in public/", () => {
        expect(existsSync(join(PUBLIC_DIR, FALLBACK_SPACE_IMAGE))).toBe(true);
    });

    it("spaceImage falls back for a missing or unknown space", () => {
        expect(spaceImage("garage")).toBe("/defaults/space-garage.svg");
        expect(spaceImage(undefined)).toBe(FALLBACK_SPACE_IMAGE);
        expect(spaceImage("attic")).toBe(FALLBACK_SPACE_IMAGE);
    });
});
