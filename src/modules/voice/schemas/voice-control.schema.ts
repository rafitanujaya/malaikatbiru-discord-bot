import { z } from 'zod';

export const voiceRoomNameSchema = z.string().trim().min(1).max(100);

export const voiceRoomLimitSchema = z.number().int().min(0).max(99);

export type VoiceRoomName = z.infer<typeof voiceRoomNameSchema>;

export type VoiceRoomLimit = z.infer<typeof voiceRoomLimitSchema>;
