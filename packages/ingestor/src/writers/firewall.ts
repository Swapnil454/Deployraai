import crypto from 'node:crypto';
import { clickhouse } from '../clickhouse.js';
import { normalizeRoutePath } from './web-vitals.js';

export type FirewallActionType = 'allow' | 'deny' | 'challenge' | 'log' | 'rate_limit';

export interface FirewallEventRecord {
  project_id: string;
  action: FirewallActionType;
  rule_id: string;
  rule_name: string;
  method: string;
  path: string;
  status_code: number;
  country: string;
  ip_hash: string;
  bot_category: string;
  user_agent: string;
  reason: string;
  timestamp: number;
}

const VALID_ACTIONS = new Set(['allow', 'deny', 'challenge', 'log', 'rate_limit']);

function cleanStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const cleaned = val.replace(/[\u0000-\u001F\u007F<>`"'\\]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function hashIpWithProject(ip: string, projectId: string): string {
  const safeIp = String(ip || '0.0.0.0').trim().slice(0, 64);
  return crypto.createHash('sha256').update(`${projectId}:${safeIp}`).digest('hex').slice(0, 16);
}

export function sanitizeFirewallEvent(
  raw: any,
  projectId: string,
  reqCountry: string,
  reqUa: string
): FirewallEventRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const action = String(raw.action || 'allow').toLowerCase() as FirewallActionType;
  if (!VALID_ACTIONS.has(action)) return null;

  const statusNum = Number(raw.statusCode || 200);
  const statusCode = Number.isFinite(statusNum) && statusNum >= 100 && statusNum <= 599 ? Math.round(statusNum) : 200;

  const tsNum = Number(raw.ts);
  const now = Date.now();
  const timestamp =
    Number.isFinite(tsNum) && tsNum > now - 7 * 86400_000 && tsNum < now + 60_000
      ? Math.round(tsNum)
      : now;

  const rawCountry = cleanStr(raw.country, 8) || reqCountry || 'Unknown';
  const rawUa = cleanStr(raw.userAgent || reqUa, 96, 'unknown');

  return {
    project_id: cleanStr(projectId, 64),
    action,
    rule_id: cleanStr(raw.ruleId, 64, 'default'),
    rule_name: cleanStr(raw.ruleName, 64, 'Default'),
    method: cleanStr(String(raw.method || 'GET').toUpperCase(), 12, 'GET'),
    path: normalizeRoutePath(raw.path || '/'),
    status_code: statusCode,
    country: rawCountry,
    ip_hash: hashIpWithProject(String(raw.ip || '0.0.0.0'), projectId),
    bot_category: cleanStr(raw.botCategory, 24, 'unknown'),
    user_agent: rawUa,
    reason: cleanStr(raw.reason, 64, 'clean'),
    timestamp,
  };
}

class FirewallWriter {
  private buffer: FirewallEventRecord[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private readonly BATCH_SIZE = 1000;
  private readonly MAX_BUFFER = 30000;
  private readonly FLUSH_INTERVAL_MS = 2500;
  private isFlushing = false;
  private retryCount = 0;

  write(records: FirewallEventRecord[]): void {
    if (!records || records.length === 0) return;

    if (this.buffer.length >= this.MAX_BUFFER) {
      console.warn('[FirewallWriter] Load shedding: Buffer exceeded 30,000 events, dropping incoming batch.');
      return;
    }

    this.buffer.push(...records);

    if (this.buffer.length >= this.BATCH_SIZE) {
      this.flush().catch((err) => console.error('[FirewallWriter] Unhandled flush error:', err));
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(
        () => this.flush().catch((err) => console.error('[FirewallWriter] Timer flush error:', err)),
        this.FLUSH_INTERVAL_MS
      );
    }
  }

  private async flush(): Promise<void> {
    if (this.isFlushing) return;
    this.isFlushing = true;

    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    try {
      while (this.buffer.length > 0) {
        const batch = this.buffer.splice(0, this.BATCH_SIZE);
        if (batch.length === 0) break;

        try {
          await clickhouse.insert({
            table: 'firewall_events',
            values: batch,
            format: 'JSONEachRow',
          });
          this.retryCount = 0;
        } catch (err: any) {
          this.retryCount++;
          console.warn(
            `[FirewallWriter] ClickHouse insert failed (attempt ${this.retryCount}):`,
            err?.message || err
          );
          if (this.retryCount <= 3 && this.buffer.length < this.MAX_BUFFER) {
            this.buffer.unshift(...batch);
            this.buffer.splice(this.MAX_BUFFER);
          } else {
            this.retryCount = 0;
          }
          break;
        }
      }
    } finally {
      this.isFlushing = false;
      if (this.buffer.length > 0 && !this.flushTimer) {
        const delay =
          this.retryCount > 0 ? Math.min(10000, this.FLUSH_INTERVAL_MS * this.retryCount) : this.FLUSH_INTERVAL_MS;
        this.flushTimer = setTimeout(
          () => this.flush().catch((err) => console.error('[FirewallWriter] Retry error:', err)),
          delay
        );
      }
    }
  }
}

export const firewallWriter = new FirewallWriter();
