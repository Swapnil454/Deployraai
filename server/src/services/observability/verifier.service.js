import crypto from "crypto";
import axios from "axios";
import AnalyticsEvent from "../../models/AnalyticsEvent.js";
import Deployment from "../../models/Deployment.js";
import { GitHubService } from "../providers/github.service.js";
import { decryptSecret } from "../../utils/encryption.js";
import { syncProjectToPostgres } from "../../utils/postgresSync.js";
import { generateProjectToken } from "../../controllers/project.controller.js";

const SDK_MARKERS = [
  "@swapnil454/tracepilot",
  "tracepilot",
  "opentelemetry",
  "@opentelemetry/",
  "TracePilotProvider",
  "tracepilot-go",
];

async function queryTelemetryStores({ project, candidateIds, authHeader, analyticsApiUrl }) {
  let spansCount = 0;
  let metricsCount = 0;
  let logsCount = 0;
  let rumCount = 0;
  let analyticsCount = 0;
  const timestamps = [];

  // 1. Mongo AnalyticsEvent
  try {
    analyticsCount = await AnalyticsEvent.countDocuments({ projectId: project._id });
  } catch {}

  // 2. Postgres rum_events
  try {
    const { pool } = await import("../../config/postgres.js");
    const rumRes = await pool.query(
      `SELECT COUNT(*)::int AS cnt, MAX(created_at) AS latest FROM rum_events WHERE project_id = ANY($1::text[])`,
      [candidateIds]
    );
    if (rumRes.rows?.[0]) {
      rumCount = Number(rumRes.rows[0].cnt || 0);
      if (rumRes.rows[0].latest) timestamps.push(new Date(rumRes.rows[0].latest));
    }
  } catch (pgErr) {
    console.warn("[VerifyObservability] Postgres rum_events check failed:", pgErr.message);
  }

  // 3. Direct ClickHouse multi-table check (spans + infrastructure_metrics + logs)
  try {
    const { clickhouse } = await import("../../config/clickhouse.js");
    const [spansRes, metricsRes, logsRes] = await Promise.allSettled([
      clickhouse
        .query({
          query: `SELECT count() AS cnt, max(start_time) AS latest FROM spans WHERE project_id IN ({ids:Array(String)}) AND start_time >= now() - INTERVAL 7 DAY`,
          query_params: { ids: candidateIds },
          format: "JSONEachRow",
        })
        .then((r) => r.json()),
      clickhouse
        .query({
          query: `SELECT count() AS cnt, max(timestamp) AS latest FROM infrastructure_metrics WHERE project_id IN ({ids:Array(String)}) AND timestamp >= now() - INTERVAL 7 DAY`,
          query_params: { ids: candidateIds },
          format: "JSONEachRow",
        })
        .then((r) => r.json()),
      clickhouse
        .query({
          query: `SELECT count() AS cnt, max(timestamp) AS latest FROM logs WHERE project_id IN ({ids:Array(String)}) AND timestamp >= now() - INTERVAL 7 DAY`,
          query_params: { ids: candidateIds },
          format: "JSONEachRow",
        })
        .then((r) => r.json()),
    ]);

    if (spansRes.status === "fulfilled" && spansRes.value?.[0]) {
      spansCount = Number(spansRes.value[0].cnt || 0);
      if (spansCount > 0 && spansRes.value[0].latest) {
        timestamps.push(new Date(String(spansRes.value[0].latest).replace(" ", "T") + "Z"));
      }
    }
    if (metricsRes.status === "fulfilled" && metricsRes.value?.[0]) {
      metricsCount = Number(metricsRes.value[0].cnt || 0);
      if (metricsCount > 0 && metricsRes.value[0].latest) {
        timestamps.push(new Date(String(metricsRes.value[0].latest).replace(" ", "T") + "Z"));
      }
    }
    if (logsRes.status === "fulfilled" && logsRes.value?.[0]) {
      logsCount = Number(logsRes.value[0].cnt || 0);
      if (logsCount > 0 && logsRes.value[0].latest) {
        timestamps.push(new Date(String(logsRes.value[0].latest).replace(" ", "T") + "Z"));
      }
    }
  } catch (chErr) {
    console.warn("[VerifyObservability] ClickHouse multi-table check failed:", chErr.message);
  }

  // 4. Analytics API /traces fallback if ClickHouse returned 0 traces
  if (spansCount === 0 && analyticsApiUrl) {
    for (const pid of candidateIds) {
      try {
        const response = await axios.get(`${analyticsApiUrl}/traces`, {
          params: { projectId: pid, limit: 5 },
          headers: authHeader ? { Authorization: authHeader } : {},
          timeout: 4000,
        });
        const traces = response.data?.traces || response.data || [];
        if (Array.isArray(traces) && traces.length > 0) {
          spansCount = traces.length;
          break;
        }
      } catch (err) {
        console.warn(`[VerifyObservability] Analytics API check failed (${pid}):`, err.message);
      }
    }
  }

  const validDates = timestamps.filter((d) => !Number.isNaN(d.getTime()) && d.getFullYear() > 1971);
  validDates.sort((a, b) => b.getTime() - a.getTime());

  const pipelinesActive = [];
  if (spansCount > 0) pipelinesActive.push("Traces");
  if (metricsCount > 0) pipelinesActive.push("Metrics");
  if (logsCount > 0) pipelinesActive.push("Logs");
  if (rumCount > 0) pipelinesActive.push("Browser RUM");
  if (analyticsCount > 0) pipelinesActive.push("Analytics");

  return {
    pipelines: {
      traces: spansCount,
      metrics: metricsCount,
      logs: logsCount,
      rum: rumCount,
      analytics: analyticsCount,
    },
    pipelinesActive,
    hasTelemetry: spansCount > 0 || metricsCount > 0 || logsCount > 0 || rumCount > 0 || analyticsCount > 0,
    lastEventAt: validDates[0] ? validDates[0].toISOString() : null,
  };
}

