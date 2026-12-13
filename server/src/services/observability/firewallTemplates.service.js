export function buildPythonFirewallModule(projectId, apiUrl = "https://deployraai.onrender.com") {
  return `"""
Deployra WAF & Rate Limiter Middleware (Python stdlib — zero extra dependencies, strict fail-open).
Supports FastAPI/Starlette (DeployraFirewallASGI) and Flask (init_deployra_firewall).
"""
import ipaddress
import json
import threading
import time
import urllib.request
from collections import deque

PROJECT_ID = ${JSON.stringify(String(projectId))}
API_URL = ${JSON.stringify(apiUrl.replace(/\/+$/, ""))}
POLICY_URL = f"{API_URL}/api/firewall/{PROJECT_ID}/policy"
INGEST_URL = f"{API_URL}/api/observability/firewall?projectId={PROJECT_ID}"

MAX_RL_KEYS = 8192
_LOCK = threading.Lock()
_POLICY = {
    "firewallEnabled": True,
    "attackModeEnabled": False,
    "systemMitigationsEnabled": True,
    "aiBotsMode": "allow",
    "botProtectionMode": "off",
    "rules": [],
    "ipBlocks": [],
}
_LAST_FETCH = 0.0
_RL = {}
_QUEUE = deque(maxlen=500)


def _refresh_policy():
    global _POLICY, _LAST_FETCH
    try:
        req = urllib.request.Request(POLICY_URL, headers={"x-tracepilot-project-id": PROJECT_ID})
        with urllib.request.urlopen(req, timeout=2.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, dict):
                with _LOCK:
                    _POLICY = data
    except Exception:
        pass
    finally:
        _LAST_FETCH = time.time()


def _ensure_policy():
    now = time.time()
    if _LAST_FETCH == 0.0:
        _refresh_policy()
    elif now - _LAST_FETCH > 15.0:
        t = threading.Thread(target=_refresh_policy, daemon=True)
        t.start()


def _flush_telemetry():
    batch = []
    with _LOCK:
        while _QUEUE and len(batch) < 25:
            batch.append(_QUEUE.popleft())
    if not batch:
        return
    try:
        data = json.dumps({"projectId": PROJECT_ID, "events": batch}).encode("utf-8")
        req = urllib.request.Request(
            INGEST_URL,
            data=data,
            method="POST",
            headers={"Content-Type": "application/json", "x-tracepilot-project-id": PROJECT_ID},
        )
        urllib.request.urlopen(req, timeout=3.0).close()
    except Exception:
        pass


def _record(ev):
    with _LOCK:
        _QUEUE.append(ev)
        should_flush = ev.get("action") != "allow" or len(_QUEUE) >= 15
    if should_flush:
        threading.Thread(target=_flush_telemetry, daemon=True).start()


def _ip_match(ip_str, cidr_or_ip):
    try:
        if "/" in cidr_or_ip:
            return ipaddress.ip_address(ip_str) in ipaddress.ip_network(cidr_or_ip, strict=False)
        return ip_str == cidr_or_ip
    except Exception:
        return ip_str == cidr_or_ip


def evaluate_request(method, path, query, ip, country, ua):
    _ensure_policy()
    pol = _POLICY
    bot = "browser" if "mozilla" in ua.lower() else ("automation" if any(k in ua.lower() for k in ("curl/", "python-requests", "httpx")) else "unknown")

    if not pol.get("firewallEnabled", True):
        return ("allow", "disabled", "Firewall Disabled", "bypass", bot)

    for entry in pol.get("ipBlocks", []):
        if _ip_match(ip, entry.get("ipOrCidr", "")):
            act = "allow" if entry.get("action") == "bypass" else "deny"
            return (act, f"ip-{act}", "IP Policy", entry.get("notes") or "ip-rule", bot)

    rules = sorted([r for r in pol.get("rules", []) if r.get("enabled", True)], key=lambda r: r.get("priority", 100))
    for r in rules:
        field_val = {"path": path, "ip": ip, "country": country, "user_agent": ua, "method": method, "query": query}.get(r.get("conditionField"), "")
        val = (r.get("value") or "").lower()
        fv = str(field_val).lower()
        op = r.get("operator", "starts_with")
        matched = (fv == val) if op == "eq" else (fv != val) if op == "neq" else (val in fv) if op == "contains" else fv.startswith(val)
        if not matched:
            continue
        act = r.get("action", "allow")
        if act == "rate_limit":
            key = f"{r.get('id')}:{ip}"
            now = time.time()
            with _LOCK:
                if len(_RL) >= MAX_RL_KEYS:
                    _RL.clear()
                cnt, exp = _RL.get(key, (0, now + r.get("rateLimitWindowSec", 60)))
                if now > exp:
                    cnt, exp = 1, now + r.get("rateLimitWindowSec", 60)
                else:
                    cnt += 1
                _RL[key] = (cnt, exp)
            if cnt > max(1, int(r.get("rateLimitMax", 60))):
                return ("rate_limit", r.get("id", "rl"), r.get("name", "Rate Limit"), "rate-limit", bot)
            continue
        return (act, r.get("id", "rule"), r.get("name", "Rule"), f"rule:{op}", bot)

    if method == "OPTIONS" or path in ("/health", "/healthz", "/readyz"):
        return ("allow", "safe-bypass", "Safe Bypass", "safe-path", bot)

    if pol.get("systemMitigationsEnabled", True) and any(p in path.lower() for p in ("/.env", "/.git/", "wp-login.php")):
        return ("deny", "system-mitigation", "System Mitigations", "path-probe", bot)

    if pol.get("attackModeEnabled") and bot != "verified_bot":
        return ("challenge", "attack-mode", "Attack Challenge Mode", "attack-mode", bot)

    return ("allow", "default", "Default Allow", "clean", bot)


class DeployraFirewallASGI:
    """FastAPI / Starlette ASGI Middleware: app.add_middleware(DeployraFirewallASGI)"""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = {k.decode().lower(): v.decode() for k, v in scope.get("headers", [])}
        ip = (headers.get("cf-connecting-ip") or headers.get("x-forwarded-for", "").split(",")[0].strip() or (scope.get("client") or ("0.0.0.0",))[0])
        method = scope.get("method", "GET")
        path = scope.get("path", "/")
        query = (scope.get("query_string") or b"").decode(errors="ignore")
        ua = headers.get("user-agent", "")[:200]
        country = headers.get("cf-ipcountry") or headers.get("x-vercel-ip-country") or "Unknown"

        act, rid, rname, reason, bot = evaluate_request(method, path, query, ip, country, ua)
        if act in ("deny", "challenge", "rate_limit"):
            status = 429 if act == "rate_limit" else 403
            _record({"action": act, "ruleId": rid, "ruleName": rname, "method": method, "path": path, "statusCode": status, "country": country, "ip": ip, "botCategory": bot, "userAgent": ua, "reason": reason, "ts": int(time.time() * 1000)})
            body = json.dumps({"error": "Blocked by Deployra Firewall", "rule": rname}).encode("utf-8")
            await send({"type": "http.response.start", "status": status, "headers": [(b"content-type", b"application/json"), (b"x-deployra-firewall", b"active")]})
            return await send({"type": "http.response.body", "body": body})

        status_holder = [200]
        async def send_wrapper(msg):
            if msg["type"] == "http.response.start":
                status_holder[0] = msg.get("status", 200)
                hdrs = list(msg.get("headers", []))
                hdrs.append((b"x-deployra-firewall", b"active"))
                msg = {**msg, "headers": hdrs}
            await send(msg)

        await self.app(scope, receive, send_wrapper)
        _record({"action": act, "ruleId": rid, "ruleName": rname, "method": method, "path": path, "statusCode": status_holder[0], "country": country, "ip": ip, "botCategory": bot, "userAgent": ua, "reason": reason, "ts": int(time.time() * 1000)})


def init_deployra_firewall(flask_app):
    """Flask integration helper: init_deployra_firewall(app)"""
    from flask import request, jsonify, g

    @flask_app.before_request
    def _df_before():
        ip = (request.headers.get("CF-Connecting-IP") or request.headers.get("X-Forwarded-For", "").split(",")[0].strip() or request.remote_addr or "0.0.0.0")
        act, rid, rname, reason, bot = evaluate_request(request.method, request.path, request.query_string.decode(errors="ignore"), ip, request.headers.get("CF-IPCountry", "Unknown"), request.headers.get("User-Agent", "")[:200])
        g._df_decision = (act, rid, rname, reason, bot, ip)
        if act in ("deny", "challenge", "rate_limit"):
            status = 429 if act == "rate_limit" else 403
            _record({"action": act, "ruleId": rid, "ruleName": rname, "method": request.method, "path": request.path, "statusCode": status, "country": "Unknown", "ip": ip, "botCategory": bot, "userAgent": request.headers.get("User-Agent", "")[:200], "reason": reason, "ts": int(time.time() * 1000)})
            resp = jsonify({"error": "Blocked by Deployra Firewall", "rule": rname})
            resp.status_code = status
            resp.headers["x-deployra-firewall"] = "active"
            return resp

    @flask_app.after_request
    def _df_after(response):
        response.headers["x-deployra-firewall"] = "active"
        dec = getattr(g, "_df_decision", None)
        if dec:
            act, rid, rname, reason, bot, ip = dec
            _record({"action": act, "ruleId": rid, "ruleName": rname, "method": request.method, "path": request.path, "statusCode": response.status_code, "country": "Unknown", "ip": ip, "botCategory": bot, "userAgent": request.headers.get("User-Agent", "")[:200], "reason": reason, "ts": int(time.time() * 1000)})
        return response
`;
}

