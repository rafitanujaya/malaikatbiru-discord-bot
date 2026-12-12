import { EmbedBuilder } from 'discord.js';

import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import {
  TICKET_BRANDING,
  TICKET_CATEGORY_DISPLAY,
} from '../constants/ticket-display.constants.js';

export type TicketLogAction = 'created' | 'claimed' | 'unclaimed' | 'closed';

const LOG_ACTION_LABELS = {
  created: 'Tiket Dibuat',
  claimed: 'Tiket Diambil',
  unclaimed: 'Tiket Dilepaskan',
  closed: 'Tiket Ditutup',
} as const satisfies Record<TicketLogAction, string>;

const LOG_ACTION_COLORS = {
  created: 0x60a5fa,
  claimed: 0x22c55e,
  unclaimed: 0xf59e0b,
  closed: 0x64748b,
} as const satisfies Record<TicketLogAction, number>;

export function createTicketLogEmbed(
  ticket: Ticket,
  action: TicketLogAction,
  actorId: string,
): EmbedBuilder {
  const ticketNumber = String(ticket.id).padStart(4, '0');

  const embed = new EmbedBuilder()
    .setAuthor({ name: TICKET_BRANDING.AUTHOR })
    .setTitle(`✦ ${LOG_ACTION_LABELS[action]} #${ticketNumber}`)
    .setColor(LOG_ACTION_COLORS[action])
    .addFields(
      {
        name: 'Kategori',
        value: TICKET_CATEGORY_DISPLAY[ticket.category].label,
        inline: true,
      },
      {
        name: 'Status',
        value: ticket.status === 'open' ? 'Terbuka' : 'Ditutup',
        inline: true,
      },
      {
        name: 'Dibuat oleh',
        value: `<@${ticket.ownerId}>`,
        inline: true,
      },
      {
        name: 'Dilakukan oleh',
        value: `<@${actorId}>`,
        inline: true,
      },
      {
        name: 'Ditangani oleh',
        value: ticket.claimedBy
          ? `<@${ticket.claimedBy}>`
          : 'Belum ada',
        inline: true,
      },
      {
        name: 'Waktu pembuatan',
        value: `<t:${Math.floor(ticket.createdAt.getTime() / 1000)}:F>`,
      },
    )
    .setFooter({ text: TICKET_BRANDING.FOOTER })
    .setTimestamp();

  if (ticket.closedAt) {
    embed.addFields({
      name: 'Waktu penutupan',
      value: `<t:${Math.floor(ticket.closedAt.getTime() / 1000)}:F>`,
    });
  }

  return embed;
}