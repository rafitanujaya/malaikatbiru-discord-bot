import { env } from '../../config/env.js';
import type { ApplicationServices } from '../../core/types/application.types.js';
import type { BotModule } from '../../core/types/module.types.js';
import { KeyedLock } from '../../shared/utils/keyed-lock.utils.js';
import { createTicketCommand } from './commands/ticket.command.js';
import { createTicketActionHandler } from './components/ticket-action.component.js';
import { createTicketCategorySelectHandler } from './components/ticket-category-select.component.js';
import { createTicketModalHandler } from './components/ticket-create-modal.component.js';
import {
  TICKET_CATEGORIES,
  TICKET_COMPONENT_IDS,
  TICKET_MODULE_NAME,
} from './constants/ticket.constants.js';
import { TicketActionService } from './services/ticket-action.service.js';
import { TicketCleanupService } from './services/ticket-cleanup.service.js';
import { TicketCreationService } from './services/ticket-creation.service.js';
import { TicketLogService } from './services/ticket-log.service.js';
import { TicketManagementService } from './services/ticket-management.service.js';
import { TicketPanelService } from './services/ticket-panel.service.js';
import { TicketPersistenceService } from './services/ticket-persistence.service.js';
import { TicketSessionService } from './services/ticket-session.service.js';
import { createTicketModalId } from './utils/ticket-component.utils.js';

const TICKET_CLEANUP_INTERVAL_MS = 60_000;

export function createTicketModule(services: ApplicationServices): BotModule {
  const lock = new KeyedLock();

  const management = new TicketManagementService(services.configuration);
  const persistence = new TicketPersistenceService(services.database);
  const sessions = new TicketSessionService();
  const panels = new TicketPanelService();
  const logs = new TicketLogService();

  const cleanup = new TicketCleanupService(services.database, lock);

  const creation = new TicketCreationService(
    services.database,
    management,
    persistence,
    lock,
  );

  const actions = new TicketActionService(
    services.database,
    management,
    persistence,
    logs,
    cleanup,
    lock,
  );

  const categorySelectHandler = createTicketCategorySelectHandler(
    management,
    sessions,
  );

  const modalHandler = createTicketModalHandler(
    management,
    sessions,
    creation,
    logs,
  );

  const actionHandler = createTicketActionHandler(
    management,
    persistence,
    actions,
  );

  return {
    name: TICKET_MODULE_NAME,
    configurable: true,

    register(context) {
      context.registerCommand(createTicketCommand(management, panels, lock));

      context.registerComponent({
        customId: TICKET_COMPONENT_IDS.CATEGORY_SELECT,
        type: 'select',

        async execute(interaction) {
          if (!interaction.isStringSelectMenu()) {
            return;
          }

          await categorySelectHandler(interaction);
        },
      });

      // Register static modal IDs for every ticket category.
      for (const category of TICKET_CATEGORIES) {
        context.registerComponent({
          customId: createTicketModalId(category),
          type: 'modal',

          async execute(interaction) {
            await modalHandler(interaction);
          },
        });
      }

      const buttonIds = [
        TICKET_COMPONENT_IDS.CLAIM_BUTTON,
        TICKET_COMPONENT_IDS.UNCLAIM_BUTTON,
        TICKET_COMPONENT_IDS.CLOSE_BUTTON,
        TICKET_COMPONENT_IDS.CONFIRM_CLOSE_BUTTON,
        TICKET_COMPONENT_IDS.CANCEL_CLOSE_BUTTON,
      ];

      for (const customId of buttonIds) {
        context.registerComponent({
          customId,
          type: 'button',

          async execute(interaction) {
            await actionHandler(interaction);
          },
        });
      }

      services.scheduler.register({
        name: 'ticket:cleanup',
        intervalMs: TICKET_CLEANUP_INTERVAL_MS,
        runOnStart: true,

        async execute() {
          sessions.prune();

          const guild = await services.client.guilds.fetch(env.DISCORD_GUILD_ID);

          await cleanup.cleanup(guild);
        },
      });

      services.lifecycle.registerShutdownHook('ticket:session-cleanup', () => {
        sessions.clear();
      });
    },
  };
}