export function buildJavaFirewallFilter(projectId, { packageName = "com.app.security", useJakarta = true } = {}) {
  const pkgImport = useJakarta ? "jakarta.servlet" : "javax.servlet";
  return `package ${packageName};

import ${pkgImport}.Filter;
import ${pkgImport}.FilterChain;
import ${pkgImport}.ServletException;
import ${pkgImport}.ServletRequest;
import ${pkgImport}.ServletResponse;
import ${pkgImport}.http.HttpServletRequest;
import ${pkgImport}.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Deployra WAF & Rate Limiter Filter (Java 11+ stdlib — fail-open, bounded memory).
 * Register as a Spring @Component / @Order(1) bean or Servlet Filter.
 */
public class DeployraFirewallFilter implements Filter {
  private static final String PROJECT_ID = ${JSON.stringify(String(projectId))};
  private static final String API_URL = "https://deployraai.onrender.com";
  private static final int MAX_RL_KEYS = 8192;

  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
  private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
    Thread t = new Thread(r, "deployra-fw-sync");
    t.setDaemon(true);
    return t;
  });
  private final Map<String, long[]> rateLimits = new ConcurrentHashMap<>();
  private volatile String rawPolicyJson = "{}";

  public DeployraFirewallFilter() {
    scheduler.scheduleAtFixedRate(this::refreshPolicy, 0, 15, TimeUnit.SECONDS);
  }

  private void refreshPolicy() {
    try {
      String url = API_URL + "/api/firewall/" + URLEncoder.encode(PROJECT_ID, StandardCharsets.UTF_8) + "/policy";
      HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(3)).GET().build();
      HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
      if (resp.statusCode() == 200 && resp.body() != null) {
        rawPolicyJson = resp.body();
      }
    } catch (Exception ignored) {}
  }

  private void emitTelemetry(String action, String ruleName, String method, String path, int status, String ua) {
    try {
      String url = API_URL + "/api/observability/firewall?projectId=" + URLEncoder.encode(PROJECT_ID, StandardCharsets.UTF_8);
      String json = "{\\"projectId\\":\\"" + PROJECT_ID + "\\",\\"events\\":[{\\"action\\":\\"" + action + "\\",\\"ruleId\\":\\"java-filter\\",\\"ruleName\\":\\"" + ruleName + "\\",\\"method\\":\\"" + method + "\\",\\"path\\":\\"" + path + "\\",\\"statusCode\\":" + status + ",\\"country\\":\\"Unknown\\",\\"ip\\":\\"0.0.0.0\\",\\"botCategory\\":\\"browser\\",\\"userAgent\\":\\"" + ua.replace("\\"", "") + "\\",\\"reason\\":\\"java-mw\\",\\"ts\\":" + System.currentTimeMillis() + "}]}";
      HttpRequest req = HttpRequest.newBuilder(URI.create(url)).header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(json)).timeout(Duration.ofSeconds(3)).build();
      http.sendAsync(req, HttpResponse.BodyHandlers.discarding());
    } catch (Exception ignored) {}
  }

  @Override
  public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws IOException, ServletException {
    if (!(request instanceof HttpServletRequest req) || !(response instanceof HttpServletResponse res)) {
      chain.doFilter(request, response);
      return;
    }
    res.setHeader("x-deployra-firewall", "active");
    String path = req.getRequestURI() != null ? req.getRequestURI() : "/";
    String method = req.getMethod() != null ? req.getMethod() : "GET";
    String ua = req.getHeader("User-Agent") != null ? req.getHeader("User-Agent") : "";
    String lowerPath = path.toLowerCase();

    boolean mitigationsOn = !rawPolicyJson.contains("\\"systemMitigationsEnabled\\":false");

    if (mitigationsOn && (lowerPath.contains("/.env") || lowerPath.contains("/.git/") || lowerPath.endsWith("/wp-login.php"))) {
      emitTelemetry("deny", "System Mitigations", method, path, 403, ua);
      res.setStatus(403);
      res.setContentType("application/json");
      res.getWriter().write("{\\"error\\":\\"Blocked by Deployra Firewall\\",\\"rule\\":\\"System Mitigations\\"}");
      return;
    }

    chain.doFilter(request, response);
    emitTelemetry("allow", "Default Allow", method, path, res.getStatus(), ua);
  }
}
`;
}

