import { describe, it, expect } from 'vitest';
import { computeCollapse, type SupportCell } from '../../src/simulation/structuralSupport';

const cell = (cellId: number, anchor: boolean, ...neighbors: number[]): SupportCell =>
  ({ cellId, anchor, neighbors });

// Topology only, from public/packs/byzantine_v1/wall.outer.fracture.json at 9bd5b5f.
const edges: number[][] = [[0,1],[1,2],[2,3],[0,4],[1,5],[2,6],[3,7],[4,5],[5,6],[6,7],[4,8],[5,9],[6,10],[7,11],[8,9],[9,10],[10,11],[8,12],[9,13],[10,14],[11,15],[12,13],[13,14],[14,15],[12,16],[13,17],[14,18],[15,19],[16,17],[17,18],[18,19],[16,20],[17,21],[18,22],[19,23],[20,21],[21,22],[22,23],[20,24],[21,25],[22,26],[23,27],[24,25],[25,26],[26,27],[24,28],[25,29],[26,30],[27,31],[28,29],[29,30],[30,31]];
const cells = Array.from({length:32}, (_, id) => cell(id, id >= 28,
  ...edges.filter(pair => pair.includes(id)).map(([a,b]) => a === id ? b : a)));

describe('deterministic structural support', () => {
  it('preserves every connected fragment with intact anchors', () => {
    expect(computeCollapse(cells, new Set()).size).toBe(0);
  });
  it('drops 28 remaining fragments when all four anchors disappear', () => {
    expect([...computeCollapse(cells, new Set([31,30,29,28]))]).toEqual(
      Array.from({length:28}, (_,i) => i));
  });
  it('drops an isolated cycle and excludes the missing bridge', () => {
    const graph = [cell(1,true,2),cell(2,false,1,3),cell(3,false,2,4,5),
      cell(4,false,3,5),cell(5,false,4,3)];
    expect([...computeCollapse(graph, new Set([2]))]).toEqual([3,4,5]);
  });
  it('retains a second support path and does not mutate the graph', () => {
    const graph = [cell(1,true,2),cell(2,false,1,3),cell(3,true,2)];
    const before = JSON.stringify(graph);
    expect([...computeCollapse(graph, new Set([1]))]).toEqual([]);
    expect(JSON.stringify(graph)).toBe(before);
  });
  it('returns identical ordered output for permuted inputs', () => {
    const missing = new Set([24,25,26,27]);
    const reordered = [...cells].reverse().map(c => ({...c,neighbors:[...c.neighbors].reverse()}));
    const expected = [...computeCollapse(cells, missing)];
    expect(expected.length).toBeGreaterThan(0);
    expect([...computeCollapse(reordered, missing)]).toEqual(expected);
  });
  it('rejects ambiguous IDs and incomplete links before traversal', () => {
    expect(() => computeCollapse([cell(1,true),cell(1,false)],new Set())).toThrow(/duplicate/);
    expect(() => computeCollapse([cell(1,true,2)],new Set())).toThrow(/Missing/);
    expect(() => computeCollapse([cell(1,true,2),cell(2,false)],new Set())).toThrow(/asymmetric/);
  });
});
