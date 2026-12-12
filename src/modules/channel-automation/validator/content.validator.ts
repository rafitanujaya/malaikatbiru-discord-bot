import type { Message } from 'discord.js';

import type { ContentValidationConfig } from '../schemas/channel-automation-config.schema.js';

import { classifyAttachment } from '../utils/attachment.utils.js';

export type ContentValidationFailure =
  | 'IMAGE_REQUIRED'
  | 'VIDEO_REQUIRED'
  | 'MEDIA_REQUIRED'
  | 'ATTACHMENT_REQUIRED'
  | 'CAPTION_NOT_ALLOWED';

export type ContentValidationResult =
  | {
      readonly valid: true;
    }
  | {
      readonly valid: false;
      readonly reason: ContentValidationFailure;
    };

export function validateContent(
  message: Pick<Message, 'content' | 'attachments'>,
  config: ContentValidationConfig,
): ContentValidationResult {
  if (config.mode === 'any') {
    return { valid: true };
  }

  const attachmentTypes = message.attachments.map(classifyAttachment);

  switch (config.mode) {
    case 'image':
      if (!attachmentTypes.includes('image')) {
        return {
          valid: false,
          reason: 'IMAGE_REQUIRED',
        };
      }
      break;

    case 'video':
      if (!attachmentTypes.includes('video')) {
        return {
          valid: false,
          reason: 'VIDEO_REQUIRED',
        };
      }
      break;

    case 'media':
      if (!attachmentTypes.includes('image') && !attachmentTypes.includes('video')) {
        return {
          valid: false,
          reason: 'MEDIA_REQUIRED',
        };
      }
      break;

    case 'attachment':
      if (message.attachments.size === 0) {
        return {
          valid: false,
          reason: 'ATTACHMENT_REQUIRED',
        };
      }
      break;
  }

  if (!config.allowCaption && message.content.trim().length > 0) {
    return {
      valid: false,
      reason: 'CAPTION_NOT_ALLOWED',
    };
  }

  return { valid: true };
}
