import {
  ChannelType,
  DiscordAPIError,
  RESTJSONErrorCodes,
  type Guild,
  type Message,
  type TextChannel,
} from 'discord.js';

import { logger } from '../../../infrastructure/logger/logger.js';

import type { AppDatabase } from '../../../infrastructure/database/database.js';

import { AppError } from '../../../shared/errors/app.error.js';

import { serializeError } from '../../../shared/utils/error.utils.js';

import { KeyedLock } from '../../../shared/utils/keyed-lock.utils.js';

import { VoiceChannelStateRepository } from '../repositories/voice-channel-state.repository.js';

import type { VoiceConfig } from '../schemas/voice-config.schema.js';

import type {
  VoiceManagementService,
  VoiceConfigurationActor,
} from './voice-management.service.js';

import { createVoiceControlPanel } from '../templates/voice-control-panel.template.js';

import {
  validateVoiceCategory,
  validateVoiceTrigger,
  validateVoiceControlChannel,
} from '../utils/voice-channel-validation.utils.js';

export type VoiceSetupInput = {
  readonly triggerChannelId: string;
  readonly categoryId: string;
  readonly controlChannelId: string;
};

export class VoiceSetupService {
  private readonly logger = logger.child({
    module: 'voice',
    feature: 'setup',
  });

  private readonly repository: VoiceChannelStateRepository;

  private readonly setupLock = new KeyedLock();

  constructor(
    private readonly management: VoiceManagementService,
    db: AppDatabase,
  ) {
    this.repository = new VoiceChannelStateRepository(db);
  }

  async setup(
    guild: Guild,
    input: VoiceSetupInput,
    actor: VoiceConfigurationActor,
  ): Promise<VoiceConfig> {
    return this.setupLock.run(guild.id, async () => {
      const currentConfig = this.management.getConfig(guild.id);

      // Preserve the existing panel ID only when
      // the control channel remains unchanged.
      const nextConfig = this.management.previewConfig(guild.id, {
        ...input,

        controlMessageId:
          currentConfig.controlChannelId === input.controlChannelId
            ? currentConfig.controlMessageId
            : null,
      });

      // Prevent a temporary room from becoming a trigger.
      if (this.repository.findById(guild.id, input.triggerChannelId)) {
        throw new AppError({
          code: 'VOICE_SETUP_TEMPORARY_TRIGGER',
          category: 'VALIDATION',
          message: 'A temporary voice channel cannot be used as a trigger',
          userMessage: 'Please select a permanent voice channel as the trigger.',
        });
      }

      // Validate Discord resources.
      await validateVoiceCategory(guild, input.categoryId);

      await validateVoiceTrigger(guild, input.triggerChannelId);

      const controlChannel = await validateVoiceControlChannel(guild, input.controlChannelId);

      // Reuse the existing panel when possible.
      const existingPanel = await this.findExistingPanel(
        controlChannel,
        nextConfig.controlMessageId,
      );

      let panel: Message;

      if (existingPanel) {
        panel = await this.updatePanel(existingPanel);
      } else {
        panel = await this.publishPanel(controlChannel);
      }

      let savedConfig: VoiceConfig;

      try {
        // Persist configuration only after the panel is available.
        savedConfig = this.management.updateConfig(
          guild.id,
          {
            ...input,
            controlMessageId: panel.id,
          },
          actor,
        );
      } catch (error: unknown) {
        // Compensate newly published panels on persistence failure.
        if (!existingPanel) {
          await this.deletePanelSafely(panel);
        }

        throw error;
      }

      // Remove the previous panel after successful persistence.
      if (
        currentConfig.controlChannelId &&
        currentConfig.controlMessageId &&
        currentConfig.controlChannelId !== savedConfig.controlChannelId
      ) {
        await this.removePreviousPanel(
          guild,
          currentConfig.controlChannelId,
          currentConfig.controlMessageId,
        );
      }

      this.logger.info(
        {
          guildId: guild.id,
          triggerChannelId: savedConfig.triggerChannelId,
          categoryId: savedConfig.categoryId,
          controlChannelId: savedConfig.controlChannelId,
          controlMessageId: savedConfig.controlMessageId,
          reusedPanel: Boolean(existingPanel),
          actorId: actor.actorId,
          source: actor.source,
        },
        'Voice management setup completed',
      );

      return savedConfig;
    });
  }

