import {
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { env } from '../../../config/env.js';
import type { BotCommand } from '../../../core/types/command.types.js';
import { AppError } from '../../../shared/errors/app.error.js';
import type { MonitoringService } from '../services/monitoring.service.js';
import { createMonitoringEmbed } from '../templates/monitoring.template.js';

export const monitorCommandData = new SlashCommandBuilder()
  .setName('monitor')
  .setDescription('View Aoi application health and resource usage')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export function createMonitorCommand(
  monitoring: MonitoringService,
): BotCommand {
  return {
    data: monitorCommandData,

    permissions: {
      member: PermissionFlagsBits.Administrator,
    },

    async execute(interaction) {
      if (
        !interaction.inCachedGuild() ||
        interaction.guildId !== env.DISCORD_GUILD_ID
      ) {
        throw new AppError({
          code: 'MONITORING_INVALID_GUILD',
          category: 'PERMISSION',
          message: 'Monitoring is unavailable in this guild',
          userMessage: 'Monitoring is unavailable in this server.',
        });
      }

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      const member = await interaction.guild.members.fetch({
        user: interaction.user.id,
        force: true,
      });

      if (
        member.user.bot ||
        !member.permissions.has(PermissionFlagsBits.Administrator)
      ) {
        throw new AppError({
          code: 'MONITORING_PERMISSION_DENIED',
          category: 'PERMISSION',
          message: 'Member cannot access application monitoring',
          userMessage: 'You do not have permission to access monitoring.',
        });
      }

      const snapshot = await monitoring.collect(interaction.guild);
      const embed = createMonitoringEmbed(snapshot);

      await interaction.editReply({
        embeds: [embed],
        allowedMentions: { parse: [] },
      });
    },
  };
}