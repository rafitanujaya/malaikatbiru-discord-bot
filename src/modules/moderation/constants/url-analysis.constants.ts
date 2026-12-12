export const URL_ANALYSIS_LIMITS = {
  MAX_URLS_PER_MESSAGE: 10,
  MAX_URL_LENGTH: 4096,
  MAX_HOSTNAME_LENGTH: 253,
  MAX_HOSTNAME_LABELS: 6,
} as const;

export const URL_RISK_SIGNAL_LABELS = {
  EMBEDDED_CREDENTIALS: 'URL contains embedded credentials',
  IP_ADDRESS_HOST: 'URL uses an IP address as its hostname',
  PUNYCODE_HOST: 'URL contains an internationalized hostname',
  EXCESSIVE_SUBDOMAINS: 'URL contains an unusually deep hostname',
  NON_STANDARD_PORT: 'URL uses a non-standard network port',
} as const;