  async enable(guild: Guild, actor: VoiceConfigurationActor): Promise<void> {
    await this.setupLock.run(guild.id, async () => {
      const config = this.management.getConfig(guild.id);

      if (
        !config.triggerChannelId ||
        !config.categoryId ||
        !config.controlChannelId ||
        !config.controlMessageId
      ) {
        throw new AppError({
          code: 'VOICE_SETUP_REQUIRED',
          category: 'VALIDATION',
          message: 'Voice management setup is incomplete',
          userMessage: 'Please run /voice setup before enabling voice management.',
        });
      }

      if (this.repository.findById(guild.id, config.triggerChannelId)) {
        throw new AppError({
          code: 'VOICE_SETUP_TEMPORARY_TRIGGER',
          category: 'VALIDATION',
          message: 'A temporary voice channel cannot be used as a trigger',
        });
      }

      await validateVoiceCategory(guild, config.categoryId);

      await validateVoiceTrigger(guild, config.triggerChannelId);

      const controlChannel = await validateVoiceControlChannel(guild, config.controlChannelId);

      const panel = await this.findExistingPanel(controlChannel, config.controlMessageId);

      if (!panel) {
        throw new AppError({
          code: 'VOICE_CONTROL_PANEL_NOT_FOUND',
          category: 'NOT_FOUND',
          message: 'Voice control panel is unavailable',
          userMessage: 'The control panel is missing. Please run /voice setup again.',
        });
      }

      this.management.setModuleEnabled(guild.id, true, actor);
    });
  }

  async disable(guild: Guild, actor: VoiceConfigurationActor): Promise<void> {
    await this.setupLock.run(guild.id, async () => {
      this.management.setModuleEnabled(guild.id, false, actor);
    });
  }

  private async findExistingPanel(
    channel: TextChannel,
    messageId: string | null,
  ): Promise<Message | undefined> {
    if (!messageId) {
      return undefined;
    }

    try {
      const message = await channel.messages.fetch({
        message: messageId,
        force: true,
      });

      if (message.author.id !== channel.client.user.id) {
        throw new AppError({
          code: 'VOICE_CONTROL_PANEL_OWNERSHIP_INVALID',
          category: 'PERMISSION',
          message: 'Configured control panel is not owned by Aoi',
        });
      }

      return message;
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) {
        return undefined;
      }

      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError({
        code: 'VOICE_CONTROL_PANEL_FETCH_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: 'Failed to retrieve voice control panel',
        cause: error,
      });
    }
  }

  private async publishPanel(channel: TextChannel): Promise<Message> {
    try {
      return await channel.send(createVoiceControlPanel());
    } catch (error: unknown) {
      throw new AppError({
        code: 'VOICE_CONTROL_PANEL_PUBLICATION_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: 'Failed to publish voice control panel',
        userMessage: 'Unable to publish the voice control panel.',
        cause: error,
      });
    }
  }

  private async updatePanel(message: Message): Promise<Message> {
    const panel = createVoiceControlPanel();

    try {
      return await message.edit({
        content: null,
        embeds: panel.embeds ?? [],
        components: panel.components ?? [],
        allowedMentions: {
          parse: [],
        },
      });
    } catch (error: unknown) {
      throw new AppError({
        code: 'VOICE_CONTROL_PANEL_UPDATE_FAILED',
        category: 'EXTERNAL_SERVICE',
        message: 'Failed to update voice control panel',
        cause: error,
      });
    }
  }

  private async removePreviousPanel(
    guild: Guild,
    channelId: string,
    messageId: string,
  ): Promise<void> {
    try {
      const channel = await guild.channels.fetch(channelId, {
        force: true,
      });

      if (channel?.type !== ChannelType.GuildText) {
        return;
      }

      const message = await this.findExistingPanel(channel, messageId);

      if (message) {
        await this.deletePanelSafely(message);
      }
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownChannel) {
        return;
      }

      this.logger.warn(
        {
          guildId: guild.id,
          channelId,
          messageId,
          error: serializeError(error),
        },
        'Failed to remove previous voice control panel',
      );
    }
  }

  private async deletePanelSafely(message: Message): Promise<void> {
    if (message.author.id !== message.client.user.id) {
      return;
    }

    try {
      await message.delete();
    } catch (error: unknown) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) {
        return;
      }

      this.logger.warn(
        {
          guildId: message.guildId,
          channelId: message.channelId,
          messageId: message.id,
          error: serializeError(error),
        },
        'Failed to delete voice control panel',
      );
    }
  }
}
