import { EmbedBuilder, escapeMarkdown, type GuildMember } from 'discord.js';

export function createUserInfoEmbed(member: GuildMember): EmbedBuilder {
  const user = member.user;

  const createdTimestamp = Math.floor(user.createdTimestamp / 1000);

  const joinedTimestamp = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;

  const roles = member.roles.cache
    .filter((role) => role.id !== member.guild.id)
    .sort((a, b) => b.comparePositionTo(a));

  const visibleRoles = [...roles.values()].slice(0, 15).map((role) => `<@&${role.id}>`);

  const remainingRoles = roles.size - visibleRoles.length;

  const rolesDisplay = visibleRoles.length
    ? [visibleRoles.join(' '), remainingRoles > 0 ? `\n+${remainingRoles} more roles` : ''].join('')
    : 'No additional roles';

  return new EmbedBuilder()
    .setColor(0x60a5fa)

    .setAuthor({
      name: 'MALAIKAT BIRU COMMUNITY',
    })

    .setTitle('✦ Adventurer Profile')

    .setThumbnail(
      member.displayAvatarURL({
        size: 256,
      }),
    )

    .setDescription(
      [`**${escapeMarkdown(member.displayName)}**`, `@${escapeMarkdown(user.username)}`].join('\n'),
    )

    .addFields(
      {
        name: 'Account Created',
        value: [`<t:${createdTimestamp}:D>`, `<t:${createdTimestamp}:R>`].join('\n'),
        inline: true,
      },
      {
        name: 'Joined Server',
        value: joinedTimestamp
          ? [`<t:${joinedTimestamp}:D>`, `<t:${joinedTimestamp}:R>`].join('\n')
          : 'Unknown',
        inline: true,
      },
      {
        name: 'Community Roles',
        value: rolesDisplay,
        inline: false,
      },
    )

    .setFooter({
      text: `User ID: ${user.id}`,
    });
}
