import type { PermissionResolvable } from 'discord.js';

export interface PermissionRequirements {
  member?: PermissionResolvable;
  bot?: PermissionResolvable;
}
