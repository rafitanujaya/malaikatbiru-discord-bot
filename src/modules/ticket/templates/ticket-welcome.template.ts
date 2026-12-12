import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  escapeMarkdown,
} from 'discord.js';

import type { Ticket } from '../../../infrastructure/database/schema/index.js';
import { TICKET_COMPONENT_IDS } from '../constants/ticket.constants.js';
import {
  TICKET_ACTION_LABELS,
  TICKET_BRANDING,
  TICKET_CATEGORY_DISPLAY,
  TICKET_STATUS_COLORS,
  TICKET_STATUS_LABELS,
} from '../constants/ticket-display.constants.js';

export function createTicketWelcome(ticket: Ticket) {
  const ticketNumber = String(ticket.id).padStart(4, '0');
  const category = TICKET_CATEGORY_DISPLAY[ticket.category];

  const embed = new EmbedBuilder()
    .setAuthor({ name: TICKET_BRANDING.AUTHOR })
    .setTitle(`✦ Tiket Bantuan #${ticketNumber}`)
    .setColor(TICKET_STATUS_COLORS[ticket.status])
    .setDescription(
      [
        `Halo, <@${ticket.ownerId}>! 👋`,
        '',
        'Terima kasih telah menghubungi Pusat Bantuan Malaikat Biru.',
        '',
        'Tim kami akan meninjau permasalahan yang kamu sampaikan. Kamu dapat memberikan informasi tambahan atau bukti pendukung melalui channel ini.',
      ].join('\n'),
    )
    .addFields(
      {
        name: 'Kategori',
        value: `${category.emoji} ${category.label}`,
        inline: true,
      },
      {
        name: 'Status',
        value: TICKET_STATUS_LABELS[ticket.status],
        inline: true,
      },
      {
        name: 'Dibuat oleh',
        value: `<@${ticket.ownerId}>`,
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
        name: 'Judul',
        value: escapeMarkdown(ticket.subject),
      },
    )
    .setFooter({ text: TICKET_BRANDING.FOOTER })
    .setTimestamp(ticket.createdAt);

  const descriptionEmbed = new EmbedBuilder()
    .setColor(TICKET_STATUS_COLORS[ticket.status])
    .setTitle('Deskripsi Permasalahan')
    .setDescription(escapeMarkdown(ticket.description));

  const assignmentButton = new ButtonBuilder()
    .setCustomId(
      ticket.claimedBy
        ? TICKET_COMPONENT_IDS.UNCLAIM_BUTTON
        : TICKET_COMPONENT_IDS.CLAIM_BUTTON,
    )
    .setLabel(
      ticket.claimedBy
        ? TICKET_ACTION_LABELS.unclaim
        : TICKET_ACTION_LABELS.claim,
    )
    .setStyle(
      ticket.claimedBy
        ? ButtonStyle.Secondary
        : ButtonStyle.Primary,
    )
    .setDisabled(ticket.status === 'closed');

  const closeButton = new ButtonBuilder()
    .setCustomId(TICKET_COMPONENT_IDS.CLOSE_BUTTON)
    .setLabel(TICKET_ACTION_LABELS.close)
    .setStyle(ButtonStyle.Danger)
    .setDisabled(ticket.status === 'closed');

  const row = new ActionRowBuilder<ButtonBuilder>()
    .addComponents(assignmentButton, closeButton);

  return {
    embeds: [embed, descriptionEmbed],
    components: [row],
    allowedMentions: { parse: [] as [] },
  };
}