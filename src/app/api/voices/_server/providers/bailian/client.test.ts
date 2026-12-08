import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import { createBailianSpeech } from './client';

const credential = { apiKey: 'key', baseUrl: 'https://example.com/compatible-mode/v1' };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('bailian speech', () => {
  it('复刻后轮询到 OK，请求打在域名上且不带 SSE 头', async () => {
    const calls: { url: string; sse: string | null; body: Record<string, unknown> }[] = [];
    const queue = [
      jsonResponse({ output: { voice_id: 'voice-a' } }),
      jsonResponse({ output: { status: 'DEPLOYING' } }),
      jsonResponse({ output: { status: 'OK' } }),
    ];
    const speech = createBailianSpeech({
      sleep: async () => undefined,
      fetch: async (input, init) => {
        calls.push({
          url: String(input),
          sse: new Headers(init?.headers).get('X-DashScope-SSE'),
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        });
        const next = queue.shift();
        if (!next) throw new Error('没有更多响应');
        return next;
      },
    });

    await expect(
      speech.createVoice({
        credential,
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: 'data:audio/wav;base64,AAAA',
      }),
    ).resolves.toBe('voice-a');

    expect(calls.map((call) => call.url)).toEqual([
      'https://example.com/api/v1/services/audio/tts/customization',
      'https://example.com/api/v1/services/audio/tts/customization',
      'https://example.com/api/v1/services/audio/tts/customization',
    ]);
    expect(calls.every((call) => call.sse == null)).toBe(true);
    const created = calls[0]?.body.input as { action: string; prefix: string; url: string };
    expect(created.action).toBe('create_voice');
    expect(created.prefix).toMatch(/^[a-z0-9]{8}$/);
    expect(created.url).toBe('data:audio/wav;base64,AAAA');
  });

  it('删除只调用 delete_voice', async () => {
    let action = '';
    const speech = createBailianSpeech({
      fetch: async (_input, init) => {
        action = (JSON.parse(String(init?.body)) as { input: { action: string } }).input.action;
        return jsonResponse({ output: {} });
      },
    });
    await speech.deleteVoice({ credential, voiceId: 'voice-a' });
    expect(action).toBe('delete_voice');
  });

  it('合成请求使用 wav，下载后不带头 X-DashScope-SSE', async () => {
    const headers: Array<string | null> = [];
    const bodies: Array<Record<string, unknown>> = [];
    const queue = [
      jsonResponse({ output: { audio: { url: 'https://cdn.example/a.wav' } } }),
      new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/wav' } }),
    ];
    const speech = createBailianSpeech({
      fetch: async (_input, init) => {
        headers.push(new Headers(init?.headers).get('X-DashScope-SSE'));
        if (init?.body) bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        const next = queue.shift();
        if (!next) throw new Error('没有更多响应');
        return next;
      },
    });
    const bytes = await speech.synthesize({
      credential,
      modelId: BAILIAN_SPEECH_MODEL_ID,
      voiceId: 'voice-a',
      text: '你好',
      rate: 1,
      volume: 50,
      pitch: 1,
      format: 'wav',
      sampleRate: 24000,
    });
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
    expect(headers[0]).toBeNull();
    expect(bodies[0]?.input).toEqual({
      text: '你好',
      voice: 'voice-a',
      format: 'wav',
      sample_rate: 24000,
      rate: 1,
      volume: 50,
      pitch: 1,
    });
    expect(bodies[0]?.parameters).toBeUndefined();
  });

  it('按传入的格式、采样率和指令合成', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const queue = [
      jsonResponse({ output: { audio: { url: 'https://cdn.example/a.mp3' } } }),
      new Response(new Uint8Array([4]), { headers: { 'content-type': 'audio/mpeg' } }),
    ];
    const speech = createBailianSpeech({
      fetch: async (_input, init) => {
        if (init?.body) bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        const next = queue.shift();
        if (!next) throw new Error('没有更多响应');
        return next;
      },
    });
    await speech.synthesize({
      credential,
      modelId: BAILIAN_SPEECH_MODEL_ID,
      voiceId: 'voice-a',
      text: '你好',
      rate: 1.2,
      volume: 60,
      pitch: 2,
      instruction: '用播报的语气朗读',
      format: 'mp3',
      sampleRate: 16000,
    });
    expect(bodies[0]?.input).toEqual({
      text: '你好',
      voice: 'voice-a',
      instruction: '用播报的语气朗读',
      format: 'mp3',
      sample_rate: 16000,
      rate: 1.2,
      volume: 60,
      pitch: 2,
    });
    expect(bodies[0]?.parameters).toBeUndefined();
  });

  it('有停顿时写入 enable_ssml', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const queue = [
      jsonResponse({ output: { audio: { url: 'https://cdn.example/a.wav' } } }),
      new Response(new Uint8Array([9]), { headers: { 'content-type': 'audio/wav' } }),
    ];
    const speech = createBailianSpeech({
      fetch: async (_input, init) => {
        if (init?.body) bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        const next = queue.shift();
        if (!next) throw new Error('没有更多响应');
        return next;
      },
    });
    await speech.synthesize({
      credential,
      modelId: BAILIAN_SPEECH_MODEL_ID,
      voiceId: 'voice-a',
      text: '<speak>前<break time="500ms"/>后</speak>',
      rate: 1,
      volume: 50,
      pitch: 1,
      enableSsml: true,
      format: 'wav',
      sampleRate: 24000,
    });
    expect(bodies[0]?.input).toEqual({
      text: '<speak>前<break time="500ms"/>后</speak>',
      voice: 'voice-a',
      format: 'wav',
      sample_rate: 24000,
      rate: 1,
      volume: 50,
      pitch: 1,
      enable_ssml: true,
    });
  });

  it('限流时提示稍后再试', async () => {
    const speech = createBailianSpeech({
      fetch: async () => jsonResponse({ code: 'Throttling.RateQuota' }, 429),
    });
    await expect(
      speech.synthesize({
        credential,
        modelId: BAILIAN_SPEECH_MODEL_ID,
        voiceId: 'voice-a',
        text: '你好',
        rate: 1,
        volume: 50,
        pitch: 1,
        format: 'wav',
        sampleRate: 24000,
      }),
    ).rejects.toThrow('语音请求过于频繁，请稍后再试');
  });

  it('部署失败或一直未就绪时失败', async () => {
    const failed = createBailianSpeech({
      sleep: async () => undefined,
      fetch: async () => jsonResponse({ output: { voice_id: 'voice-a', status: 'UNDEPLOYED' } }),
    });
    await expect(
      failed.createVoice({
        credential,
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: 'data:audio/wav;base64,AA==',
      }),
    ).rejects.toThrow('语音服务暂不可用，请稍后重试');

    const pending = createBailianSpeech({
      sleep: async () => undefined,
      maxAttempts: 2,
      fetch: async () => {
        return jsonResponse({ output: { voice_id: 'voice-b', status: 'DEPLOYING' } });
      },
    });
    await expect(
      pending.createVoice({
        credential,
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: 'data:audio/wav;base64,AA==',
      }),
    ).rejects.toThrow('语音服务暂不可用，请稍后重试');
  });
});
