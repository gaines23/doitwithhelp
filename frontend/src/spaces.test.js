// Every image SPACES points at must exist in public/, or the card shows a broken image.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { SPACES, FALLBACK_SPACE_IMAGE, spaceImage } from './spaces'
import { balanced, hanging, shelving } from './engine'

const PUBLIC_DIR = join(__dirname, '..', 'public');

describe("SPACES", () => {
    it.each(Object.entries(SPACES))("%s image exists in public/", (key, { image }) => {
        expect(image).toBe(`/defaults/space-${key}.svg`);
        expect(existsSync(join(PUBLIC_DIR, image))).toBe(true);
    });

    // "Try a sample" opens this room, so every layout the closet offers has to fit in it.
    it("the closet sample is whole 1/32 inches and fits every closet layout", async () => {
        const { sample, layouts } = SPACES.closet;
        const zone = {};
        for (const dim of ["width", "height", "depth"]) {
            expect(Number.isInteger(sample[dim]) && sample[dim] > 0).toBe(true);
            zone[dim] = { value: sample[dim], source: "estimated" };
        }
        const LAYOUTS = { balanced, hanging, shelving };
        for (const { value } of layouts) {
            const result = await LAYOUTS[value](zone);
            expect(result.reason).toBeNull();
            expect(result.parts.length).toBeGreaterThan(0);
        }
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
