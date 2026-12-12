
import {
  PermissionFlagsBits,
  type Guild,
  type GuildMember,
} from 'discord.js';

import { env } from '../../../config/env.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { MODERATION_ACTION_PERMISSIONS } from '../constants/moderation-permission.constants.js';

import type { ModerationAction } from '../schemas/moderation-action.schema.js';

import type { ModerationConfig } from '../schemas/moderation-config.schema.js';

import { isHigherInHierarchy } from '../utils/moderation-hierarchy.utils.js';

import {
  evaluateModerationExemption,
  type ModerationExemptionReason,
} from '../utils/moderation-exemption.utils.js';

import type { ModerationManagementService } from './moderation-management.service.js';

type MemberModerationAction = Exclude<
  ModerationAction,
  'unban'
>;

export type AutomaticAuthorizationResult =
  | {
      readonly allowed: true;
      readonly config: ModerationConfig;
    }
  | {
      readonly allowed: false;
      readonly reason:
        | ModerationExemptionReason
        | 'MODULE_DISABLED'
        | 'INVALID_GUILD';
    };

export class ModerationAuthorizationService {
  constructor(
    private readonly management: ModerationManagementService,
  ) {}

  authorizeManual(
    actor: GuildMember,
    target: GuildMember,
    action: MemberModerationAction,
  ): ModerationConfig {
    const guild = actor.guild;

    this.validateGuild(guild);

    const config =
      this.management.requireActiveConfig(guild.id);

    this.validateActor(actor, action);

    this.validateTarget(guild, target);

    // Prevent self-targeting.
    if (actor.id === target.id) {
      throw new AppError({
        code: 'MODERATION_SELF_TARGET',
        category: 'VALIDATION',
        message: 'Moderator cannot target themselves',
        userMessage:
          'You cannot perform this action on yourself.',
      });
    }

    // Validate moderator role hierarchy.
    if (!isHigherInHierarchy(actor, target)) {
      throw new AppError({
        code: 'MODERATION_ACTOR_HIERARCHY_DENIED',
        category: 'PERMISSION',
        message:
          'Moderator role hierarchy does not allow this action',
        userMessage:
          'You cannot moderate a member with an equal or higher role.',
      });
    }

    this.validateBotAction(guild, target, action);

    return config;
  }

  authorizeUnban(
    actor: GuildMember,
    targetId: string,
  ): ModerationConfig {
    const guild = actor.guild;

    this.validateGuild(guild);

    const config =
      this.management.requireActiveConfig(guild.id);

    this.validateActor(actor, 'unban');

    if (
      targetId === actor.id ||
      targetId === guild.ownerId ||
      targetId === guild.client.user?.id
    ) {
      throw new AppError({
        code: 'MODERATION_INVALID_UNBAN_TARGET',
        category: 'VALIDATION',
        message: 'Invalid unban target',
      });
    }

    // Banned users no longer have a current guild role.
    // Only guild-level BanMembers permission is required.
    this.validateBotPermission(guild, 'unban');

    return config;
  }

  authorizeAutomatic(
    target: GuildMember,
    channelId: string,
    action: 'log' | 'warn' | 'timeout',
    parentChannelId?: string,
  ): AutomaticAuthorizationResult {
    const guild = target.guild;

    if (guild.id !== env.DISCORD_GUILD_ID) {
      return {
        allowed: false,
        reason: 'INVALID_GUILD',
      };
    }

    const config =
      this.management.getActiveConfig(guild.id);

    if (!config) {
      return {
        allowed: false,
        reason: 'MODULE_DISABLED',
      };
    }

    const exemption = evaluateModerationExemption(
      target,
      channelId,
      config.exemptions,
      parentChannelId,
    );

    if (exemption.exempt) {
      return {
        allowed: false,
        reason: exemption.reason,
      };
    }

    // Log-only detection does not require punishment permissions.
    if (action !== 'log') {
      this.validateTarget(guild, target);

      this.validateBotAction(
        guild,
        target,
        action,
      );
    }

    return {
      allowed: true,
      config,
    };
  }

  authorizeHistory(actor: GuildMember): void {
    this.validateGuild(actor.guild);

    // History remains available when enforcement is disabled.
    if (
      actor.user.bot ||
      !actor.permissions.any([
        PermissionFlagsBits.ModerateMembers,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.BanMembers,
      ])
    ) {
      throw new AppError({
        code: 'MODERATION_HISTORY_PERMISSION_DENIED',
        category: 'PERMISSION',
        message:
          'Member is not authorized to access moderation history',
        userMessage:
          'You do not have permission to view moderation history.',
      });
    }
  }

