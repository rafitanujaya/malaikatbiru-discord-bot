import {
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';

import {
  TICKET_COMPONENT_IDS,
  TICKET_LIMITS,
} from '../constants/ticket.constants.js';
import type { TicketCreationSession } from '../types/ticket.types.js';
import { createTicketModalId } from '../utils/ticket-component.utils.js';

export function createTicketModal(
  session: TicketCreationSession,
): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(createTicketModalId(session.category))
    .setTitle('Buat Tiket Bantuan');

  const subject = new TextInputBuilder()
    .setCustomId(TICKET_COMPONENT_IDS.SUBJECT_INPUT)
    .setLabel('Judul')
    .setPlaceholder('Tuliskan judul singkat permasalahanmu')
    .setStyle(TextInputStyle.Short)
    .setMinLength(TICKET_LIMITS.MIN_SUBJECT_LENGTH)
    .setMaxLength(TICKET_LIMITS.MAX_SUBJECT_LENGTH)
    .setRequired(true);

  const description = new TextInputBuilder()
    .setCustomId(TICKET_COMPONENT_IDS.DESCRIPTION_INPUT)
    .setLabel('Deskripsi')
    .setPlaceholder('Jelaskan permasalahanmu secara lengkap')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(TICKET_LIMITS.MIN_DESCRIPTION_LENGTH)
    .setMaxLength(TICKET_LIMITS.MAX_DESCRIPTION_LENGTH)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(subject),
    new ActionRowBuilder<TextInputBuilder>().addComponents(description),
  );

  return modal;
}