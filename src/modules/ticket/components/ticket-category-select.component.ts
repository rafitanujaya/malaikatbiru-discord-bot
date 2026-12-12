import type { StringSelectMenuInteraction } from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';
import { ticketCategorySchema } from '../schemas/ticket.schema.js';
import type { TicketManagementService } from '../services/ticket-management.service.js';
import type { TicketSessionService } from '../services/ticket-session.service.js';
import { createTicketModal } from '../templates/ticket-modal.template.js';

export function createTicketCategorySelectHandler(
  management: TicketManagementService,
  sessions: TicketSessionService,
) {
  return async (
    interaction: StringSelectMenuInteraction,
  ): Promise<void> => {
    if (!interaction.inCachedGuild() || interaction.user.bot) {
      throw new AppError({
        code: 'TICKET_INVALID_INTERACTION',
        category: 'PERMISSION',
        message: 'Invalid ticket category interaction',
        userMessage: 'Permintaan tiket tidak valid.',
      });
    }

    const config = management.requireActiveConfig(interaction.guildId);

    if (
      interaction.channelId !== config.panelChannelId ||
      interaction.message.id !== config.panelMessageId
    ) {
      throw new AppError({
        code: 'TICKET_INVALID_PANEL',
        category: 'CONFLICT',
        message: 'Ticket interaction originated from an inactive panel',
        userMessage: 'Panel bantuan ini sudah tidak aktif.',
      });
    }

    const result = ticketCategorySchema.safeParse(interaction.values[0]);

    if (!result.success || interaction.values.length !== 1) {
      throw new AppError({
        code: 'TICKET_INVALID_CATEGORY',
        category: 'VALIDATION',
        message: 'Invalid ticket category selected',
        userMessage: 'Kategori bantuan tidak valid.',
      });
    }

    const category = result.data;

    if (!config.categories[category].enabled) {
      throw new AppError({
        code: 'TICKET_CATEGORY_DISABLED',
        category: 'CONFLICT',
        message: 'Selected ticket category is disabled',
        userMessage: 'Kategori bantuan ini sedang tidak tersedia.',
      });
    }

    const session = sessions.create(
      interaction.guildId,
      interaction.user.id,
      category,
    );

    if (!session) {
      throw new AppError({
        code: 'TICKET_SESSION_CAPACITY_REACHED',
        category: 'RATE_LIMIT',
        message: 'Ticket session capacity reached',
        userMessage: 'Pusat Bantuan sedang sibuk. Silakan coba kembali.',
      });
    }

    await interaction.showModal(createTicketModal(session));
  };
}