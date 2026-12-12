import { EmbedBuilder } from 'discord.js';

export type SecurityAlertInput = {
  readonly feature: string;
  readonly targetId: string;
  readonly channelId: string;
  readonly messageId: string;
  readonly reason: string;
};

export function createSecurityAlertEmbed(
  input: SecurityAlertInput,
): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0xeab308)
    .setAuthor({ name: 'MALAIKAT BIRU COMMUNITY' })
    .setTitle('✦ Security Alert')
    .addFields(
      {
        name: 'Detection',
        value: input.feature,
        inline: true,
      },
      {
        name: 'Policy',
        value: 'Log only',
        inline: true,
      },
      {
        name: 'Member',
        value: `<@${input.targetId}>\n\`${input.targetId}\``,
      },
      {
        name: 'Channel',
        value: `<#${input.channelId}>`,
        inline: true,
      },
      {
        name: 'Message ID',
        value: input.messageId,
        inline: true,
      },
      {
        name: 'Reason',
        value: input.reason,
      },
    )
    .setFooter({
      text: 'Aoi • Moderation & Security System',
    })
    .setTimestamp();
}