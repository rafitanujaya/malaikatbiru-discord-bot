import { MessageFlags, type ModalSubmitInteraction } from 'discord.js';

import { logger } from '../../../infrastructure/logger/logger.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { TICKET_COMPONENT_IDS } from '../constants/ticket.constants.js';
import type { TicketCreationService } from '../services/ticket-creation.service.js';
import type { TicketLogService } from '../services/ticket-log.service.js';
import type { TicketManagementService } from '../services/ticket-management.service.js';
import type { TicketSessionService } from '../services/ticket-session.service.js';
import { createTicketWelcome } from '../templates/ticket-welcome.template.js';
import { resolveTicketModalCategory } from '../utils/ticket-component.utils.js';

export function createTicketModalHandler(
  management: TicketManagementService,
  sessions: TicketSessionService,
  creation: TicketCreationService,
  logs: TicketLogService,
) {
  const componentLogger = logger.child({
    module: 'ticket',
    feature: 'creation-component',
  });

  return async (interaction: ModalSubmitInteraction): Promise<void> => {
    if (!interaction.inCachedGuild() || interaction.user.bot) {
      throw new AppError({
        code: 'TICKET_INVALID_INTERACTION',
        category: 'PERMISSION',
        message: 'Invalid ticket modal interaction',
        userMessage: 'Permintaan tiket tidak valid.',
      });
    }

    const category = resolveTicketModalCategory(interaction.customId);

    if (!category) {
      throw new AppError({
        code: 'TICKET_INVALID_CATEGORY',
        category: 'VALIDATION',
        message: 'Invalid ticket modal category',
        userMessage: 'Kategori bantuan tidak valid.',
      });
    }

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const config = management.requireActiveConfig(interaction.guildId);

    if (
      interaction.channelId !== config.panelChannelId ||
      interaction.message?.id !== config.panelMessageId
    ) {
      throw new AppError({
        code: 'TICKET_INVALID_PANEL',
        category: 'CONFLICT',
        message: 'Ticket modal originated from an inactive panel',
        userMessage: 'Panel bantuan ini sudah tidak aktif.',
      });
    }

    const session = sessions.consume(
      interaction.guildId,
      interaction.user.id,
      category,
    );

    if (!session) {
      throw new AppError({
        code: 'TICKET_SESSION_EXPIRED',
        category: 'CONFLICT',
        message: 'Ticket creation session is invalid or expired',
        userMessage:
          'Formulir tiket sudah tidak berlaku. Silakan pilih kategori kembali.',
      });
    }

    const subject = interaction.fields.getTextInputValue(
      TICKET_COMPONENT_IDS.SUBJECT_INPUT,
    );

    const description = interaction.fields.getTextInputValue(
      TICKET_COMPONENT_IDS.DESCRIPTION_INPUT,
    );

    const result = await creation.create(interaction.guild, {
      guildId: interaction.guildId,
      ownerId: interaction.user.id,
      category: session.category,
      subject,
      description,
    });

    let welcomePublished = false;

    try {
      await result.channel.send(createTicketWelcome(result.ticket));
      welcomePublished = true;
    } catch {
      componentLogger.error(
        {
          guildId: interaction.guildId,
          ticketId: result.ticket.id,
          channelId: result.channel.id,
        },
        'Ticket channel created but welcome message failed',
      );
    }

    try {
      const currentConfig = management.getConfig(interaction.guildId);

      await logs.publish(
        interaction.guild,
        result.ticket,
        'created',
        interaction.user.id,
        currentConfig.logChannelId,
      );
    } catch {
      componentLogger.warn(
        { ticketId: result.ticket.id },
        'Unable to publish ticket creation log',
      );
    }

    await interaction.editReply({
      content: welcomePublished
        ? `✅ Tiket kamu berhasil dibuat! Silakan menuju ${result.channel}.`
        : [
            `Channel tiket berhasil dibuat: ${result.channel}.`,
            'Namun, panel pengelolaan tiket belum berhasil dikirim.',
            'Silakan hubungi staff melalui channel tersebut.',
          ].join('\n'),
      allowedMentions: { parse: [] },
    });
  };
}