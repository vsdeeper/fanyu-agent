import { describe, expect, it } from 'vitest';
import {
  collectWorkflowAudioAssetIds,
  isWorkflowAudioUrl,
  parseWorkflowAudioAssetId,
  workflowAudioUrl,
} from './audio-url';

describe('workflow audio url', () => {
  it('生成并识别本地朗读地址', () => {
    expect(workflowAudioUrl('asset-1')).toBe('/api/workflow/audio/asset-1');
    expect(isWorkflowAudioUrl('/api/workflow/audio/asset-1')).toBe(true);
    expect(isWorkflowAudioUrl('https://example.test/a.wav')).toBe(false);
  });

  it('解析 asset id', () => {
    expect(parseWorkflowAudioAssetId('/api/workflow/audio/a1_b-2')).toBe('a1_b-2');
    expect(parseWorkflowAudioAssetId('/api/workflow/audio/../x')).toBeNull();
    expect(parseWorkflowAudioAssetId('/api/voices/audio/a1')).toBeNull();
  });

  it('从节点产出收集朗读 id 并去重', () => {
    expect(
      collectWorkflowAudioAssetIds({
        read: { url: '/api/workflow/audio/a1', voiceId: 'v' },
        end: { 成片: '/api/workflow/audio/a1' },
        llm: { text: '正文' },
      }),
    ).toEqual(['a1']);
  });
});
