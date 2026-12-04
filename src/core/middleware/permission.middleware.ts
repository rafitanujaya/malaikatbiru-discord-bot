import type { BaseInteraction } from 'discord.js';

import type { PermissionRequirements } from '../types/permission.types.js';

import { AppError } from '../../shared/errors/app.error.js';

export function validatePermissions(
  interaction: BaseInteraction,
  requirements?: PermissionRequirements,
): void {
  if (!requirements) {
    return;
  }

  if (!interaction.inGuild()) {
    throw new AppError({
      code: 'GUILD_REQUIRED',
      category: 'VALIDATION',
      message: 'Permission validation requires a guild',
      userMessage: 'This feature is only available in a server.',
    });
  }

  if (
    requirements.member !== undefined &&
    !interaction.memberPermissions?.has(requirements.member)
  ) {
    throw new AppError({
      code: 'MEMBER_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: 'Member does not have the required permissions',
      userMessage: 'You do not have permission to use this feature.',
    });
  }

  if (requirements.bot !== undefined && !interaction.appPermissions?.has(requirements.bot)) {
    throw new AppError({
      code: 'BOT_PERMISSION_DENIED',
      category: 'PERMISSION',
      message: 'Bot does not have the required permissions',
      userMessage: 'Aoi does not have the required permissions.',
    });
  }
}
