import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';

import { URL_ANALYSIS_LIMITS } from '../constants/url-analysis.constants.js';

export function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/u, '');
}

export function normalizeDomain(input: string): string | null {
  const normalized = normalizeHostname(input);

  if (!normalized || /[\s/:@?#\\[\]%]/u.test(normalized)) {
    return null;
  }

  const ascii = domainToASCII(normalized);

  if (
    !ascii ||
    ascii.length > URL_ANALYSIS_LIMITS.MAX_HOSTNAME_LENGTH ||
    isIP(ascii) !== 0
  ) {
    return null;
  }

  const labels = ascii.split('.');

  if (labels.length < 2) {
    return null;
  }

  const valid = labels.every((label) =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label),
  );

  return valid ? ascii : null;
}

export function matchesDomain(
  hostname: string,
  domain: string,
): boolean {
  const normalizedHostname = normalizeDomain(hostname);
  const normalizedDomain = normalizeDomain(domain);

  if (!normalizedHostname || !normalizedDomain) {
    return false;
  }

  return (
    normalizedHostname === normalizedDomain ||
    normalizedHostname.endsWith(`.${normalizedDomain}`)
  );
}

export function isTrustedDomain(
  hostname: string,
  allowedDomains: readonly string[],
): boolean {
  return allowedDomains.some((domain) =>
    matchesDomain(hostname, domain),
  );
}