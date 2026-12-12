import type { Attachment } from 'discord.js';

export type AttachmentType = 'image' | 'video' | 'other';

export function classifyAttachment(attachment: Pick<Attachment, 'contentType'>): AttachmentType {
  const contentType = attachment.contentType?.toLowerCase().trim();

  if (contentType?.startsWith('image/')) {
    return 'image';
  }

  if (contentType?.startsWith('video/')) {
    return 'video';
  }

  return 'other';
}
