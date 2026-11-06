import { describe, expect, it } from 'vitest';
import { MIN_NODE_VISIBLE_MS } from './constants';
import {
  beginNode,
  canvasFromEntries,
  dwellRemaining,
  edgePhase,
  EMPTY_CANVAS,
  failNode,
  finishNode,
  markWaiting,
  settleCanvas,
  stopCanvas,
} from './run-canvas';

describe('dwellRemaining', () => {
  it('不足最短停留时补上差额', () => {
    expect(dwellRemaining(1_000, 1_200, MIN_NODE_VISIBLE_MS)).toBe(400);
  });

  it('已经超过最短停留就不再等待', () => {
    expect(dwellRemaining(1_000, 1_000 + MIN_NODE_VISIBLE_MS + 50, MIN_NODE_VISIBLE_MS)).toBe(0);
  });
});

describe('edgePhase', () => {
  it('条件边只点亮命中的出边，走过的入边留在完成态', () => {
    let canvas = finishNode(beginNode(EMPTY_CANVAS, 'start'), 'start');
    canvas = finishNode(beginNode(canvas, 'cond'), 'cond', { branch: 'yes' });
    canvas = beginNode(canvas, 'next');

    expect(edgePhase({ source: 'cond', target: 'next', sourceHandle: 'yes' }, canvas)).toBe(
      'active',
    );
    expect(edgePhase({ source: 'cond', target: 'skip', sourceHandle: 'else' }, canvas)).toBe(
      'idle',
    );
    expect(edgePhase({ source: 'start', target: 'cond' }, canvas)).toBe('done');
  });
});

describe('markWaiting', () => {
  it('没有开始事件的确认节点仍作为当前等待节点，入边保持流动', () => {
    const canvas = markWaiting(finishNode(beginNode(EMPTY_CANVAS, 'llm'), 'llm'), 'confirm');

    expect(canvas.phases.confirm).toBe('waiting');
    expect(canvas.phases.llm).toBe('done');
    expect(canvas.currentId).toBe('confirm');
    expect(edgePhase({ source: 'llm', target: 'confirm' }, canvas)).toBe('active');
  });
});

describe('failNode', () => {
  it('失败停在当前节点，不记成完成', () => {
    const canvas = failNode(beginNode(EMPTY_CANVAS, 'llm'), 'llm');

    expect(canvas.phases.llm).toBe('failed');
    expect(canvas.currentId).toBeNull();
    expect(canvas.animated).toBe(false);
  });
});

describe('stopCanvas', () => {
  it('停止时收起当前呼吸，已完成的节点保留', () => {
    const canvas = stopCanvas(
      beginNode(finishNode(beginNode(EMPTY_CANVAS, 'start'), 'start'), 'llm'),
    );

    expect(canvas.phases.start).toBe('done');
    expect(canvas.phases.llm).toBeUndefined();
    expect(canvas.animated).toBe(false);
  });
});

describe('canvasFromEntries', () => {
  it('刷新还原的暂停路径不重播流动', () => {
    const canvas = canvasFromEntries(
      [{ nodeId: 'start', status: 'done', outputs: { input: '题目' } }],
      'confirm',
    );

    expect(canvas.animated).toBe(false);
    expect(canvas.phases.start).toBe('done');
    expect(canvas.phases.confirm).toBe('waiting');
    expect(edgePhase({ source: 'start', target: 'confirm' }, canvas)).toBe('done');
  });
});

describe('settleCanvas', () => {
  it('流结束后的等待节点仍保持入边流动', () => {
    const waiting = markWaiting(finishNode(beginNode(EMPTY_CANVAS, 'llm'), 'llm'), 'confirm');
    expect(settleCanvas(waiting)).toBe(waiting);
  });

  it('跑完后停掉流动', () => {
    const done = finishNode(beginNode(EMPTY_CANVAS, 'end'), 'end');
    expect(settleCanvas(done).animated).toBe(false);
  });
});
