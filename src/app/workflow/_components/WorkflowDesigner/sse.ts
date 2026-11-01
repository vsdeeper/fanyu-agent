export type SseMessage = { event: string; data: string };

/** 从一段 SSE 文本里拆出完整事件，返回尚未收齐的尾巴。 */
export function consumeSseBuffer(buffer: string): { messages: SseMessage[]; rest: string } {
  const parts = buffer.split('\n\n');
  const rest = parts.pop() ?? '';
  const messages: SseMessage[] = [];

  for (const part of parts) {
    if (!part.trim()) continue;
    let event = 'message';
    const dataLines: string[] = [];
    for (const line of part.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length > 0) messages.push({ event, data: dataLines.join('\n') });
  }

  return { messages, rest };
}
