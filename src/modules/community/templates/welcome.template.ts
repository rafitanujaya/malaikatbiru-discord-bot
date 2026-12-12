import {
  EmbedBuilder,
  escapeMarkdown,
  type GuildMember,
  type MessageCreateOptions,
} from 'discord.js';

export interface WelcomeNavigationChannels {
  readonly rules: string;
  readonly announcement: string;
  readonly serverMaps: string;
  readonly selectRole: string;
}

export function createWelcomeMessage(
  member: GuildMember,
  channels: WelcomeNavigationChannels,
): MessageCreateOptions {
  const displayName = escapeMarkdown(member.displayName);

  const embed = new EmbedBuilder()
    .setColor(0x60a5fa)
    .setAuthor({
      name: 'MALAIKAT BIRU COMMUNITY',
    })
    .setTitle('✦ Welcome to our little world!')
    .setThumbnail(
      member.displayAvatarURL({
        size: 256,
      }),
    )
    .setDescription(
      [
        `Halo, **${displayName}**! Kenalin, aku Aoi. Senang banget bisa ketemu kamu di sini!`,
        '',
        'Mau cari teman bermain, berbagi pengalaman, kenalan dengan serikat lain, atau sekadar nongkrong bareng? Yuk, nikmati petualanganmu bersama kami!',
        '',
        '**✦ Mau mulai dari mana?**',
        '',
        `📜 <#${channels.rules}> — Kenali aturan main kita.`,
        `📢 <#${channels.announcement}> — Jangan sampai ketinggalan kabar terbaru.`,
        `🧭 <#${channels.serverMaps}> — Cari tahu ada apa aja di sini.`,
        `🎭 <#${channels.selectRole}> — Pilih role yang sesuai sama kamu.`,
        '',
        'Jangan sungkan buat nyapa teman-teman yang lain yaa!',
        '',
        '*Make yourself at home and enjoy your adventure! 💙*',
      ].join('\n'),
    )
    .setFooter({
      text: `Malaikat Biru • ${member.guild.memberCount} Members`,
    })
    .setTimestamp();

  return {
    content: `Yay, ada teman baru nih! <@${member.id}> 💙`,

    embeds: [embed],

    allowedMentions: {
      parse: [],
      users: [member.id],
    },
  };
}
