export type UrlRiskLevel = 'clean' | 'suspicious' | 'malicious' | 'unknown';

export type UrlRiskSignal =
  | 'EMBEDDED_CREDENTIALS'
  | 'IP_ADDRESS_HOST'
  | 'PUNYCODE_HOST'
  | 'EXCESSIVE_SUBDOMAINS'
  | 'NON_STANDARD_PORT';

export type ParsedUrl = {
  readonly href: string;
  readonly protocol: 'http:' | 'https:';
  readonly hostname: string;
  readonly port: string;
  readonly hasCredentials: boolean;
};

export type UrlAnalysisResult = {
  readonly url: ParsedUrl;
  readonly riskLevel: UrlRiskLevel;
  readonly signals: readonly UrlRiskSignal[];
  readonly trusted: boolean;
};

export type UrlReputationResult = {
  readonly riskLevel: UrlRiskLevel;
  readonly provider: string;
  readonly checkedAt: Date;
};