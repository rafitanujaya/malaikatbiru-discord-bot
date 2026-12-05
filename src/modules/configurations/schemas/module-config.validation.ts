import { z } from 'zod';

export const moduleNameSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9-]*$/);

export const moduleSettingsSchema = z.record(z.string(), z.json());

export const moduleConfigUpdateSchema = z
  .object({
    enabled: z.boolean().optional(),
    config: moduleSettingsSchema.optional(),
  })
  .strict()
  .refine((data) => data.enabled !== undefined || data.config !== undefined, {
    message: 'At least one configuration field is required',
  });

export type ModuleConfigUpdateInput = z.infer<typeof moduleConfigUpdateSchema>;
