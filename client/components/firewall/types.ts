export type FirewallAction = "allow" | "deny" | "challenge" | "log" | "rate_limit";

export type FirewallTab =
  | "overview"
  | "rules"
  | "audit"
  | "bots"
  | "integrity"
  | "traffic"
  | "persistent";

export type WindowOption = "1h" | "24h" | "7d" | "30d";

export interface FirewallRule {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  action: FirewallAction;
  conditionField: "path" | "ip" | "country" | "user_agent" | "method" | "query";
  operator: "eq" | "neq" | "contains" | "starts_with";
  value: string;
  rateLimitMax: number;
  rateLimitWindowSec: number;
}

export interface FirewallIpEntry {
  id: string;
  ipOrCidr: string;
  action: "deny" | "bypass";
  notes?: string;
  createdAt?: string;
}

export interface FirewallConfigDoc {
  _id?: string;
  projectId: string;
  firewallEnabled: boolean;
  attackModeEnabled: boolean;
  systemMitigationsEnabled: boolean;
  aiBotsMode?: "allow" | "log" | "block";
  botProtectionMode: "off" | "log" | "challenge" | "block";
  rules: FirewallRule[];
  ipBlocks: FirewallIpEntry[];
  sdkVerification?: {
    verified: boolean;
    lastVerifiedAt?: string | null;
    lastCommitSha?: string | null;
    filePath?: string | null;
    reason?: string | null;
  };
  vercelSync?: {
    synced: boolean;
    lastSyncedAt: string | null;
    error: string | null;
  };
}

export interface FirewallAuditEntry {
  _id: string;
  actor: string;
  actionType: string;
  summary: string;
  details?: any;
  createdAt: string;
}

export interface FirewallCapabilities {
  hasVercel: boolean;
  vercelProjectId: string | null;
  frontendPlatform: string | null;
  backendPlatform: string | null;
  trackingId: string | null;
  rumWriteKey: string | null;
  liveUrl: string | null;
  liveUrls: string[];
}

export interface FirewallBundle {
  source: "firewall_events" | "spans-traffic" | "unavailable";
  totalsByAction: {
    allow: number;
    deny: number;
    challenge: number;
    log: number;
    rate_limit: number;
  };
  timeseries: Array<{
    timestamp: number;
    label: string;
    allow: number;
    deny: number;
    challenge: number;
    log: number;
    rate_limit: number;
  }>;
  botBreakdown: Array<{
    category: string;
    count: number;
    mitigated: number;
  }>;
  topPaths: Array<{
    path: string;
    requests: number;
    allowed: number;
    blocked: number;
  }>;
  topCountries: Array<{
    country: string;
    requests: number;
    blocked: number;
  }>;
  topRules: Array<{
    ruleId: string;
    ruleName: string;
    action: string;
    hits: number;
  }>;
  topIpDigests?: Array<{
    digest: string;
    country: string;
    requests: number;
    blocked: number;
  }>;
  topUserAgents?: Array<{
    userAgent: string;
    botCategory: string;
    requests: number;
    blocked: number;
  }>;
  recentEvents: Array<{
    timestamp: string | number;
    action: string;
    ruleId: string;
    ruleName: string;
    method: string;
    path: string;
    statusCode: number;
    country: string;
    botCategory: string;
    userAgent: string;
    reason: string;
  }>;
  _noData?: boolean;
}

export interface PageIntegrityResult {
  scanned: boolean;
  reason?: string;
  targetUrl: string | null;
  statusCode?: number;
  scannedAt?: string;
  score: number | null;
  headers: {
    contentSecurityPolicy?: string | null;
    contentSecurityPolicyReportOnly?: string | null;
    strictTransportSecurity?: string | null;
    xFrameOptions?: string | null;
    xContentTypeOptions?: string | null;
    referrerPolicy?: string | null;
    permissionsPolicy?: string | null;
  };
  summary?: {
    totalScripts: number;
    firstPartyScripts: number;
    thirdPartyScripts: number;
    inlineScripts: number;
    thirdPartyWithSri: number;
  };
  scripts: Array<{
    kind: string;
    src: string;
    origin: string;
    hasSri: boolean;
    crossOrigin: string | null;
    type: string;
  }>;
}

export interface FirewallStackAnalysis {
  suitability: "suitable" | "partial" | "unsuitable";
  canAutoPr: boolean;
  alreadyConfigured: boolean;
  recommendedStrategy: string;
  baseBranch?: string;
  detectedFrameworks: string[];
  nonJsStacks: string[];
  stackSummary: string;
  explanation: string;
  recommendedSteps: string[];
  warnings: string[];
  aiPowered: boolean;
  targets: {
    packageJsonPath: string | null;
    targetFilePath: string | null;
    expressEntryPath: string | null;
    nextTargetFile: string | null;
  };
}

export interface FirewallVerificationResult {
  overallStatus:
    | "verified"
    | "active_awaiting_telemetry"
    | "pending_deploy"
    | "pending_merge"
    | "not_configured"
    | "unsuitable";
  summary: string;
  nextStep: string;
  checkedAt: string;
  checks: {
    repository: {
      verified: boolean;
      dependencyInstalled: boolean;
      filePath: string | null;
      openPr: { number: number; title: string; url: string } | null;
      stackSummary: string | null;
    };
    runtime: {
      verified: boolean;
      detectedUrl: string | null;
      probedUrls: Array<{
        url: string;
        status: number;
        latencyMs: number;
        firewallHeader: string | null;
        verified: boolean;
        error?: string;
      }>;
    };
    telemetry: {
      verified: boolean;
      source: string;
      totalEvents24h: number;
      totalsByAction: {
        allow: number;
        deny: number;
        challenge: number;
        log: number;
        rate_limit: number;
      };
    };
  };
  analysis?: FirewallStackAnalysis | null;
}
