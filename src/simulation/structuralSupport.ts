// Recovered from integration/artforge-renderblock at 9bd5b5f,
// src/siege/NextGenSiege.ts. Keep simulation independent of Three.js.
export interface SupportCell {
  readonly cellId: number;
  readonly anchor: boolean;
  readonly neighbors: readonly number[];
}

/** Return unsupported cells in stable order, excluding cells already removed.
 *  A cell survives if an intact path connects it to any surviving anchor.
 *  Neighbors must describe an undirected graph. */
export function computeCollapse(
  fragments: readonly SupportCell[],
  destroyed: ReadonlySet<number>,
): Set<number> {
  const byId = new Map<number, Set<number>>();
  const supported = new Set<number>();
  const queue: number[] = [];
  for (const { cellId, anchor, neighbors } of fragments) {
    if (!Number.isSafeInteger(cellId) || byId.has(cellId)) {
      throw new Error('Invalid or duplicate support cell ' + cellId);
    }
    byId.set(cellId, new Set(neighbors));
    if (anchor && !destroyed.has(cellId)) {
      supported.add(cellId);
      queue.push(cellId);
    }
  }
  for (const [id, neighbors] of byId) {
    for (const next of neighbors) {
      if (!byId.get(next)?.has(id)) {
        throw new Error('Missing or asymmetric support link ' + id + ' to ' + next);
      }
    }
  }
  while (queue.length) {
    const id = queue.pop()!;
    for (const next of byId.get(id)!) {
      if (destroyed.has(next) || supported.has(next)) continue;
      supported.add(next);
      queue.push(next);
    }
  }
  const falling = [...byId.keys()].filter(id => !destroyed.has(id) && !supported.has(id));
  return new Set(falling.sort((a, b) => a - b));
}
