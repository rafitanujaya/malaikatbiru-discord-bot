export const VOICE_COMPONENT_IDS = {
  button: {
    rename: 'voice:rename',
    limit: 'voice:limit',
    lock: 'voice:lock',
    unlock: 'voice:unlock',
    claim: 'voice:claim',
    transfer: 'voice:transfer',
  },

  modal: {
    rename: 'voice:modal:rename',
    limit: 'voice:modal:limit',
  },

  select: {
    transfer: 'voice:select:transfer',
  },

  input: {
    name: 'voice:input:name',
    limit: 'voice:input:limit',
  },
} as const;
