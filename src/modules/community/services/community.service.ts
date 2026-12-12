import type { GuildMember, PartialGuildMember } from 'discord.js';

import { env } from '../../../config/env.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { ConfigurationService } from '../../configurations/services/configuration.service.js';

import { communityConfigSchema, type CommunityConfig } from '../schemas/community-config.schema.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { createWelcomeMessage } from '../templates/welcome.template.js';

import {
  validateCommunityChannel,
  type CommunityMessageType,
} from '../utils/channel-validation.utils.js';

type CommunityMember = GuildMember | PartialGuildMember;

export class CommunityService {
  private readonly logger = logger.child({
    module: 'community',
  });

  constructor(private readonly configuration: ConfigurationService) {}

  private getConfig(guildId: string): CommunityConfig {
    const moduleConfig = this.configuration.getModuleConfig(guildId, 'community');

    const result = communityConfigSchema.safeParse(moduleConfig.config);

    if (!result.success) {
      throw new AppError({
        code: 'INVALID_COMMUNITY_CONFIG',
        category: 'VALIDATION',
        message: 'Stored community configuration is invalid',
        cause: result.error,
      });
    }

    return result.data;
  }

  async handleMemberJoin(member: GuildMember): Promise<void> {
    await this.sendMemberMessage(member, 'welcome');
  }

  async handleMemberLeave(member: CommunityMember): Promise<void> {
    await this.sendMemberMessage(member, 'goodbye');
  }

  private async sendMemberMessage(
    member: CommunityMember,
    type: CommunityMessageType,
  ): Promise<void> {
    const guildId = member.guild.id;

    // Validate target guild
    if (guildId !== env.DISCORD_GUILD_ID) {
      return;
    }

    // Ignore bot accounts
    if (member.user.bot) {
      return;
    }

    // Validate community module state
    if (!this.configuration.isModuleEnabled(guildId, 'community')) {
      return;
    }

    // Retrieve feature configuration
    const config = this.getConfig(guildId)[type];

    if (!config.enabled || !config.channelId) {
      return;
    }

    // Validate target channel and bot permissions
    const channel = await validateCommunityChannel(member.guild, config.channelId, type);

    // Welcome message
    if (type === 'welcome') {
      if (member.partial) {
        this.logger.warn(
          {
            guildId,
            memberId: member.id,
          },
          'Welcome message skipped because member data is partial',
        );

        return;
      }

      const payload = createWelcomeMessage(member, {
        rules: env.DISCORD_RULES_CHANNEL_ID,
        announcement: env.DISCORD_ANNOUNCEMENT_CHANNEL_ID,
        serverMaps: env.DISCORD_SERVER_MAPS_CHANNEL_ID,
        selectRole: env.DISCORD_SELECT_ROLE_CHANNEL_ID,
      });

      await channel.send(payload);
    } else {
      // Goodbye message
      const content = this.renderMessage(config.message, member);

      if (content.length > 2000) {
        throw new AppError({
          code: 'COMMUNITY_MESSAGE_TOO_LONG',
          category: 'VALIDATION',
          message: 'Rendered community message exceeds Discord limit',
        });
      }

      await channel.send({
        content,
        allowedMentions: {
          parse: [],
        },
      });
    }

    // Log successful message delivery
    this.logger.info(
      {
        guildId,
        memberId: member.id,
        channelId: channel.id,
        type,
      },
      'Community message sent',
    );
  }

  private renderMessage(template: string, member: CommunityMember): string {
    const variables: Record<string, string> = {
      member: `<@${member.id}>`,
      username: member.user.username,
      server: member.guild.name,
      memberCount: String(member.guild.memberCount),
    };

    return template.replace(/\{([a-zA-Z]+)\}/g, (match, key: string) =>
      Object.hasOwn(variables, key) ? (variables[key] ?? match) : match,
    );
  }
}
