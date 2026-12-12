import crypto from "crypto";
import Project from "../models/Project.js";
import ConnectedAccount from "../models/ConnectedAccount.js";
import User from "../models/User.js";
import { decryptSecret } from "../utils/encryption.js";
import { GitHubService } from "../services/providers/github.service.js";
import { generateProjectToken } from "./project.controller.js";

function resolveSpeedInsightsEndpoint(req) {
  const configured =
    process.env.DEPLOYAI_API_URL ||
    process.env.API_URL ||
    process.env.BACKEND_URL ||
    process.env.RENDER_EXTERNAL_URL;
  if (configured && !configured.includes("api.deployai.in")) {
    return `${configured.replace(/\/+$/, "")}/api/observability/vitals`;
  }
  const rawHost = String(req?.headers?.["x-forwarded-host"] || req?.get?.("host") || "").split(",")[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : "";
  const rawProto = req?.headers?.["x-forwarded-proto"]
    ? String(req.headers["x-forwarded-proto"]).split(",")[0].trim().toLowerCase()
    : req?.protocol || "https";
  const safeProto = rawProto === "http" || rawProto === "https" ? rawProto : "https";

  if (safeHost && (safeHost.startsWith("localhost") || safeHost.startsWith("127.0.0.1") || safeHost.endsWith(".onrender.com") || safeHost.endsWith(".vercel.app"))) {
    return `${safeProto}://${safeHost}/api/observability/vitals`;
  }
  return "https://deployraai-56i8.onrender.com/v1/vitals";
}

async function getGithubTokenForUser(userId) {
  const connected = await ConnectedAccount.findOne({
    userId,
    provider: "github",
    status: "connected",
  });
  if (connected?.accessTokenEncrypted) return decryptSecret(connected.accessTokenEncrypted);
  if (connected?.accessToken) return connected.accessToken;
  const user = await User.findById(userId);
  if (user?.githubAccessTokenEncrypted) return decryptSecret(user.githubAccessTokenEncrypted);
  return null;
}

function detectFrontendLayoutTarget(paths) {
  const nextAppCandidates = [
    "src/app/layout.tsx",
    "src/app/layout.jsx",
    "app/layout.tsx",
    "app/layout.jsx",
    "client/app/layout.tsx",
    "frontend/src/app/layout.tsx",
    "frontend/app/layout.tsx",
  ];
  for (const p of nextAppCandidates) {
    if (paths.includes(p)) {
      return { framework: "nextjs-app", filePath: p };
    }
  }

  const nextPagesCandidates = [
    "src/pages/_app.tsx",
    "src/pages/_app.jsx",
    "pages/_app.tsx",
    "pages/_app.jsx",
  ];
  for (const p of nextPagesCandidates) {
    if (paths.includes(p)) {
      return { framework: "nextjs-pages", filePath: p };
    }
  }

  const viteCandidates = [
    "src/main.tsx",
    "src/main.jsx",
    "src/App.tsx",
    "src/App.jsx",
    "client/src/main.tsx",
    "frontend/src/main.tsx",
  ];
  for (const p of viteCandidates) {
    if (paths.includes(p)) {
      return { framework: "react-vite", filePath: p };
    }
  }

  // Generic match for nested layout.tsx / _app.tsx
  const anyLayout = paths.find((p) => /(^|\/)(app\/layout\.(tsx|jsx))$/.test(p));
  if (anyLayout) return { framework: "nextjs-app", filePath: anyLayout };
  const anyMain = paths.find((p) => /(^|\/)(src\/main\.(tsx|jsx))$/.test(p));
  if (anyMain) return { framework: "react-vite", filePath: anyMain };

  return null;
}

function resolvePackageJsonPath(paths, entryFilePath) {
  const dir = entryFilePath.includes("/") ? entryFilePath.split("/").slice(0, -1) : [];
  while (dir.length > 0) {
    const candidate = `${dir.join("/")}/package.json`;
    if (paths.includes(candidate)) return candidate;
    dir.pop();
  }
  return paths.includes("package.json") ? "package.json" : null;
}

function injectSpeedInsightsIntoCode(code, framework, projectId, endpoint) {
  if (code.includes("@swapnil454/tracepilot/speed-insights") && code.includes("<SpeedInsights")) {
    return { updated: code, alreadyPresent: true };
  }

  const safeProjectId = JSON.stringify(String(projectId));
  const safeEndpoint = JSON.stringify(String(endpoint));
  const importStmt = `import { SpeedInsights } from "@swapnil454/tracepilot/speed-insights";`;
  const jsxTag = `<SpeedInsights projectId={${safeProjectId}} endpoint={${safeEndpoint}} />`;

  let next = code;
  if (!next.includes("@swapnil454/tracepilot/speed-insights")) {
    const useClientMatch = next.match(/^(['"]use client['"];?\s*\n)/);
    if (useClientMatch) {
      next = next.replace(useClientMatch[0], `${useClientMatch[0]}${importStmt}\n`);
    } else {
      const firstImport = next.match(/^import\s/m);
      if (firstImport && typeof firstImport.index === "number") {
        next = `${next.slice(0, firstImport.index)}${importStmt}\n${next.slice(firstImport.index)}`;
      } else {
        next = `${importStmt}\n${next}`;
      }
    }
  }

  if (framework === "nextjs-app") {
    if (next.includes("</body>")) {
      next = next.replace("</body>", `        ${jsxTag}\n      </body>`);
    } else if (next.includes("{children}")) {
      next = next.replace("{children}", `{children}\n        ${jsxTag}`);
    } else {
      return { updated: code, alreadyPresent: false, error: "Could not locate insertion point inside layout file." };
    }
  } else if (framework === "nextjs-pages") {
    if (next.includes("<Component")) {
      next = next.replace(/return\s*\(\s*/, `return (\n    <>\n      ${jsxTag}\n      `);
      // Close fragment carefully before last ); in component
      next = next.replace(/(<Component[^>]*\/>)/, `$1\n    </>`);
    } else {
      return { updated: code, alreadyPresent: false, error: "Could not locate <Component /> inside _app." };
    }
  } else {
    // Vite / React root
    if (next.includes("<App />") || next.includes("<App/>")) {
      next = next.replace(/<App\s*\/>/, `<>\n      ${jsxTag}\n      <App />\n    </>`);
    } else if (next.includes("</body>")) {
      next = next.replace("</body>", `  ${jsxTag}\n</body>`);
    } else {
      return { updated: code, alreadyPresent: false, error: "Could not locate <App /> inside Vite entrypoint." };
    }
  }

  return { updated: next, alreadyPresent: false };
}

export const getSpeedInsightsConfig = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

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
    if (dirty) {
      await project.save();
    }

    try {
      const { syncProjectToPostgres } = await import("../utils/postgresSync.js");
      await syncProjectToPostgres(project);
    } catch {}

    const endpoint = resolveSpeedInsightsEndpoint(req);
    return res.json({
      projectId: project._id.toString(),
      rumWriteKey: project.analytics.rumWriteKey,
      endpoint,
      repoFullName: project.repoFullName,
      defaultBranch: project.defaultBranch || "main",
      framework: project.framework || null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load Speed Insights config" });
  }
};

export const setupSpeedInsightsPr = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user.userId;

    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    if (!project.analytics) project.analytics = {};
    if (!project.analytics.trackingId) {
      project.analytics.trackingId = generateProjectToken(project._id.toString());
    }
    if (!project.analytics.rumWriteKey) {
      project.analytics.rumWriteKey = crypto.randomBytes(16).toString("hex");
    }
    await project.save();

    try {
      const { syncProjectToPostgres } = await import("../utils/postgresSync.js");
      await syncProjectToPostgres(project);
    } catch {}

    const githubToken = await getGithubTokenForUser(userId);
    if (!githubToken) {
      return res.status(400).json({ error: "GitHub is not connected. Connect GitHub in Settings first." });
    }

    let { repoOwner, repoName, repoFullName } = project;
    if ((!repoOwner || !repoName) && repoFullName?.includes("/")) {
      [repoOwner, repoName] = repoFullName.split("/");
    }
    if (!repoOwner || !repoName) {
      return res.status(400).json({ error: "Repository owner/name missing on project." });
    }

    const github = new GitHubService(githubToken);
    const defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
    const baseSha = await github.getBranchSha(repoOwner, repoName, defaultBranch);
    const paths = await github.getRepoTree(repoOwner, repoName, baseSha);

    const target = detectFrontendLayoutTarget(paths);
    if (!target) {
      return res.status(400).json({
        error: "Could not locate Next.js layout/_app or React main entrypoint automatically. Use the manual 2-step snippet.",
      });
    }

    const pkgPath = resolvePackageJsonPath(paths, target.filePath);
    if (!pkgPath) {
      return res.status(400).json({ error: "package.json not found in repository." });
    }

    const [pkgFile, entryFile] = await Promise.all([
      github.getFileContent(repoOwner, repoName, pkgPath, defaultBranch),
      github.getFileContent(repoOwner, repoName, target.filePath, defaultBranch),
    ]);

    if (!pkgFile?.content || !entryFile?.content) {
      return res.status(400).json({ error: "Could not read target repository files." });
    }

    let pkgJson;
    try {
      pkgJson = JSON.parse(pkgFile.content);
    } catch {
      return res.status(400).json({ error: `Invalid JSON in ${pkgPath}` });
    }

    pkgJson.dependencies = pkgJson.dependencies || {};
    const pkgChanged = pkgJson.dependencies["@swapnil454/tracepilot"] !== "^0.2.17";
    if (pkgChanged) {
      pkgJson.dependencies["@swapnil454/tracepilot"] = "^0.2.17";
    }

    const endpoint = resolveSpeedInsightsEndpoint(req);
    const injectResult = injectSpeedInsightsIntoCode(
      entryFile.content,
      target.framework,
      project._id.toString(),
      endpoint
    );

    if (injectResult.error) {
      return res.status(400).json({ error: injectResult.error });
    }

    if (injectResult.alreadyPresent && !pkgChanged) {
      return res.status(400).json({ error: "Speed Insights is already configured in this repository." });
    }

    const branchName = `deployai/speed-insights-${Date.now()}`;
    await github.createBranch(repoOwner, repoName, branchName, baseSha);

    const modifiedFiles = [];
    if (pkgChanged) {
      await github.createOrUpdateFile(
        repoOwner,
        repoName,
        pkgPath,
        "chore: add @swapnil454/tracepilot for Speed Insights",
        JSON.stringify(pkgJson, null, 2) + "\n",
        pkgFile.sha,
        branchName
      );
      modifiedFiles.push(pkgPath);
    }

    if (!injectResult.alreadyPresent) {
      await github.createOrUpdateFile(
        repoOwner,
        repoName,
        target.filePath,
        "feat: instrument <SpeedInsights /> for Core Web Vitals",
        injectResult.updated,
        entryFile.sha,
        branchName
      );
      modifiedFiles.push(target.filePath);
    }

    const prBody = [
      `Adds **Deployra Speed Insights** (\`@swapnil454/tracepilot/speed-insights\`) to collect real-user Core Web Vitals (\`LCP\`, \`INP\`, \`CLS\`, \`FCP\`, \`TTFB\`), device breakdowns, and bottleneck attribution.`,
      "",
      `### Modified Files`,
      ...modifiedFiles.map((f) => `- \`${f}\``),
      "",
      `Merge this PR and trigger a deployment to view live Speed Insights metrics in your dashboard.`,
    ].join("\n");

    const pr = await github.createPullRequest(
      repoOwner,
      repoName,
      "feat: add Deployra Speed Insights",
      prBody,
      branchName,
      defaultBranch
    );

    return res.json({
      prUrl: pr.html_url,
      prNumber: pr.number,
      branch: branchName,
      files: modifiedFiles,
      framework: target.framework,
      endpoint,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to create Speed Insights setup PR" });
  }
};
