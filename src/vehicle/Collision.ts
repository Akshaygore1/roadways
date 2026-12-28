/** A rectangle on the road plane, in metres along the road and left of its centreline. */
export interface Box {
  meters: number;
  lateral: number;
  heading: number;   // radians from the road direction toward the left
  length: number;
  width: number;
}

export interface Contact {
  meters: number;    // unit vector pointing from the second box to the first
  lateral: number;
  depth: number;
}

const reach = (box: Box, x: number, y: number): number => {
  const cos = Math.cos(box.heading), sin = Math.sin(box.heading);
  return Math.abs(cos * x + sin * y) * box.length / 2 + Math.abs(-sin * x + cos * y) * box.width / 2;
};

/** Shortest push that separates two rectangles, or null when they do not touch. */
export function findContact(a: Box, b: Box): Contact | null {
  const dx = a.meters - b.meters, dy = a.lateral - b.lateral;
  if (Math.hypot(dx, dy) > (a.length + a.width + b.length + b.width) / 2) return null;
  let contact: Contact | null = null;
  for (const angle of [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2]) {
    const x = Math.cos(angle), y = Math.sin(angle);
    const distance = dx * x + dy * y;
    const depth = reach(a, x, y) + reach(b, x, y) - Math.abs(distance);
    if (depth <= 0) return null;
    if (contact && depth >= contact.depth) continue;
    const sign = distance < 0 ? -1 : 1;
    contact = { meters: x * sign, lateral: y * sign, depth };
  }
  return contact;
}
