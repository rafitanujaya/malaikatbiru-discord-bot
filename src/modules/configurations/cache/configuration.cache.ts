import type {
  GuildConfig,
  ModuleConfig,
} from '../../../infrastructure/database/schema/index.js';

export class ConfigurationCache {
  private readonly guilds = new Map<string, GuildConfig>();

  private readonly modules = new Map<
    string,
    Map<string, ModuleConfig>
  >();

  getGuild(guildId: string): GuildConfig | undefined {
    const config = this.guilds.get(guildId);

    return config ? structuredClone(config) : undefined;
  }

  setGuild(config: GuildConfig): void {
    this.guilds.set(
      config.guildId,
      structuredClone(config),
    );
  }

  getModule(
    guildId: string,
    moduleName: string,
  ): ModuleConfig | undefined {
    const config = this.modules
      .get(guildId)
      ?.get(moduleName);

    return config ? structuredClone(config) : undefined;
  }

  setModule(config: ModuleConfig): void {
    let guildModules = this.modules.get(config.guildId);

    if (!guildModules) {
      guildModules = new Map<string, ModuleConfig>();

      this.modules.set(
        config.guildId,
        guildModules,
      );
    }

    guildModules.set(
      config.moduleName,
      structuredClone(config),
    );
  }

  invalidateGuild(guildId: string): void {
    this.guilds.delete(guildId);
    this.modules.delete(guildId);
  }

  invalidateModule(
    guildId: string,
    moduleName: string,
  ): void {
    const guildModules = this.modules.get(guildId);

    if (!guildModules) {
      return;
    }

    guildModules.delete(moduleName);

    if (guildModules.size === 0) {
      this.modules.delete(guildId);
    }
  }

  clear(): void {
    this.guilds.clear();
    this.modules.clear();
  }
}