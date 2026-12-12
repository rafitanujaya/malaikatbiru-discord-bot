import {
  DiscordAPIError,
  RESTJSONErrorCodes,
  type Guild,
  type Message,
} from 'discord.js';

import { AppError } from '../../../shared/errors/app.error.js';
import type { TicketConfig } from '../schemas/ticket-config.schema.js';
import { createTicketPanel } from '../templates/ticket-panel.template.js';
import { validateTicketTextChannel } from '../utils/ticket-configuration.utils.js';

export class TicketPanelService {
  async publish(guild: Guild, config: TicketConfig): Promise<Message> {
    if (!config.panelChannelId) {
      throw new AppError({
        code: 'TICKET_PANEL_CHANNEL_MISSING',
        category: 'CONFLICT',
        message: 'Support panel channel is not configured',
        userMessage: 'Channel Pusat Bantuan belum dikonfigurasi.',
      });
    }

    const channel = await validateTicketTextChannel(
      guild,
      config.panelChannelId,
    );

    const payload = createTicketPanel(config);

    if (config.panelMessageId) {
      let existing: Message | undefined;

      try {
        existing = await channel.messages.fetch(config.panelMessageId);
      } catch (error: unknown) {
        if (
          !(error instanceof DiscordAPIError) ||
          error.code !== RESTJSONErrorCodes.UnknownMessage
        ) {
          throw error;
        }
      }

      if (existing) {
        if (existing.author.id !== guild.client.user?.id) {
          throw new AppError({
            code: 'TICKET_PANEL_AUTHOR_MISMATCH',
            category: 'CONFLICT',
            message: 'Configured panel was not created by Aoi',
            userMessage: 'Pesan panel bantuan tidak valid.',
          });
        }

        return existing.edit(payload);
      }
    }

    return channel.send(payload);
  }
}