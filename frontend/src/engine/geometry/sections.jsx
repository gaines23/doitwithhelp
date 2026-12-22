// The open spaces between panels, left to right: wall to panel, panel to panel, panel to wall.
// Worked out from the panels every time and never stored. All lengths are in stored units.
export function sections(parts, width, boardT) {
  const panels = parts.filter((part) => part.type === 'panel').sort((a, b) => a.x - b.x)
  const out = []
  let x0 = 0
  for (const panel of panels) {
    if (panel.x > x0) out.push({ x0, x1: panel.x })
    x0 = Math.max(x0, panel.x + boardT)
  }
  if (width > x0) out.push({ x0, x1: width })
  return out
}

export function atSideWall(panel, width, boardT) {
  return panel.x === 0 || panel.x + boardT === width
}