async function inspectGitHubSdkState(project, user) {
  const result = {
    checked: false,
    sdkFound: null,
    matchedFiles: [],
    openPrUrl: null,
    openPrNumber: null,
  };

  if (!user?.githubAccessTokenEncrypted) return result;

  try {
    const githubToken = decryptSecret(user.githubAccessTokenEncrypted);
    const github = new GitHubService(githubToken);
    let { repoOwner, repoName, repoFullName } = project;
    if (!repoOwner && repoFullName) [repoOwner, repoName] = repoFullName.split("/");
    if (!repoOwner || !repoName) return result;

    const branch = project.selectedBranch || project.defaultBranch || (await github.getDefaultBranch(repoOwner, repoName));
    const branchSha = await github.getBranchSha(repoOwner, repoName, branch).catch(() => branch);
    const tree = await github.getRepoTree(repoOwner, repoName, branchSha);

    const candidateManifests = tree.filter(
      (p) =>
        p === "package.json" ||
        p.endsWith("/package.json") ||
        p === "requirements.txt" ||
        p.endsWith("/requirements.txt") ||
        p === "pyproject.toml" ||
        p.endsWith("/pyproject.toml") ||
        p === "go.mod" ||
        p.endsWith("/go.mod") ||
        p.endsWith("instrumentation.ts") ||
        p.endsWith("instrumentation.js") ||
        p === "index.html"
    ).slice(0, 6);

    const fileContents = await Promise.all(
      candidateManifests.map(async (p) => {
        const f = await github.getFileContent(repoOwner, repoName, p, branch).catch(() => null);
        return { path: p, content: f?.content || "" };
      })
    );

    const matchedFiles = [];
    for (const f of fileContents) {
      if (SDK_MARKERS.some((marker) => f.content.includes(marker))) {
        matchedFiles.push(f.path);
      }
    }

    // Check open PRs created by DeployAI that haven't been merged yet
    let openPrUrl = null;
    let openPrNumber = null;
    try {
      const pullsRes = await github.api.get(`/repos/${repoOwner}/${repoName}/pulls`, {
        params: { state: "open", per_page: 10 },
      });
      const deployPr = (pullsRes.data || []).find(
        (pr) =>
          pr.head?.ref?.startsWith("deployai/observability-inject") ||
          pr.title?.toLowerCase().includes("observability sdk")
      );
      if (deployPr) {
        openPrUrl = deployPr.html_url;
        openPrNumber = deployPr.number;
      }
    } catch {}

    result.checked = true;
    result.sdkFound = matchedFiles.length > 0;
    result.matchedFiles = matchedFiles;
    result.openPrUrl = openPrUrl;
    result.openPrNumber = openPrNumber;
  } catch (err) {
    console.warn("[VerifyObservability] GitHub SDK check failed:", err.message);
  }

  return result;
}

async function probeLiveDeployments(project) {
  const probes = [];
  try {
    const deployments = await Deployment.find({
      projectId: project._id,
      status: { $in: ["success", "completed"] },
      deploymentUrl: { $exists: true, $ne: null },
    })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();

    const seenUrls = new Set();
    const targets = [];
    for (const dep of deployments) {
      const url = dep.deploymentUrl;
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      targets.push({ type: dep.type, url });
      if (targets.length >= 2) break;
    }

    await Promise.all(
      targets.map(async (target) => {
        const cleanBase = String(target.url).replace(/\/+$/, "");
        const probeUrl = target.type === "backend" ? `${cleanBase}/health` : cleanBase;
        const start = Date.now();
        try {
          let resp = await axios.get(probeUrl, {
            timeout: 5000,
            validateStatus: () => true,
          });
          // Fallback to / if /health returned 404 on backend
          if (target.type === "backend" && resp.status === 404) {
            resp = await axios.get(cleanBase, {
              timeout: 5000,
              validateStatus: () => true,
            });
          }
          probes.push({
            type: target.type,
            url: cleanBase,
            reachable: resp.status < 500,
            statusCode: resp.status,
            latencyMs: Date.now() - start,
          });
        } catch (err) {
          probes.push({
            type: target.type,
            url: cleanBase,
            reachable: false,
            statusCode: null,
            latencyMs: Date.now() - start,
            error: err.message,
          });
        }
      })
    );
  } catch (err) {
    console.warn("[VerifyObservability] Live deployment lookup failed:", err.message);
  }

  return probes;
}

