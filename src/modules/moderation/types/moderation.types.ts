
import type {
  ModerationAction,
  ModerationSource,
} from '../schemas/moderation-action.schema.js';

type ModerationActionContext = {
  readonly guildId: string;

  readonly targetId: string;

  readonly moderatorId: string | null;

  readonly source: ModerationSource;

  readonly reason: string;

  readonly relatedCaseId?: number;
};

export type ModerationActionInput =
  ModerationActionContext &
    (
      | {
          readonly action: 'timeout';

          readonly durationMs: number;
        }
      | {
          readonly action: Exclude<
            ModerationAction,
            'timeout'
          >;

          readonly durationMs?: never;
        }
    );

export type ModerationConfigurationActor = {
  readonly actorId: string | null;

  readonly source:
    | 'discord'
    | 'internal'
    | 'system';
};

export type ManualModerationInput = {
  readonly actorId: string;

  readonly targetId: string;

  readonly reason: string;

  readonly relatedCaseId?: number;
} & (
  | {
      readonly action: 'timeout';

      readonly durationMs: number;
    }
  | {
      readonly action: Exclude<
        ModerationAction,
        'timeout'
      >;

      readonly durationMs?: never;
    }
);

export type AutomaticModerationInput = {
  readonly targetId: string;
  readonly channelId: string;
  readonly parentChannelId?: string;
  readonly feature: 'antiSpam' | 'antiPhishing';
  readonly reason: string;
};