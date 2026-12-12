import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  type ButtonInteraction,
} from 'discord.js';

import { logger } from '../../../infrastructure/logger/logger.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { TICKET_COMPONENT_IDS } from '../constants/ticket.constants.js';
import type { TicketAction } from '../schemas/ticket.schema.js';
import type { TicketActionService } from '../services/ticket-action.service.js';
import type { TicketManagementService } from '../services/ticket-management.service.js';
import type { TicketPersistenceService } from '../services/ticket-persistence.service.js';
import { createTicketWelcome } from '../templates/ticket-welcome.template.js';
import { authorizeTicketAction } from '../utils/ticket-permission.utils.js';

export function createTicketActionHandler(
  management: TicketManagementService,
  persistence: TicketPersistenceService,
  actions: TicketActionService,
) {
  const componentLogger = logger.child({
    module: 'ticket',
    feature: 'action-component',
  });

  return async (interaction: ButtonInteraction): Promise<void> => {
    if (!interaction.inCachedGuild() || interaction.user.bot) {
      throw new AppError({
        code: 'TICKET_INVALID_INTERACTION',
        category: 'PERMISSION',
        message: 'Invalid ticket button interaction',
        userMessage: 'Permintaan pengelolaan tiket tidak valid.',
      });
    }

    const customId = interaction.customId;

    if (customId === TICKET_COMPONENT_IDS.CANCEL_CLOSE_BUTTON) {
      await interaction.update({
        content: 'Penutupan tiket dibatalkan.',
        components: [],
      });

      return;
    }

    if (customId === TICKET_COMPONENT_IDS.CLOSE_BUTTON) {
      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      const ticket = persistence.getTicketByChannel(
        interaction.guildId,
        interaction.channelId,
      );

      const config = management.getConfig(interaction.guildId);

      const member = await interaction.guild.members.fetch({
        user: interaction.user.id,
        force: true,
      });

      authorizeTicketAction(member, ticket, config, 'close');

      const confirmButton = new ButtonBuilder()
        .setCustomId(TICKET_COMPONENT_IDS.CONFIRM_CLOSE_BUTTON)
        .setLabel('Tutup Tiket')
        .setStyle(ButtonStyle.Danger);

      const cancelButton = new ButtonBuilder()
        .setCustomId(TICKET_COMPONENT_IDS.CANCEL_CLOSE_BUTTON)
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Secondary);

      const row = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(cancelButton, confirmButton);

      await interaction.editReply({
        content: [
          '**Konfirmasi Penutupan Tiket**',
          '',
          'Apakah kamu yakin ingin menutup tiket ini?',
          '',
          'Channel tiket beserta riwayat percakapan di dalamnya akan dihapus.',
        ].join('\n'),
        components: [row],
        allowedMentions: { parse: [] },
      });

      return;
    }

    let action: TicketAction;

    switch (customId) {
      case TICKET_COMPONENT_IDS.CLAIM_BUTTON:
        action = 'claim';
        break;

      case TICKET_COMPONENT_IDS.UNCLAIM_BUTTON:
        action = 'unclaim';
        break;

      case TICKET_COMPONENT_IDS.CONFIRM_CLOSE_BUTTON:
        action = 'close';
        break;

      default:
        throw new AppError({
          code: 'TICKET_UNKNOWN_ACTION',
          category: 'VALIDATION',
          message: 'Unknown ticket button action',
          userMessage: 'Tindakan tiket tidak dikenali.',
        });
    }

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const ticket = persistence.getTicketByChannel(
      interaction.guildId,
      interaction.channelId,
    );

    const result = await actions.execute(
      interaction.guild,
      interaction.channelId,
      {
        guildId: interaction.guildId,
        ticketId: ticket.id,
        actorId: interaction.user.id,
        action,
      },
    );

    if (action === 'close') {
      try {
        await interaction.editReply({
          content: result.channelDeleted
            ? '✅ Tiket berhasil ditutup dan channel telah dihapus.'
            : 'Tiket telah ditutup. Penghapusan channel belum berhasil dikonfirmasi.',
          components: [],
        });
      } catch {
        componentLogger.debug(
          {
            guildId: interaction.guildId,
            ticketId: ticket.id,
            channelDeleted: result.channelDeleted,
          },
          'Unable to send ticket closure response',
        );
      }

      return;
    }

    try {
      const currentTicket = persistence.getTicket(
        interaction.guildId,
        ticket.id,
      );

      await interaction.message.edit(
        createTicketWelcome(currentTicket),
      );
    } catch {
      componentLogger.warn(
        {
          guildId: interaction.guildId,
          ticketId: ticket.id,
        },
        'Unable to refresh ticket welcome message',
      );
    }

    await interaction.editReply({
      content:
        action === 'claim'
          ? '✅ Kamu sekarang menangani tiket ini.'
          : '✅ Tiket berhasil dilepaskan.',
      allowedMentions: { parse: [] },
    });
  };
}