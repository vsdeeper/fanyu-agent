import { describe, expect, it } from 'vitest';
import { layoutNodePositions } from './layout';

const chain = [
  { id: 'start', position: { x: 10, y: 10 } },
  { id: 'llm', position: { x: 20, y: 400 } },
  { id: 'end', position: { x: 30, y: 80 } },
];

const chainEdges = [
  { source: 'start', target: 'llm' },
  { source: 'llm', target: 'end' },
];

describe('layoutNodePositions', () => {
  it('横向按层级拉开 x，同一层 y 相同', () => {
    const positions = layoutNodePositions(chain, chainEdges, 'horizontal');
    const start = positions.get('start');
    const llm = positions.get('llm');
    const end = positions.get('end');
    expect(start && llm && end).toBeTruthy();
    expect(start!.x).toBeLessThan(llm!.x);
    expect(llm!.x).toBeLessThan(end!.x);
    expect(start!.y).toBe(llm!.y);
    expect(llm!.y).toBe(end!.y);
  });

  it('竖向按层级拉开 y，同一层 x 相同', () => {
    const positions = layoutNodePositions(chain, chainEdges, 'vertical');
    const start = positions.get('start');
    const llm = positions.get('llm');
    const end = positions.get('end');
    expect(start && llm && end).toBeTruthy();
    expect(start!.y).toBeLessThan(llm!.y);
    expect(llm!.y).toBeLessThan(end!.y);
    expect(start!.x).toBe(llm!.x);
    expect(llm!.x).toBe(end!.x);
  });

  it('同一层先跟上上游顺序，再看原坐标', () => {
    const nodes = [
      { id: 'start', position: { x: 0, y: 0 } },
      { id: 'a', position: { x: 0, y: 10 } },
      { id: 'b', position: { x: 0, y: 200 } },
      { id: 'c', position: { x: 0, y: 400 } },
      { id: 'd', position: { x: 0, y: 20 } },
    ];
    const edges = [
      { source: 'start', target: 'a' },
      { source: 'start', target: 'b' },
      { source: 'a', target: 'c' },
      { source: 'b', target: 'd' },
    ];
    const positions = layoutNodePositions(nodes, edges, 'horizontal');
    expect(positions.get('a')!.y).toBeLessThan(positions.get('b')!.y);
    expect(positions.get('c')!.y).toBeLessThan(positions.get('d')!.y);
    expect(positions.get('a')!.x).toBe(positions.get('b')!.x);
    expect(positions.get('c')!.x).toBe(positions.get('d')!.x);
  });
});