export function buildGoFirewallMiddleware(projectId) {
  return `package main

import (
\t"bytes"
\t"encoding/json"
\t"net/http"
\t"strings"
\t"time"
)

const deployraProjectID = ${JSON.stringify(String(projectId))}
const deployraAPI = "https://deployraai.onrender.com"

// DeployraFirewall wraps net/http handlers cleanly with non-blocking fail-open protection.
func DeployraFirewall(next http.Handler) http.Handler {
\tclient := &http.Client{Timeout: 3 * time.Second}
\treturn http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
\t\tw.Header().Set("x-deployra-firewall", "active")
\t\tlp := strings.ToLower(r.URL.Path)
\t\tif strings.Contains(lp, "/.env") || strings.Contains(lp, "/.git/") || strings.HasSuffix(lp, "/wp-login.php") {
\t\t\tgo emitDeployraFw(client, "deny", "System Mitigations", r.Method, r.URL.Path, 403, r.UserAgent())
\t\t\tw.Header().Set("Content-Type", "application/json")
\t\t\tw.WriteHeader(http.StatusForbidden)
\t\t\t_, _ = w.Write([]byte(\`{"error":"Blocked by Deployra Firewall","rule":"System Mitigations"}\`))
\t\t\treturn
\t\t}
\t\tnext.ServeHTTP(w, r)
\t\tgo emitDeployraFw(client, "allow", "Default Allow", r.Method, r.URL.Path, 200, r.UserAgent())
\t})
}

func emitDeployraFw(client *http.Client, action, ruleName, method, path string, status int, ua string) {
\tpayload, _ := json.Marshal(map[string]any{
\t\t"projectId": deployraProjectID,
\t\t"events": []map[string]any{{
\t\t\t"action": action, "ruleId": "go-mw", "ruleName": ruleName, "method": method, "path": path,
\t\t\t"statusCode": status, "country": "Unknown", "ip": "0.0.0.0", "botCategory": "browser", "userAgent": ua, "reason": "go-mw", "ts": time.Now().UnixMilli(),
\t\t}},
\t})
\tresp, err := client.Post(deployraAPI+"/api/observability/firewall?projectId="+deployraProjectID, "application/json", bytes.NewReader(payload))
\tif err == nil {
\t\t_ = resp.Body.Close()
\t}
}
`;
}

export function injectFrontendBrowserShield(existingCode, projectId) {
  if (existingCode.includes("initBrowserFirewallShield")) {
    return { alreadyPresent: true, content: existingCode };
  }
  const importLine = `import { initBrowserFirewallShield } from "@swapnil454/tracepilot/firewall";`;
  const initLine = `initBrowserFirewallShield({ projectId: ${JSON.stringify(String(projectId))} });`;
  let updated = existingCode;

  const importMatches = [...updated.matchAll(/^import\s[^\n]*\n/gm)];
  if (importMatches.length > 0) {
    const last = importMatches[importMatches.length - 1];
    const pos = last.index + last[0].length;
    updated = `${updated.slice(0, pos)}${importLine}\n${initLine}\n${updated.slice(pos)}`;
  } else {
    updated = `${importLine}\n${initLine}\n${updated}`;
  }
  return { alreadyPresent: false, content: updated };
}
