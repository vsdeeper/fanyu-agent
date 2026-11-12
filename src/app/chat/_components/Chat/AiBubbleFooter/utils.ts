import type { MessagePart } from '../AiBubbleContent/utils';

/** 是否有成功生成的图片或 DESIGN.md；只有附件、没有正文的消息也能加入知识库 */
export function hasSavedAttachment(messageParts: ReadonlyArray<MessagePart> | undefined): boolean {
  return (messageParts ?? []).some(
    (part) =>
      (part.type === 'tool-generate_image' || part.type === 'tool-save_design_md') &&
      part.state === 'output-available' &&
      typeof part.output === 'object' &&
      part.output !== null &&
      (part.output as { ok?: unknown }).ok === true,
  );
}