export async function verifyObservabilityDeep({ project, user, req }) {
  // Always ensure Postgres has up-to-date project ID, token_hash, and rum_write_key before probing
  if (!project.analytics) project.analytics = {};
  let dirty = false;
  if (!project.analytics.trackingId) {
    project.analytics.trackingId = generateProjectToken(project._id.toString());
    dirty = true;
  }
  if (!project.analytics.rumWriteKey) {
    project.analytics.rumWriteKey = crypto.randomBytes(16).toString("hex");
    dirty = true;
  }
  if (dirty) await project.save();
  await syncProjectToPostgres(project);

  const analyticsApiUrl = (process.env.ANALYTICS_API_URL || "http://localhost:4318").replace(/\/+$/, "");
  const cookieName = process.env.COOKIE_NAME || "deployai_token";
  const cookieToken = req.cookies?.[cookieName];
  const authHeader = cookieToken ? `Bearer ${cookieToken}` : (req.headers?.authorization || "");
  const candidateIds = [...new Set([project._id.toString(), project.slug].filter(Boolean))];

  // Run store check, GitHub PR/SDK audit, and live URL probes in parallel
  let [storeResult, repoCheck, liveProbe] = await Promise.all([
    queryTelemetryStores({ project, candidateIds, authHeader, analyticsApiUrl }),
    inspectGitHubSdkState(project, user),
    probeLiveDeployments(project),
  ]);

  // If no telemetry yet, wait briefly for BatchSpanProcessor (2s schedule) if a reachable backend was just probed
  const probedReachableBackend = liveProbe.some((p) => p.type !== "frontend" && p.reachable);
  if (!storeResult.hasTelemetry && probedReachableBackend) {
    await new Promise((r) => setTimeout(r, 2000));
    storeResult = await queryTelemetryStores({ project, candidateIds, authHeader, analyticsApiUrl });
  }

  if (storeResult.hasTelemetry) {
    if (!project.observability) project.observability = {};
    project.observability.verified = true;
    await project.save();

    return {
      verified: true,
      success: true,
      pipelines: storeResult.pipelines,
      pipelinesActive: storeResult.pipelinesActive,
      lastEventAt: storeResult.lastEventAt,
      repoCheck,
      liveProbe,
      message: `Verified active telemetry across: ${storeResult.pipelinesActive.join(", ")}.`,
    };
  }

  // Construct precise diagnostic guidance explaining exactly what is blocking verification
  let diagnosis = "No telemetry detected yet. Redeploy with the SDK configured, open your live app or hit an endpoint, then click Verify again.";
  if (repoCheck.openPrNumber && !repoCheck.sdkFound) {
    diagnosis = `Pull Request #${repoCheck.openPrNumber} is still open on GitHub and not yet merged into your main branch. Merge the PR and redeploy before verifying.`;
  } else if (repoCheck.checked && !repoCheck.sdkFound) {
    diagnosis = "No TracePilot or OpenTelemetry SDK dependency was found on your default branch. Run AI Auto-Inject or install the SDK and push/redeploy.";
  } else if (liveProbe.length > 0 && liveProbe.every((p) => !p.reachable)) {
    diagnosis = `Your deployed service (${liveProbe[0].url}) did not respond cleanly (${liveProbe[0].error || `HTTP ${liveProbe[0].statusCode}`}). Wake or redeploy it and retry.`;
  } else if (liveProbe.some((p) => p.type === "frontend") && !liveProbe.some((p) => p.type === "backend")) {
    diagnosis = "Frontend SDK found, but browser telemetry only sends when a user loads and interacts with your live frontend URL in a browser. Visit your deployed URL cleanly and click Verify again.";
  } else if (repoCheck.sdkFound) {
    diagnosis = "SDK is present in your repository, but 0 events have arrived at the Ingestor yet. Verify TRACEPILOT_INGESTOR_URL / ingestorUrl points to your live ingestor and redeploy the latest commit.";
  }

  return {
    verified: false,
    success: true,
    pipelines: storeResult.pipelines,
    pipelinesActive: storeResult.pipelinesActive,
    lastEventAt: storeResult.lastEventAt,
    repoCheck,
    liveProbe,
    message: diagnosis,
  };
}
