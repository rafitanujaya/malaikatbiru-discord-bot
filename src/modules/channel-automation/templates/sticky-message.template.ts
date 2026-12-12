import { EmbedBuilder, type MessageCreateOptions } from 'discord.js';

export function createStickyMessage(content: string): MessageCreateOptions {
  const embed = new EmbedBuilder()
    .setColor(0x60a5fa)
    .setAuthor({
      name: 'MALAIKAT BIRU COMMUNITY',
    })
    .setDescription(content)
    .setFooter({
      text: 'Pinned reminder by Aoi',
    });

  return {
    embeds: [embed],

    allowedMentions: {
      parse: [],
    },
  };
}
