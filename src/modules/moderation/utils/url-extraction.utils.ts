import { URL_ANALYSIS_LIMITS } from '../constants/url-analysis.constants.js';
import type { ParsedUrl } from '../types/url-analysis.types.js';
import { normalizeHostname } from './domain.utils.js';

const URL_PATTERN = /https?:\/\/[^\s<>"`]+/giu;

function trimUrlBoundary(value: string): string {
  let result = value.replace(/[.,!?;]+$/u, '');

  while (result.endsWith(')')) {
    const opening = result.match(/\(/gu)?.length ?? 0;
    const closing = result.match(/\)/gu)?.length ?? 0;

    if (closing <= opening) {
      break;
    }

    result = result.slice(0, -1);
  }

  return result;
}

export function parseHttpUrl(input: string): ParsedUrl | null {
  if (input.length > URL_ANALYSIS_LIMITS.MAX_URL_LENGTH) {
    return null;
  }

  try {
    const url = new URL(input);

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    const hostname = normalizeHostname(url.hostname);

    if (!hostname) {
      return null;
    }

    return {
      href: url.href,
      protocol: url.protocol,
      hostname,
      port: url.port,
      hasCredentials: Boolean(url.username || url.password),
    };
  } catch {
    return null;
  }
}

export function extractHttpUrls(content: string): ParsedUrl[] {
  const urls = new Map<string, ParsedUrl>();
  let inspectedCount = 0;

  for (const match of content.matchAll(URL_PATTERN)) {
    inspectedCount++;

    const candidate = trimUrlBoundary(match[0]);
    const parsed = parseHttpUrl(candidate);

    if (parsed) {
      urls.set(parsed.href, parsed);
    }

    if (inspectedCount >= URL_ANALYSIS_LIMITS.MAX_URLS_PER_MESSAGE) {
      break;
    }
  }

  return [...urls.values()];
}