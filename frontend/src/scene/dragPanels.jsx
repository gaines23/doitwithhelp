import { atSideWall, toUnits } from '../engine';
import { ATTACH, T } from './constants';

// The panels the left and right drag handles move, for the span that is selected: the
// selected panel itself, or the panel that stands at each end of the span. A panel at a
// side wall stays there, so it is not one of them and no handle is drawn for it.
// Returns { left, right }, each a panel or null. `panel` is the selected part when it is a
// panel, or null. Lengths are in 1/32 inch.
export function dragPanels(parts, span, panel, width) {
    const near = (u, v) => Math.abs(u - v) < toUnits(ATTACH);
    const free = (p) => (p && !atSideWall(p, width, toUnits(T)) ? p : null);
    return {
        left: free(panel ?? parts.find((p) => p.type === "panel" && near(p.x + toUnits(T), span.x0))),
        right: free(panel ?? parts.find((p) => p.type === "panel" && near(p.x, span.x1))),
    };
}