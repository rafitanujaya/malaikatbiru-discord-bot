import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';

import { env } from '../../../config/env.js';
import type { BotCommand } from '../../../core/types/command.types.js';
import { AppError } from '../../../shared/errors/app.error.js';
import type { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';
import { TICKET_CATEGORIES } from '../constants/ticket.constants.js';
import { TICKET_CATEGORY_DISPLAY } from '../constants/ticket-display.constants.js';
import { ticketConfigSchema } from '../schemas/ticket-config.schema.js';
import type { TicketManagementService } from '../services/ticket-management.service.js';
import type { TicketPanelService } from '../services/ticket-panel.service.js';
import type { TicketConfigurationActor } from '../types/ticket.types.js';
import {
  validateTicketConfiguration,
  validateTicketTextChannel,
} from '../utils/ticket-configuration.utils.js';

export const ticketCommandData = new SlashCommandBuilder()
  .setName('ticket')
  .setDescription('Configure the Malaikat Biru support system')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand((subcommand) =>
    subcommand
      .setName('setup')
      .setDescription('Configure and publish the Support Center')
      .addChannelOption((option) =>
        option
          .setName('panel-channel')
          .setDescription('Support Center panel channel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      )
      .addChannelOption((option) =>
        option
          .setName('ticket-category')
          .setDescription('Category for private ticket channels')
          .addChannelTypes(ChannelType.GuildCategory)
          .setRequired(true),
      )
      .addChannelOption((option) =>
        option
          .setName('log-channel')
          .setDescription('Private ticket logging channel')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      )
      .addRoleOption((option) =>
        option
          .setName('staff-role')
          .setDescription('General support staff role')
          .setRequired(true),
      )
      .addRoleOption((option) =>
        option
          .setName('moderator-role')
          .setDescription('Staff role for reports and moderation appeals')
          .setRequired(true),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('enable')
      .setDescription('Enable new support ticket creation'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('disable')
      .setDescription('Disable new support ticket creation'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('status')
      .setDescription('View ticket system configuration and status'),
  );

export function createTicketCommand(
  management: TicketManagementService,
  panels: TicketPanelService,
  lock: KeyedLock,
): BotCommand {
  return {
    data: ticketCommandData,

    permissions: {
      member: PermissionFlagsBits.ManageGuild,
    },

    async execute(interaction) {
      if (
        !interaction.inCachedGuild() ||
        interaction.guildId !== env.DISCORD_GUILD_ID
      ) {
        throw new AppError({
          code: 'TICKET_INVALID_GUILD',
          category: 'PERMISSION',
          message: 'Ticket management is unavailable in this guild',
          userMessage: 'Sistem tiket tidak tersedia di server ini.',
        });
      }

      const guild = interaction.guild;
      const guildId = guild.id;
      const subcommand = interaction.options.getSubcommand();

      const actor: TicketConfigurationActor = {
        actorId: interaction.user.id,
        source: 'discord',
      };

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      const content = await lock.run(
        `ticket:create:${guildId}`,
        async () => {
          const member = await guild.members.fetch({
            user: interaction.user.id,
            force: true,
          });

          if (
            member.user.bot ||
            !member.permissions.has(PermissionFlagsBits.ManageGuild)
          ) {
            throw new AppError({
              code: 'TICKET_MANAGEMENT_PERMISSION_DENIED',
              category: 'PERMISSION',
              message: 'Member cannot configure the ticket module',
              userMessage: 'Kamu tidak memiliki izin mengatur sistem tiket.',
            });
          }

          if (subcommand === 'setup') {
            const panelChannel = interaction.options.getChannel(
              'panel-channel',
              true,
              [ChannelType.GuildText],
            );

            const ticketCategory = interaction.options.getChannel(
              'ticket-category',
              true,
              [ChannelType.GuildCategory],
            );

            const logChannel = interaction.options.getChannel(
              'log-channel',
              true,
              [ChannelType.GuildText],
            );

            const staffRole = interaction.options.getRole(
              'staff-role',
              true,
            );

            const moderatorRole = interaction.options.getRole(
              'moderator-role',
              true,
            );

            const current = management.getConfig(guildId);

            const candidate = ticketConfigSchema.parse({
              ...current,
              panelChannelId: panelChannel.id,
              panelMessageId:
                current.panelChannelId === panelChannel.id
                  ? current.panelMessageId
                  : null,
              ticketCategoryId: ticketCategory.id,
              logChannelId: logChannel.id,
              staffRoleIds: [staffRole.id],
              categories: {
                ...current.categories,
                member_report: {
                  ...current.categories.member_report,
                  staffRoleIds: [moderatorRole.id],
                },
                moderation_appeal: {
                  ...current.categories.moderation_appeal,
                  staffRoleIds: [moderatorRole.id],
                },
              },
            });

            await validateTicketConfiguration(guild, candidate);

            const panel = await panels.publish(guild, candidate);

            const config = management.updateConfig(
              guildId,
              {
                ...candidate,
                panelMessageId: panel.id,
              },
              actor,
            );

            const enabled = management.isModuleEnabled(guildId);

            return [
              '**✦ Pusat Bantuan Berhasil Dikonfigurasi**',
              '',
              `Panel: <#${config.panelChannelId}>`,
              `Kategori tiket: ${ticketCategory.name}`,
              `Channel log: <#${config.logChannelId}>`,
              `Role staff: <@&${staffRole.id}>`,
              `Role moderator: <@&${moderatorRole.id}>`,
              '',
              enabled
                ? 'Sistem tiket sedang aktif.'
                : 'Gunakan `/ticket enable` untuk mengaktifkan sistem tiket.',
            ].join('\n');
          }

          if (subcommand === 'enable') {
            const config = management.getConfig(guildId);

            await validateTicketConfiguration(guild, config);

            if (!config.panelChannelId || !config.panelMessageId) {
              throw new AppError({
                code: 'TICKET_PANEL_NOT_CONFIGURED',
                category: 'CONFLICT',
                message: 'Support panel is not configured',
                userMessage: 'Jalankan `/ticket setup` terlebih dahulu.',
              });
            }

            const channel = await validateTicketTextChannel(
              guild,
              config.panelChannelId,
            );

            const panel = await channel.messages.fetch(
              config.panelMessageId,
            );

            if (panel.author.id !== guild.client.user?.id) {
              throw new AppError({
                code: 'TICKET_INVALID_PANEL_AUTHOR',
                category: 'CONFLICT',
                message: 'Invalid support panel author',
                userMessage: 'Panel bantuan tidak valid.',
              });
            }

            management.setModuleEnabled(guildId, true, actor);

            return '✅ Sistem tiket Malaikat Biru telah diaktifkan.';
          }

          if (subcommand === 'disable') {
            management.setModuleEnabled(guildId, false, actor);

            return [
              'Sistem pembuatan tiket telah dinonaktifkan.',
              '',
              'Member tidak dapat membuat tiket baru.',
              'Tiket yang sudah tersedia tetap dapat ditangani dan ditutup.',
            ].join('\n');
          }

          if (subcommand === 'status') {
            const config = management.getConfig(guildId);
            const enabled = management.isModuleEnabled(guildId);
            const configured = management.isConfigured(guildId);

            const categoryStatus = TICKET_CATEGORIES.map((category) => {
              const display = TICKET_CATEGORY_DISPLAY[category];
              const active = config.categories[category].enabled;

              return `${display.emoji} ${display.label}: ${
                active ? 'Aktif' : 'Nonaktif'
              }`;
            });

            return [
              '**✦ Status Pusat Bantuan**',
              '',
              '**Sistem**',
              `Status: ${enabled ? 'Aktif' : 'Nonaktif'}`,
              `Konfigurasi: ${configured ? 'Lengkap' : 'Belum lengkap'}`,
              '',
              '**Channel**',
              `Panel: ${
                config.panelChannelId
                  ? `<#${config.panelChannelId}>`
                  : 'Belum diatur'
              }`,
              `Kategori tiket: ${config.ticketCategoryId ?? 'Belum diatur'}`,
              `Channel log: ${
                config.logChannelId
                  ? `<#${config.logChannelId}>`
                  : 'Belum diatur'
              }`,
              '',
              '**Kategori Bantuan**',
              ...categoryStatus,
              '',
              '**Kebijakan Tiket**',
              `Batas per member: ${config.maxActiveTicketsPerMember}`,
              `Kapasitas tiket: ${config.maxActiveTicketsPerGuild}`,
              `Member dapat menutup: ${config.allowMemberClose ? 'Ya' : 'Tidak'}`,
              'Hapus channel setelah ditutup: Ya',
              'Transcript: Tidak disimpan',
            ].join('\n');
          }

          throw new AppError({
            code: 'TICKET_UNKNOWN_SUBCOMMAND',
            category: 'VALIDATION',
            message: `Unknown ticket subcommand: ${subcommand}`,
          });
        },
      );

      await interaction.editReply({
        content,
        allowedMentions: { parse: [] },
      });
    },
  };
}