const MAX_THREAD_NAME_LENGTH = 100;

function normalizeName(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function truncateName(value: string): string {
  let result = '';

  for (const character of value) {
    if (result.length + character.length > MAX_THREAD_NAME_LENGTH) {
      break;
    }

    result += character;
  }

  return result.trim();
}

export function createThreadName(content: string, displayName: string): string {
  const caption = normalizeName(content);

  if (caption.length > 0) {
    return truncateName(caption);
  }

  const author = normalizeName(displayName);

  const fallback = author ? `${author}'s Post` : 'Adventurer Post';

  return truncateName(fallback);
}
