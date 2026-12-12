import {
  ActionRowBuilder,
  EmbedBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';

import {
  TICKET_CATEGORIES,
  TICKET_COMPONENT_IDS,
} from '../constants/ticket.constants.js';
import {
  TICKET_BRANDING,
  TICKET_CATEGORY_DISPLAY,
} from '../constants/ticket-display.constants.js';
import type { TicketConfig } from '../schemas/ticket-config.schema.js';

export function createTicketPanel(config: TicketConfig) {
  const categories = TICKET_CATEGORIES.filter(
    (category) => config.categories[category].enabled,
  );

  const embed = new EmbedBuilder()
    .setColor(TICKET_BRANDING.PRIMARY_COLOR)
    .setAuthor({ name: TICKET_BRANDING.AUTHOR })
    .setTitle(TICKET_BRANDING.PANEL_TITLE)
    .setDescription(
      [
        'Selamat datang di **Pusat Bantuan Malaikat Biru!**',
        '',
        'Apabila kamu membutuhkan bantuan, mengalami kendala, atau ingin menyampaikan laporan, tim kami siap membantu melalui sistem tiket.',
        '',
        'Silakan pilih kategori bantuan yang sesuai dengan kebutuhanmu.',
      ].join('\n'),
    )
    .addFields(
      ...categories.map((category) => {
        const display = TICKET_CATEGORY_DISPLAY[category];

        return {
          name: `${display.emoji} ${display.label}`,
          value: display.description,
        };
      }),
      {
        name: 'Informasi Penting',
        value: [
          '• Jelaskan permasalahan secara jelas dan lengkap.',
          '• Hindari membuat tiket berulang untuk masalah yang sama.',
          '• Jangan membagikan kata sandi atau informasi sensitif.',
          '• Mohon bersabar hingga tim kami merespons.',
        ].join('\n'),
      },
    )
    .setFooter({ text: TICKET_BRANDING.FOOTER });

  const components: ActionRowBuilder<StringSelectMenuBuilder>[] = [];

  if (categories.length > 0) {
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId(TICKET_COMPONENT_IDS.CATEGORY_SELECT)
      .setPlaceholder('Pilih kategori bantuan...')
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(
        categories.map((category) => {
          const display = TICKET_CATEGORY_DISPLAY[category];

          return {
            label: display.label,
            description: display.shortDescription,
            value: category,
            emoji: display.emoji,
          };
        }),
      );

    components.push(
      new ActionRowBuilder<StringSelectMenuBuilder>()
        .addComponents(selectMenu),
    );
  }

  return {
    embeds: [embed],
    components,
    allowedMentions: { parse: [] as [] },
  };
}