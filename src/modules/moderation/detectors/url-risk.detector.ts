import { isIP } from 'node:net';

import { URL_ANALYSIS_LIMITS } from '../constants/url-analysis.constants.js';
import type {
  ParsedUrl,
  UrlAnalysisResult,
  UrlRiskSignal,
} from '../types/url-analysis.types.js';
import { isTrustedDomain } from '../utils/domain.utils.js';

export class UrlRiskDetector {
  analyze(
    url: ParsedUrl,
    allowedDomains: readonly string[] = [],
  ): UrlAnalysisResult {
    const signals: UrlRiskSignal[] = [];
    const hostname = url.hostname;
    const ipHostname = hostname.replace(/^\[|\]$/gu, '');
    const trusted = isTrustedDomain(hostname, allowedDomains);

    if (url.hasCredentials) {
      signals.push('EMBEDDED_CREDENTIALS');
    }

    if (isIP(ipHostname) !== 0) {
      signals.push('IP_ADDRESS_HOST');
    }

    const labels = hostname.split('.');

    if (labels.some((label) => label.startsWith('xn--'))) {
      signals.push('PUNYCODE_HOST');
    }

    if (labels.length > URL_ANALYSIS_LIMITS.MAX_HOSTNAME_LABELS) {
      signals.push('EXCESSIVE_SUBDOMAINS');
    }

    if (url.port) {
      signals.push('NON_STANDARD_PORT');
    }

    return {
      url,
      trusted,
      signals,
      riskLevel: signals.length > 0 ? 'suspicious' : 'unknown',
    };
  }
}