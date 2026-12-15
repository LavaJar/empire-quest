import { Position } from '../types';

// Simple A* pathfinding on grid
export function findPath(
  start: Position,
  end: Position,
  grid: number[][], // movement costs
  gridSize: number,
  mapWidth: number,
  mapHeight: number
): Position[] {
  const toGrid = (p: Position) => ({
    x: Math.max(0, Math.min(gridSize - 1, Math.floor(p.x / (mapWidth / gridSize)))),
    y: Math.max(0, Math.min(gridSize - 1, Math.floor(p.y / (mapHeight / gridSize)))),
  });

  const fromGrid = (gx: number, gy: number) => ({
    x: (gx + 0.5) * (mapWidth / gridSize),
    y: (gy + 0.5) * (mapHeight / gridSize),
  });

  const startGrid = toGrid(start);
  const endGrid = toGrid(end);

  if (startGrid.x === endGrid.x && startGrid.y === endGrid.y) {
    return [start, end];
  }

  const openSet: { x: number; y: number; f: number; g: number; parent: { x: number; y: number } | null }[] = [];
  const closedSet = new Set<string>();

  openSet.push({ x: startGrid.x, y: startGrid.y, f: 0, g: 0, parent: null });

  const dirs = [
    { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 },
    { x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: 1, y: 1 },
  ];

  while (openSet.length > 0) {
    openSet.sort((a, b) => a.f - b.f);
    const current = openSet.shift()!;

    if (current.x === endGrid.x && current.y === endGrid.y) {
      // Reconstruct path
      const path: { x: number; y: number }[] = [];
      let node: typeof current | null = current;
      while (node) {
        path.push({ x: node.x, y: node.y });
        node = node.parent as typeof node;
      }
      path.reverse();

      // Convert to map positions
      return [start, ...path.map(p => fromGrid(p.x, p.y)), end];
    }

    closedSet.add(`${current.x},${current.y}`);

    for (const dir of dirs) {
      const nx = current.x + dir.x;
      const ny = current.y + dir.y;

      if (nx < 0 || ny < 0 || nx >= gridSize || ny >= gridSize) continue;
      if (closedSet.has(`${nx},${ny}`)) continue;

      const cost = grid[ny]?.[nx] || 1;
      if (cost > 5) continue; // Impassable

      const isDiagonal = dir.x !== 0 && dir.y !== 0;
      const moveCost = isDiagonal ? 1.414 * cost : cost;

      const tentativeG = current.g + moveCost;

      const existing = openSet.find(n => n.x === nx && n.y === ny);
      if (!existing) {
        const h = Math.abs(nx - endGrid.x) + Math.abs(ny - endGrid.y);
        openSet.push({ x: nx, y: ny, f: tentativeG + h, g: tentativeG, parent: { x: current.x, y: current.y } });
      } else if (tentativeG < existing.g) {
        existing.g = tentativeG;
        existing.f = tentativeG + (existing.f - existing.g);
        existing.parent = { x: current.x, y: current.y };
      }
    }
  }

  // No path found - return direct line
  return [start, end];
}

// Calculate distance between two positions
export function distance(a: Position, b: Position): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

// Calculate travel time between positions
export function calculateTravelTime(
  start: Position,
  end: Position,
  baseSpeed: number,
  terrainCost: number = 1.0,
  weatherMod: number = 1.0
): number {
  const dist = distance(start, end);
  const effectiveSpeed = baseSpeed * terrainCost * weatherMod;
  return dist / effectiveSpeed; // ticks
}