const MAX_CHANNEL_NAME_LENGTH = 100;

export function createVoiceChannelName(template: string, displayName: string): string {
  const variables: Record<string, string> = {
    username: displayName,
  };

  const rendered = template
    .replace(/\{([a-zA-Z]+)\}/g, (match, key: string) =>
      Object.hasOwn(variables, key) ? (variables[key] ?? match) : match,
    )
    .replace(/\s+/gu, ' ')
    .trim();

  let result = '';

  for (const character of rendered) {
    if (result.length + character.length > MAX_CHANNEL_NAME_LENGTH) {
      break;
    }

    result += character;
  }

  return result.trim() || 'Adventurer Room';
}
