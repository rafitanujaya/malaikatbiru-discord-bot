import { env } from '../../../config/env.js';
import type { ConfigurationService } from '../../configurations/services/configuration.service.js';
import { AppError } from '../../../shared/errors/app.error.js';
import { TICKET_MODULE_NAME, TICKET_CATEGORIES } from '../constants/ticket.constants.js';
import {
  ticketConfigSchema,
  type TicketConfig,
} from '../schemas/ticket-config.schema.js';
import type { TicketConfigurationActor } from '../types/ticket.types.js';
import { resolveTicketStaffRoleIds } from '../utils/ticket-permission.utils.js';

export class TicketManagementService {
  constructor(private readonly configuration: ConfigurationService) {}

  isModuleEnabled(guildId: string): boolean {
    this.validateGuild(guildId);

    return this.configuration.isModuleEnabled(
      guildId,
      TICKET_MODULE_NAME,
    );
  }

  getConfig(guildId: string): TicketConfig {
    this.validateGuild(guildId);

    const moduleConfig = this.configuration.getModuleConfig(
      guildId,
      TICKET_MODULE_NAME,
    );

    const result = ticketConfigSchema.safeParse(moduleConfig.config);

    if (!result.success) {
      throw new AppError({
        code: 'TICKET_INVALID_CONFIG',
        category: 'INTERNAL',
        message: 'Invalid ticket module configuration',
        userMessage: 'Konfigurasi sistem tiket tidak valid.',
        cause: result.error,
      });
    }

    return result.data;
  }

  getActiveConfig(guildId: string): TicketConfig | undefined {
    if (
      guildId !== env.DISCORD_GUILD_ID ||
      !this.isModuleEnabled(guildId)
    ) {
      return undefined;
    }

    return this.getConfig(guildId);
  }

  requireActiveConfig(guildId: string): TicketConfig {
    this.validateGuild(guildId);

    const config = this.getActiveConfig(guildId);

    if (!config) {
      throw new AppError({
        code: 'TICKET_MODULE_DISABLED',
        category: 'CONFLICT',
        message: 'Ticket module is disabled',
        userMessage: 'Pusat Bantuan sedang tidak tersedia.',
      });
    }

    this.validateReadiness(config);

    return config;
  }

  isConfigured(guildId: string): boolean {
    const config = this.getConfig(guildId);

    return this.getConfigurationIssues(config).length === 0;
  }

  updateConfig(
    guildId: string,
    update: Partial<TicketConfig>,
    actor: TicketConfigurationActor,
  ): TicketConfig {
    const current = this.getConfig(guildId);

    const result = ticketConfigSchema.safeParse({
      ...current,
      ...update,
    });

    if (!result.success) {
      throw new AppError({
        code: 'TICKET_INVALID_CONFIG_UPDATE',
        category: 'VALIDATION',
        message: 'Invalid ticket configuration update',
        userMessage: 'Konfigurasi tiket yang diberikan tidak valid.',
        cause: result.error,
      });
    }

    if (this.isModuleEnabled(guildId)) {
      this.validateReadiness(result.data);
    }

    this.configuration.updateModuleConfig(
      guildId,
      TICKET_MODULE_NAME,
      { config: result.data },
      actor,
    );

    return result.data;
  }

  setModuleEnabled(
    guildId: string,
    enabled: boolean,
    actor: TicketConfigurationActor,
  ): void {
    const config = this.getConfig(guildId);

    if (enabled) {
      this.validateReadiness(config);
    }

    if (this.isModuleEnabled(guildId) === enabled) {
      return;
    }

    this.configuration.setModuleEnabled(
      guildId,
      TICKET_MODULE_NAME,
      enabled,
      actor,
    );
  }

  private getConfigurationIssues(config: TicketConfig): string[] {
    const issues: string[] = [];

    if (!config.panelChannelId) {
      issues.push('Support panel channel is missing');
    }

    if (!config.panelMessageId) {
      issues.push('Support panel message is missing');
    }

    if (!config.ticketCategoryId) {
      issues.push('Ticket channel category is missing');
    }

    if (!config.logChannelId) {
      issues.push('Ticket log channel is missing');
    }

    const enabledCategories = TICKET_CATEGORIES.filter(
      (category) => config.categories[category].enabled,
    );

    if (enabledCategories.length === 0) {
      issues.push('No ticket categories are enabled');
    }

    for (const category of enabledCategories) {
      const roleIds = resolveTicketStaffRoleIds(config, category);

      if (roleIds.length === 0) {
        issues.push(`Staff roles are missing for ${category}`);
      }
    }

    return issues;
  }

  private validateReadiness(config: TicketConfig): void {
    const issues = this.getConfigurationIssues(config);

    if (issues.length > 0) {
      throw new AppError({
        code: 'TICKET_CONFIG_INCOMPLETE',
        category: 'CONFLICT',
        message: issues.join('; '),
        userMessage:
          'Konfigurasi Pusat Bantuan belum lengkap. Hubungi administrator.',
      });
    }
  }

  private validateGuild(guildId: string): void {
    if (guildId !== env.DISCORD_GUILD_ID) {
      throw new AppError({
        code: 'TICKET_INVALID_GUILD',
        category: 'PERMISSION',
        message: 'Ticket module is unavailable in this guild',
        userMessage: 'Sistem tiket tidak tersedia di server ini.',
      });
    }
  }
}