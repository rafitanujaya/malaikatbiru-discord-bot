import {
  ChannelType,
  PermissionFlagsBits,
  type Guild,
} from 'discord.js';

import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import { logger } from '../../../infrastructure/logger/logger.js';
import { TICKET_MODULE_NAME } from '../constants/ticket.constants.js';
import {
  createTicketLogEmbed,
  type TicketLogAction,
} from '../templates/ticket-log.template.js';

export class TicketLogService {
  private readonly logger = logger.child({
    module: TICKET_MODULE_NAME,
    feature: 'logging',
  });

  async publish(
    guild: Guild,
    ticket: Ticket,
    action: TicketLogAction,
    actorId: string,
    logChannelId: string | null,
  ): Promise<void> {
    if (!logChannelId || ticket.guildId !== guild.id) {
      return;
    }

    try {
      const channel = await guild.channels.fetch(logChannelId, {
        force: true,
      });

      if (!channel || channel.type !== ChannelType.GuildText) {
        throw new Error('Ticket log channel is unavailable');
      }

      if (
        channel.permissionsFor(guild.roles.everyone)?.has(
          PermissionFlagsBits.ViewChannel,
        )
      ) {
        throw new Error('Ticket log channel is not private');
      }

      const bot = await guild.members.fetchMe();
      const permissions = channel.permissionsFor(bot);

      if (
        !permissions?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.EmbedLinks,
        ])
      ) {
        throw new Error('Bot cannot publish ticket logs');
      }

      await channel.send({
        embeds: [createTicketLogEmbed(ticket, action, actorId)],
        allowedMentions: { parse: [] },
      });

      this.logger.debug(
        {
          guildId: guild.id,
          ticketId: ticket.id,
          action,
        },
        'Ticket log published',
      );
    } catch {
      this.logger.warn(
        {
          guildId: guild.id,
          ticketId: ticket.id,
          action,
        },
        'Failed to publish ticket log',
      );
    }
  }
}