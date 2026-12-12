
import type { GuildMember } from 'discord.js';

export function isHigherInHierarchy(
  actor: GuildMember,
  target: GuildMember,
): boolean {
  if (
    actor.guild.id !== target.guild.id ||
    actor.id === target.id
  ) {
    return false;
  }

  // Guild owner cannot be moderated.
  if (target.id === target.guild.ownerId) {
    return false;
  }

  // Guild owner bypasses member role hierarchy.
  if (actor.id === actor.guild.ownerId) {
    return true;
  }

  return (
    actor.roles.highest.comparePositionTo(
      target.roles.highest,
    ) > 0
  );
}
