/** Something round on the ground that nobody walks through. */
export interface Solid { x: number; z: number; r: number }
interface Spot { x: number; z: number }

/** Nearer than this and in the way, it is time to go round. */
const LOOK_AHEAD = 4;

/** The way to walk from `at` to `to`, as a direction, for someone `r` wide on each side: straight
    there, or just past the edge of whatever is nearest in the way. */
export function way(at: Spot, to: Spot, r: number, solids: Iterable<Solid>): Spot {
  const far = Math.hypot(to.x - at.x, to.z - at.z) || 1;
  const goal = { x: (to.x - at.x) / far, z: (to.z - at.z) / far };
  let go = goal;
  const near = [...solids].map((one) => ({ x: one.x - at.x, z: one.z - at.z, room: one.r + r }))
    .map((one) => ({ ...one, d: Math.hypot(one.x, one.z) || 0.001 }))
    // What stands behind the place we are going to is not in the way.
    .filter(({ x, z, d, room }) => d < Math.min(LOOK_AHEAD, far) + room * 0.5 && Math.hypot(to.x - at.x - x, to.z - at.z - z) > room * 0.7)
    .sort((a, b) => a.d - a.room - (b.d - b.room));
  // Going round one can lead into the next, so look a few times.
  for (let i = 0; i < 3; i++) {
    const block = near.find(({ x, z, d, room }) => {
      const ahead = x * go.x + z * go.z;
      return ahead > 0.01 && Math.abs(x * go.z - z * go.x) < room - 0.02 && d - room < far;
    });
    if (!block) break;
    const { x, z, d, room } = block;
    // Along the edge, on the side that is nearest to the goal. Two who meet both keep to the same hand.
    const side = x * goal.z - z * goal.x >= -0.05 ? 1 : -1;
    const angle = side * (d > room ? Math.asin(room / d) : Math.PI / 2 + Math.min(0.8, (room - d) / room * 3));
    const [ux, uz, c, s] = [x / d, z / d, Math.cos(angle), Math.sin(angle)];
    go = { x: ux * c - uz * s, z: ux * s + uz * c };
  }
  return go;
}
