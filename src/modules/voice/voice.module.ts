
import type { BotModule } from '../../core/types/module.types.js';

import type { ApplicationServices } from '../../core/types/application.types.js';

import { KeyedLock } from '../../shared/utils/keyed-lock.utils.js';

import { createVoiceCommand } from './commands/voice.command.js';

import { createVoiceStateUpdateEvent } from './events/voice-state-update.event.js';

import { createVoiceButtonComponents } from './components/voice-buttons.component.js';

import { createVoiceModalComponents } from './components/voice-modals.component.js';

import { createVoiceTransferComponent } from './components/voice-transfer.component.js';

import {
  VoiceManagementService,
  VOICE_MODULE_NAME,
} from './services/voice-management.service.js';

import { TemporaryVoiceChannelService } from './services/temporary-voice-channel.service.js';

import { VoiceOwnershipService } from './services/voice-ownership.service.js';

import { VoiceCleanupService } from './services/voice-cleanup.service.js';

import { VoiceControlService } from './services/voice-control.service.js';

import { VoiceInteractionSessionService } from './services/voice-interaction-session.service.js';

import { VoiceSetupService } from './services/voice-setup.service.js';

const VOICE_RECOVERY_INTERVAL_MS = 60 * 1000;

export function createVoiceModule(
  services: ApplicationServices,
): BotModule {
  // Shared concurrency control.
  const voiceChannelLock = new KeyedLock();

  // Configuration management.
  const voiceManagementService =
    new VoiceManagementService(
      services.configuration,
    );

  // Temporary channel management.
  const temporaryVoiceChannelService =
    new TemporaryVoiceChannelService(
      voiceManagementService,
      services.database,
      voiceChannelLock,
    );

  // Voice ownership management.
  const voiceOwnershipService =
    new VoiceOwnershipService(
      voiceManagementService,
      services.database,
      voiceChannelLock,
    );

  // Voice channel cleanup and recovery.
  const voiceCleanupService =
    new VoiceCleanupService(
      services.client,
      voiceManagementService,
      services.database,
      voiceChannelLock,
      services.tracker,
    );

  // Voice room controls.
  const voiceControlService =
    new VoiceControlService(
      voiceOwnershipService,
      services.database,
      voiceChannelLock,
    );

  // Temporary interaction sessions.
  const voiceInteractionSessionService =
    new VoiceInteractionSessionService();

  // Voice setup and panel publication.
  const voiceSetupService =
    new VoiceSetupService(
      voiceManagementService,
      services.database,
    );

  return {
    name: VOICE_MODULE_NAME,

    configurable: true,

    register(context) {
      // Administrative commands.
      context.registerCommand(
        createVoiceCommand(
          voiceManagementService,
          voiceSetupService,
          temporaryVoiceChannelService,
        ),
      );

      // Voice management events.
      context.registerEvent(
        createVoiceStateUpdateEvent(
          temporaryVoiceChannelService,
          voiceOwnershipService,
          voiceCleanupService,
        ),
      );

      // Voice button components.
      const buttonComponents =
        createVoiceButtonComponents(
          voiceManagementService,
          voiceControlService,
          voiceOwnershipService,
          voiceInteractionSessionService,
        );

      for (const component of buttonComponents) {
        context.registerComponent(component);
      }

      // Voice modal components.
      const modalComponents =
        createVoiceModalComponents(
          voiceControlService,
          voiceInteractionSessionService,
        );

      for (const component of modalComponents) {
        context.registerComponent(component);
      }

      // Voice ownership transfer component.
      context.registerComponent(
        createVoiceTransferComponent(
          voiceOwnershipService,
          voiceInteractionSessionService,
        ),
      );

      // Voice recovery and session maintenance.
      services.scheduler.register({
        name: 'voice:channel-recovery',

        intervalMs: VOICE_RECOVERY_INTERVAL_MS,

        runOnStart: true,

        async execute() {
          voiceInteractionSessionService.pruneExpired();

          await voiceCleanupService.recover();
        },
      });

      // Voice cleanup lifecycle.
      services.lifecycle.registerShutdownHook(
        'voice:channel-cleanup',
        () => {
          voiceCleanupService.stop();
        },
      );

      // Interaction session lifecycle.
      services.lifecycle.registerShutdownHook(
        'voice:interaction-sessions',
        () => {
          voiceInteractionSessionService.stop();
        },
      );
    },
  };
}
