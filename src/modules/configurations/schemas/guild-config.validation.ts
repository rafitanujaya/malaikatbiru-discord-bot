import { z } from 'zod';

export const guildIdSchema = z.string().regex(/^\d{17,20}$/);

export const localeSchema = z.enum(['en-US', 'id-ID']);

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (timezone) => {
      try {
        new Intl.DateTimeFormat('en-US', {
          timeZone: timezone,
        });

        return true;
      } catch {
        return false;
      }
    },
    {
      message: 'Invalid timezone',
    },
  );

export const guildConfigUpdateSchema = z
  .object({
    locale: localeSchema.optional(),
    timezone: timezoneSchema.optional(),
  })
  .strict()
  .refine((data) => data.locale !== undefined || data.timezone !== undefined, {
    message: 'At least one configuration field is required',
  });

export type GuildConfigUpdateInput = z.infer<typeof guildConfigUpdateSchema>;