  private validateActor(
    actor: GuildMember,
    action: ModerationAction,
  ): void {
    if (actor.user.bot) {
      throw new AppError({
        code: 'MODERATION_INVALID_ACTOR',
        category: 'PERMISSION',
        message: 'Bot accounts cannot execute manual moderation',
      });
    }

    const permission =
      MODERATION_ACTION_PERMISSIONS[action];

    if (!actor.permissions.has(permission)) {
      throw new AppError({
        code: 'MODERATION_ACTOR_PERMISSION_DENIED',
        category: 'PERMISSION',
        message:
          `Moderator lacks permission for action ${action}`,
        userMessage:
          'You do not have permission to perform this action.',
      });
    }
  }

  private validateTarget(
    guild: Guild,
    target: GuildMember,
  ): void {
    if (target.guild.id !== guild.id) {
      throw new AppError({
        code: 'MODERATION_TARGET_GUILD_MISMATCH',
        category: 'VALIDATION',
        message: 'Moderation target belongs to another guild',
      });
    }

    if (target.id === guild.ownerId) {
      throw new AppError({
        code: 'MODERATION_GUILD_OWNER_PROTECTED',
        category: 'PERMISSION',
        message: 'Guild owner cannot be moderated',
        userMessage:
          'The server owner cannot be targeted.',
      });
    }

    if (target.id === guild.client.user?.id) {
      throw new AppError({
        code: 'MODERATION_CLIENT_PROTECTED',
        category: 'PERMISSION',
        message: 'Aoi cannot be targeted by moderation',
      });
    }

    if (target.user.bot) {
      throw new AppError({
        code: 'MODERATION_BOT_TARGET_PROTECTED',
        category: 'PERMISSION',
        message: 'Bot accounts are protected from moderation',
        userMessage:
          'Bot accounts cannot be moderated through Aoi.',
      });
    }
  }

  private validateBotPermission(
    guild: Guild,
    action: ModerationAction,
  ): GuildMember {
    const botMember = guild.members.me;

    if (!botMember) {
      throw new AppError({
        code: 'MODERATION_CLIENT_NOT_READY',
        category: 'INTERNAL',
        message: 'Bot guild member is unavailable',
      });
    }

    // Warnings are internal database actions.
    if (action === 'warn') {
      return botMember;
    }

    const permission =
      MODERATION_ACTION_PERMISSIONS[action];

    if (!botMember.permissions.has(permission)) {
      throw new AppError({
        code: 'MODERATION_BOT_PERMISSION_DENIED',
        category: 'PERMISSION',
        message:
          `Aoi lacks permission for action ${action}`,
        userMessage:
          'Aoi does not have the required server permissions.',
      });
    }

    return botMember;
  }

  private validateBotAction(
    guild: Guild,
    target: GuildMember,
    action: MemberModerationAction,
  ): void {
    const botMember = this.validateBotPermission(
      guild,
      action,
    );

    // Apply Aoi hierarchy policy to all member actions.
    if (
      !isHigherInHierarchy(botMember, target) ||
      !target.manageable
    ) {
      throw new AppError({
        code: 'MODERATION_BOT_HIERARCHY_DENIED',
        category: 'PERMISSION',
        message:
          'Bot role hierarchy does not allow this action',
        userMessage:
          'Aoi cannot moderate this member because of role hierarchy.',
      });
    }

    switch (action) {
      case 'warn':
        return;

      case 'timeout':
      case 'untimeout': {
        if (!target.moderatable) {
          throw new AppError({
            code: 'MODERATION_TARGET_NOT_MODERATABLE',
            category: 'PERMISSION',
            message: 'Target cannot be timed out',
            userMessage:
              'Aoi cannot apply or remove timeout for this member.',
          });
        }

        return;
      }

      case 'kick': {
        if (!target.kickable) {
          throw new AppError({
            code: 'MODERATION_TARGET_NOT_KICKABLE',
            category: 'PERMISSION',
            message: 'Target cannot be kicked',
            userMessage:
              'Aoi cannot kick this member.',
          });
        }

        return;
      }

      case 'ban': {
        if (!target.bannable) {
          throw new AppError({
            code: 'MODERATION_TARGET_NOT_BANNABLE',
            category: 'PERMISSION',
            message: 'Target cannot be banned',
            userMessage:
              'Aoi cannot ban this member.',
          });
        }

        return;
      }
    }
  }

  private validateGuild(guild: Guild): void {
    if (guild.id !== env.DISCORD_GUILD_ID) {
      throw new AppError({
        code: 'MODERATION_INVALID_GUILD',
        category: 'PERMISSION',
        message:
          'Moderation is unavailable in this guild',
      });
    }
  }
}
