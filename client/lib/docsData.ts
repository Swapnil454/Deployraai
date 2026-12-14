export interface DocCodeBlock {
  filename?: string;
  language: string;
  code: string;
}

export interface DocCallout {
  tone: "info" | "tip" | "warning";
  title: string;
  body: string;
}

export interface DocTable {
  headers: string[];
  rows: string[][];
}

export interface DocFormFieldRow {
  field: string;
  meaning: string;
  example: string;
}

export interface DocFormExample {
  formName: string;
  whereToOpen: string;
  summary: string;
  fields: DocFormFieldRow[];
  submitNote: string;
}

export interface DocSection {
  id: string;
  heading: string;
  keywords?: string[];
  paragraphs: string[];
  steps?: string[];
  bullets?: string[];
  table?: DocTable;
  formExamples?: DocFormExample[];
  codeBlock?: DocCodeBlock;
  callout?: DocCallout;
}

export interface DocPage {
  slug: string;
  category: string;
  breadcrumbGroup: string;
  title: string;
  lead: string;
  youWillLearn: string[];
  dashboardPath?: string;
  sections: DocSection[];
}

export interface DocNavGroup {
  groupTitle: string;
  items: { slug: string; title: string; href?: string }[];
}

export const DOC_NAV_GROUPS: DocNavGroup[] = [
  {
    groupTitle: "GET STARTED",
    items: [
      { slug: "introduction", title: "Introduction" },
      { slug: "deploy-first-project", title: "Deploy Your First Project" },
      { slug: "quick-start", title: "SDK & Feature Quick Start" },
    ],
  },
  {
    groupTitle: "CORE PLATFORM",
    items: [
      { slug: "projects", title: "Projects & Stack Analysis" },
      { slug: "deployments", title: "Deployments" },
      { slug: "environments", title: "Environment Variables" },
      { slug: "domains", title: "Custom Domains & DNS" },
      { slug: "workflows", title: "Deployment Workflows" },
    ],
  },
  {
    groupTitle: "OBSERVABILITY & MONITORING",
    items: [
      { slug: "logs", title: "Logs & Log Rules" },
      { slug: "monitoring", title: "Monitoring & Infrastructure" },
      { slug: "observability", title: "Zero-Code Observability" },
      { slug: "analytics-speed", title: "Analytics & Speed Insights" },
      { slug: "issues-incidents-slos", title: "Issues, Incidents & SLOs" },
      { slug: "uptime-cron", title: "Uptime Cron & Status Pages" },
    ],
  },
  {
    groupTitle: "SECURITY & AI AGENT",
    items: [
      { slug: "firewall", title: "Web Application Firewall" },
      { slug: "agent", title: "DeployAI Agent & Code Reviews" },
      { slug: "security", title: "Security Scans & Ledger" },
      { slug: "sandboxes", title: "Cloud Sandboxes & Snapshots" },
    ],
  },
  {
    groupTitle: "PROVIDER INTEGRATIONS",
    items: [
      { slug: "integrations-overview", title: "Integrations Overview", href: "/docs/integrations" },
      { slug: "integrations-github", title: "GitHub", href: "/docs/integrations/github" },
      { slug: "integrations-vercel", title: "Vercel", href: "/docs/integrations/vercel" },
      { slug: "integrations-render", title: "Render", href: "/docs/integrations/render" },
      { slug: "integrations-netlify", title: "Netlify", href: "/docs/integrations/netlify" },
      { slug: "integrations-railway", title: "Railway", href: "/docs/integrations/railway" },
      { slug: "integrations-cloudflare", title: "Cloudflare", href: "/docs/integrations/cloudflare" },
    ],
  },
  {
    groupTitle: "RESOURCES & API",
    items: [
      { slug: "usages", title: "AI & Resource Usage" },
      { slug: "support", title: "Support, Alerts & Settings" },
      { slug: "uptime-api-ref", title: "Uptime API Reference", href: "/docs/uptime-api" },
    ],
  },
];

export const DOC_PAGES: DocPage[] = [
  {
    slug: "introduction",
    category: "GET STARTED",
    breadcrumbGroup: "LEARN DEPLOYAI",
    title: "Introduction to DeployAI",
    lead: "Welcome to DeployAI (Deployra) — why we built this platform, how it turns 6 disconnected developer tools into one intelligent control plane, and a complete overview of every feature inside the application.",
    youWillLearn: [
      "Why DeployAI was built and the real full-stack deployment & monitoring problems it solves",
      "How the entire platform works step-by-step from Git push to runtime defense",
      "Every single module inside the application (Deployments, Observability, Firewall, Agent, Scans, Sandboxes & Uptime)",
      "Zero lock-in architecture, security safeguards, keyboard shortcuts (`F` / `Ctrl+K`), and where to start next",
    ],
    dashboardPath: "/dashboard/projects",
    sections: [
      {
        id: "why-deployai-was-built",
        heading: "1. Why We Built DeployAI (The Problem We Solved)",
        keywords: ["why built", "problem", "purpose", "overview", "story", "deployra"],
        paragraphs: [
          "Shipping a modern full-stack application today is unnecessarily fragmented. Even a simple SaaS app forces developers to juggle GitHub for code and Pull Requests, Vercel or Netlify for the frontend, Render or Railway for the backend API, Cloudflare for DNS, external tools for logging and Core Web Vitals, separate cron uptime pingers, security scanners, and isolated Docker containers for running AI-written scripts.",
          "Worse, those tools don't talk to each other automatically. Teams waste hours debugging broken `localhost` API URLs during deployment, fighting CORS errors after frontend URLs change, digging through blind timestamps because frontend requests have no link to backend traces, or dealing with AI coding assistants that guess package imports and suggest syntax-broken Pull Request patches.",
          "DeployAI was built to solve this in one clean workspace: keeping your existing cloud accounts in your ownership while automating wiring, deep ClickHouse observability, WAF protection, verified AI engineering workflows, and isolated sandboxes together.",
        ],
        table: {
          headers: ["Pain Point Without DeployAI", "How DeployAI Solves It Automatically"],
          rows: [
            ["Hardcoding URLs & manual copy-pasting between Frontend and Backend hosts", "Deploys Backend first, extracts live URL, injects it into Frontend build, and syncs CORS origin automatically"],
            ["Blind crashes across 6 separate monitoring, APM & log dashboards", "One @swapnil454/tracepilot SDK links browser clicks, Session Replays, OTel traces, CPU flamegraphs & logs via traceId"],
            ["Hallucinated AI code reviews that invent nonexistent files or break builds", "Anchors diffs to real GitHub hunks, checks package.json dependencies & validates AST syntax before showing fixes"],
            ["Running untrusted LLM-generated code on your laptop safely", "Launches gVisor / MicroVM containers with Air-Gapped (internet-blocked) mode & 5m idle auto-shutoff"],
            ["Reconfiguring Nginx/WAF proxies separately per language", "Unified Firewall policy dashboard defending Express, Next.js Edge, Python, Java, Go & Frontend SPAs live"],
          ],
        },
      },
      {
        id: "who-it-helps",
        heading: "2. Who DeployAI Is Built For & Key Use Cases",
        keywords: ["users", "founders", "teams", "devops", "use cases"],
        paragraphs: [
          "Whether you are shipping your first full-stack MVP solo or running production microservices with a team, DeployAI adapts cleanly without forcing heavy config files:",
        ],
        bullets: [
          "Solo Founders & Full-Stack Builders: Go from a raw GitHub monorepo (`/client` + `/server`) to encrypted secrets, custom HTTPS domains, analytics, and automated error alerts in minutes.",
          "Frontend & Next.js Teams: Audit live Open Graph previews on every release, measure mobile vs desktop Core Web Vitals (`LCP`, `INP`, `CLS`), and inspect DOM Session Replays when users hit bugs.",
          "Backend & SRE Engineers: Trace slow API endpoints in distributed Gantt waterfalls, pinpoint CPU bottlenecks with Continuous Profiling flamegraphs, enforce 99.9% SLO error budgets, and schedule 1-minute HTTP/TCP/Ping/DNS/UDP probes.",
          "Security & AI-First Workflows: Scan repositories manually for multi-file security vulnerabilities and CVEs, review open PRs line-by-line, and test risky edits inside air-gapped Cloud Sandboxes.",
        ],
      },
      {
        id: "what-we-do",
        heading: "3. Complete Tour of Every Application Feature",
        keywords: ["application info", "features", "modules", "what deployai does", "all tools"],
        paragraphs: [
          "DeployAI organizes the entire application cleanly across five operational layers inside the left sidebar:",
        ],
        table: {
          headers: ["Application Area", "Modules & Sub-Features Included", "Zero SDK vs Optional SDK"],
          rows: [
            ["1. Multi-Cloud Deployments", "Stack Analysis, New Deployment Wizard, Frontend/Backend/Fullstack feeds, Build Logs, Resources, Source & Open Graph inspector, Durable Workflows", "Works with Zero SDK"],
            ["2. Secrets & Custom Domains", "AES-256 Encrypted Vault (Frontend/Backend/Shared scopes), Bulk .env Paste, Auto-Inject Live URLs, Domain SSL Verification & Domain Analytics", "Works with Zero SDK"],
            ["3. Logs, Rules & Infrastructure", "Live Runtime & Build Logs, Regex/Grok Pipeline Builder + Sandbox Tester, Log Error Alerts, Monitoring sweeps & 4 Maximizeable CPU/Mem/RPS charts", "Build & Health: Zero SDK · Runtime logs via SDK"],
            ["4. Zero-Code Observability Suite", "Service Topology map, Custom Dashboards + Add Widget, Trace Analysis, CPU Flamegraphs, RUM Vitals, DOM Session Replays, Correlated Logs, Issues, Alerts, Incidents, Status Pages & SLOs", "Install @swapnil454/tracepilot (or 1-click PR)"],
            ["5. Web Analytics & Speed Insights", "Cookieless visitor traffic, countries/OS/referrers + Real Experience Score (RES) & Core Web Vitals with instant Mobile/Desktop & Route filters", "1-click Setup PR or <SpeedInsights />"],
            ["6. Web Application Firewall (WAF)", "7 control tabs (Overview Kill-Switch, Priority Rule Builder, Audit Log, Bot & AI Crawler Management, Page Integrity script audit, Traffic charts, Persistent IP Ban/Bypass)", "Express / Next.js / SPA SDK or Policy API"],
            ["7. AI Agent & Deep Security", "Manual AST-Validated PR Code Reviews, Grouped Agent Chat (Today/Yesterday/7d history + 7 live repo tools), Cross-File Security Scans & Persistent CVE Ledger + 1-click Fix PR", "Works with Zero SDK"],
            ["8. Cloud Sandboxes & Uptime Cron", "Modal gVisor/MicroVM workspaces (AI Agent, Code Runner, Interactive PTY, Files, HTTPS Previews, Git Changes, 30-day Snapshots) + 1-min Uptime Cron Jobs, Maintenance, Team Workspaces & MCP", "Works with Zero SDK"],
          ],
        },
      },
      {
        id: "how-it-works",
        heading: "4. How DeployAI Works Step-by-Step (End-to-End Flow)",
        keywords: ["how it works", "workflow", "lifecycle", "step by step"],
        paragraphs: [
          "Every feature anchors cleanly around your GitHub Project so setup only happens once:",
        ],
        steps: [
          "Connect Accounts in Settings: Authorize GitHub via 1-click OAuth and link your cloud provider tokens (Vercel/Netlify for frontend, Render/Railway for backend, Cloudflare for DNS). All tokens are encrypted via AES-256-GCM.",
          "Import & Auto-Analyze Repository: Pick your repository and branch. DeployAI inspects root directories (`/client`, `/server`), detects frameworks, and prefills build & start commands cleanly.",
          "Add Secrets & Auto-Inject Live URLs: Paste `.env` values once. During full-stack deploys, DeployAI boots your backend, grabs its live URL, feeds it to your frontend build, and updates CORS origins automatically.",
          "Optional 1-Click SDK Instrumentation: Click Setup SDK inside Speed Insights, Analytics, or Firewall to open an automated PR adding `@swapnil454/tracepilot`, then verify detection cleanly.",
          "Operate with Confidence: Watch live ClickHouse traces, flamegraphs & Session Replays, block abuse with WAF rules, run manual PR Code Reviews & Security Scans, test ideas inside isolated Sandboxes, and get 1-minute Uptime alerts in Slack, Discord, or PagerDuty.",
        ],
      },
      {
        id: "architecture-overview",
        heading: "5. Technical Architecture & Storage Design",
        keywords: ["architecture", "diagram", "clickhouse", "mongodb", "postgres", "ingestor", "gemini", "modal"],
        paragraphs: [
          "Instead of forcing all workloads into one slow database, DeployAI splits responsibilities across purpose-built engines so dashboards stay responsive even under high traffic:",
        ],
        codeBlock: {
          filename: "DeployAI End-to-End Architecture",
          language: "text",
          code: `GitHub Repository (owner/saas-app)
   ├── Deployment & Control Plane (Node.js + MongoDB AES-256 Vault + WorkflowRun)
   │      ├── Analyzes monorepos -> Decrypts Env Vars -> Orchestrates Vercel/Netlify/Render/Railway
   │      └── Automatically purges bounded telemetry logs via 30-day MongoDB TTL indexes
   ├── Real-Time Telemetry Ingestor & ClickHouse Analytics Engine
   │      ├── Receives W3C OTel traces, Core Web Vitals, RUM, pprof CPU profiles, rrweb sessions & logs
   │      └── Serves sub-second Mobile/Desktop/Route filters, Service Topology & Custom Widgets
   ├── Distributed Uptime Cron & Reliability Engine (PostgreSQL + Status Pages + MCP)
   │      └── Executes 1-min HTTP/Ping/TCP/DNS/UDP probes -> Fires Slack/Discord/HMAC Webhooks
   └── AI Verification & Isolated Execution Plane (Gemini + AST Validator + Modal Sandboxes)
          ├── Code Reviews & Security Scans -> Validates real syntax + imports before Fix PR creation
          └── Cloud Sandboxes -> Runs AI agents, live previews & air-gapped scripts on gVisor / MicroVM`,
        },
      },
      {
        id: "zero-lock-in",
        heading: "6. Zero Vendor Lock-In & Built-In Safety Guards",
        keywords: ["security", "lock-in", "aes-256", "ttl", "quotas", "fail-open"],
        paragraphs: [
          "You never hand over ownership of your infrastructure or lock your code into a proprietary runtime:",
        ],
        bullets: [
          "Full Cloud Ownership: Projects deploy directly into your own Vercel, Netlify, Render, Railway, and Cloudflare accounts. If you ever turn off DeployAI, your running apps stay live cleanly.",
          "Fail-Open & Bounded Memory WAF: DeployAI's firewall SDK caps in-memory rate counters (`8,192` keys) and log queues (`500` items), so traffic floods never cause server memory spikes or outages.",
          "Manual-Trigger AI Cost Control: Heavy repository scans and PR Code Reviews run manually on demand (unless you opt into webhooks), and AiUsage collections enforce strict 30-day TTL cleanup.",
          "Protected Cloud Sandboxes: Containers enforce hard limits (`3` active sandboxes max, `30m` max lifetime, `5m` idle auto-stop, and ephemeral env vars never saved to MongoDB).",
        ],
      },
      {
        id: "complete-feature-map",
        heading: "7. Dashboard Navigation, Shortcuts & Recommended Reading Order",
        keywords: ["sidebar", "shortcuts", "find", "navigation", "reading order", "where to start"],
        paragraphs: [
          "Press `F` anywhere inside the Dashboard to jump to any project or tool using Quick Find. Press `Ctrl + K` (or `Cmd + K`) anywhere in Documentation to search all guides, exact form fields, and copy-ready code examples. Follow this recommended reading order if you are brand new:",
        ],
        table: {
          headers: ["Step", "Recommended Guide", "What You Will Accomplish"],
          rows: [
            ["1", "Provider Integrations (/docs/integrations)", "Connect GitHub OAuth + Vercel / Render / Netlify / Railway / Cloudflare tokens cleanly"],
            ["2", "Deploy Your First Project", "Launch your first Full-Stack or Frontend/Backend repo with Auto-Inject Live URLs"],
            ["3", "SDK & Feature Quick Start", "Add @swapnil454/tracepilot in 2 minutes for traces, Speed Insights, Session Replays & WAF"],
            ["4", "Web Application Firewall & Uptime Cron", "Set up brute-force rate limiting rules and 1-minute uptime alerts to Slack/Discord"],
            ["5", "Agent Code Reviews, Security & Sandboxes", "Run your first codebase security scan, review an open PR, or test code inside Modal Sandboxes"],
          ],
        },
        callout: {
          tone: "tip",
          title: "Exact Form Guides Included on Every Page",
          body: "Not sure what to enter in any modal? Every feature doc includes a green Exact Form Example box listing exact UI field labels, plain-English descriptions, and working sample values.",
        },
      },
    ],
  },
  {
    slug: "deploy-first-project",
    category: "GET STARTED",
    breadcrumbGroup: "LEARN DEPLOYAI",
    title: "Deploy Your First Project",
    lead: "Follow this clear walkthrough to deploy a real Full-Stack project (React/Next.js frontend + Node.js Express backend) from GitHub to production — including every form field, secret, and common error fix.",
    youWillLearn: [
      "Preparing your server `PORT` and `CORS` so cloud providers accept traffic",
      "Connecting GitHub + Vercel/Netlify/Render/Railway inside Settings",
      "Filling out the New Deployment Wizard step-by-step",
      "Adding secrets and turning on Dynamic URL Injection so Frontend & Backend auto-connect",
      "Verifying Build Logs, Resources, Source & Open Graph after deploy",
    ],
    dashboardPath: "/dashboard/new-deployment",
    sections: [
      {
        id: "sample-monorepo",
        heading: "1. Two Quick Code Checks Before You Deploy",
        keywords: ["cors", "port", "express", "vite", "monorepo", "first deploy", "localhost"],
        paragraphs: [
          "Before deploying a backend server on Render or Railway, check two small lines in your code so it does not time out or fail CORS in the browser:",
          "First, always listen on `process.env.PORT` with host `'0.0.0.0'` (cloud hosts inject a dynamic port automatically). Second, allow `process.env.CLIENT_URL` in your CORS config so your live frontend URL can call your API.",
        ],
        codeBlock: {
          filename: "server/src/index.js (Backend Readiness Pattern)",
          language: "javascript",
          code: `import express from "express";
import cors from "cors";

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\\/$/, ""));

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.get("/health", (req, res) => res.json({ status: "ok" }));

const port = process.env.PORT || 5000;
app.listen(port, "0.0.0.0", () => console.log("API listening on", port));`,
        },
      },
      {
        id: "new-deployment-form",
        heading: "2. Step-by-Step: Filling the New Deployment Wizard",
        keywords: ["new deployment", "wizard", "branch", "analyze repository", "deploy form"],
        paragraphs: [
          "Open New Deployment from the top navbar (`+ Create New`) or sidebar. The wizard walks through 4 clean steps: Repository -> Branch -> Analysis -> Deploy.",
        ],
        formExamples: [
          {
            formName: "New Deployment Wizard (4 Steps)",
            whereToOpen: "Top Header -> + Create New (or /dashboard/new-deployment)",
            summary: "Example values when importing a standard React (/client) + Express (/server) monorepo:",
            fields: [
              { field: "Step 1 · Search repositories...", meaning: "Pick the GitHub repository you want to deploy", example: "your-username/acme-feedback" },
              { field: "Step 2 · Branch", meaning: "Choose the Git branch to build from", example: "main" },
              { field: "Step 3 · Analysis", meaning: "DeployAI scans your folders & package.json automatically", example: "Detects Fullstack Monorepo (Vercel + Render)" },
              { field: "Step 4 · Confirm Settings", meaning: "Verify root directories (`client` & `server`) and click Deploy", example: "Frontend Root: client | Backend Root: server" },
            ],
            submitNote: "Click Launch / Deploy Project -> Watch live logs until status changes to Deployed.",
          },
        ],
      },
      {
        id: "step-configure-env",
        heading: "3. Connecting Frontend & Backend URLs Without Guessing",
        keywords: ["auto-inject", "vite_api_url", "client_url", "env", "secrets"],
        paragraphs: [
          "You don't know your live `.onrender.com` or `.vercel.app` domain before deploying. Use DeployAI's Auto-Inject URL checkboxes inside Environment Variables: DeployAI builds your Backend first, copies its live URL into your Frontend (`VITE_API_URL` or `NEXT_PUBLIC_API_URL`), builds your Frontend, and pushes the Frontend URL back into Backend `CLIENT_URL`.",
        ],
        codeBlock: {
          filename: "Copy into Bulk .env Import Tab",
          language: "dotenv",
          code: `# Backend variables (Scope: Backend)
MONGO_URI=mongodb+srv://app_user:password@cluster.mongodb.net/acme
JWT_SECRET=9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e
CLIENT_URL=https://placeholder.local            # Enable: Auto-inject live Frontend URL

# Frontend variables (Scope: Frontend)
VITE_API_URL=https://placeholder.local          # Enable: Auto-inject live Backend URL`,
        },
        callout: {
          tone: "warning",
          title: "Why Frontend Env Changes Need a Rebuild",
          body: "Vite (`VITE_*`) and Next.js (`NEXT_PUBLIC_*`) bake public environment variables directly into JavaScript during build time. Whenever you edit one later, click Save & Redeploy instead of Save alone.",
        },
      },
      {
        id: "step-verify-deploy",
        heading: "4. Checking Logs, Resources & Common Errors",
        keywords: ["logs", "resources", "open graph", "cors error", "502", "troubleshooting"],
        paragraphs: [
          "Once Deployed appears, click the deployment row to check Logs, Resources (copy your live links), Source (confirm exact commit), and Open Graph (verify share preview image/title).",
        ],
        table: {
          headers: ["Problem Seen", "Why It Happened", "Simple Fix"],
          rows: [
            ["CORS blocked in browser", "Backend CLIENT_URL missing https:// or has trailing slash", "Turn on Auto-Inject Frontend URL on CLIENT_URL and Save & Redeploy"],
            ["502 Bad Gateway / Timeout", "Server ignored process.env.PORT or listened only on 127.0.0.1", "Change listen call to app.listen(process.env.PORT || 5000, '0.0.0.0')"],
            ["Frontend still calls localhost", "Env key lacks VITE_ or NEXT_PUBLIC_ prefix", "Rename variable with proper public prefix and choose Save & Redeploy"],
          ],
        },
      },
    ],
  },
  {
    slug: "quick-start",
    category: "GET STARTED",
    breadcrumbGroup: "LEARN DEPLOYAI",
    title: "SDK & Feature Quick Start",
    lead: "Add `@swapnil454/tracepilot` cleanly using either the 1-Click Setup PR button inside the dashboard or manual `npm install` to unlock Analytics, Speed Insights, Traces, CPU Profiling, Session Replays, and Firewall protection.",
    youWillLearn: [
      "Installing via 1-Click Setup SDK Pull Request + Verify Setup check",
      "Every exact export path inside `@swapnil454/tracepilot`",
      "Copy-paste Frontend (`<TracePilotProvider>` & `<SpeedInsights />`) + Backend Express templates",
      "How to verify samples locally in Chrome DevTools in 30 seconds",
    ],
    dashboardPath: "/dashboard/speed-insights",
    sections: [
      {
        id: "install-sdk-pkg",
        heading: "1. Easy Setup PR vs Manual Install",
        keywords: ["npm install", "tracepilot", "setup sdk", "verify setup", "pull request"],
        paragraphs: [
          "Inside Analytics, Speed Insights, Observability, or Firewall, click SDK Setup (or Setup SDK). DeployAI inspects your repo automatically and opens a ready-to-merge Pull Request adding `@swapnil454/tracepilot` cleanly with your Project ID.",
          "Prefer installing manually? Run the npm command below, add the snippet for your framework, deploy, and click Verify Setup. Once verified, setup prompts disappear automatically — and re-appear only if someone removes the SDK code later.",
        ],
        codeBlock: {
          filename: "Terminal",
          language: "bash",
          code: `npm install @swapnil454/tracepilot@latest`,
        },
      },
      {
        id: "subpath-exports",
        heading: "2. Which Import Path Goes Where",
        keywords: ["next", "react", "express", "speed-insights", "firewall", "edge", "exports"],
        paragraphs: [
          "Each framework has its own lightweight import so browser bundles stay fast and small:",
        ],
        table: {
          headers: ["Import Path", "Put In File", "What Functions Exist"],
          rows: [
            ["@swapnil454/tracepilot/react", "Frontend main.tsx / Providers.tsx", "<TracePilotProvider token=\"...\" />, useTracePilot(), <ErrorBoundary>"],
            ["@swapnil454/tracepilot/speed-insights", "Frontend RootLayout / App.tsx", "<SpeedInsights projectId=\"...\" />, injectSpeedInsights()"],
            ["@swapnil454/tracepilot/express", "Backend index.js / app.js", "initExpressObservability(), observabilityMiddleware(), errorObservabilityMiddleware()"],
            ["@swapnil454/tracepilot/firewall", "Express app.js, Next middleware.ts, or SPA", "createFirewallMiddleware(), withFirewall(), initBrowserFirewallShield()"],
            ["@swapnil454/tracepilot/next", "Next.js instrumentation.ts", "registerOTel(), withMiddlewareObservability, withRouteObservability"],
            ["@swapnil454/tracepilot", "Anywhere (Node / Helper utils)", "withSpan(), track(), captureError(), ContinuousProfiler"],
          ],
        },
      },
      {
        id: "frontend-sdk-example",
        heading: "3. Copy-Paste Frontend & Backend Snippets",
        keywords: ["tracepilotprovider", "speedinsights", "initexpressobservability", "createfirewallmiddleware"],
        paragraphs: [
          "Find your Project ID at the top of Project Overview (or inside the Setup modal) and drop these snippets into your client and server:",
        ],
        codeBlock: {
          filename: "Frontend (Providers.tsx) + Backend (server/index.js)",
          language: "tsx",
          code: `// ── FRONTEND ─────────────────────────────────────────────────────────────
import { TracePilotProvider, ErrorBoundary } from "@swapnil454/tracepilot/react";
import { SpeedInsights } from "@swapnil454/tracepilot/speed-insights";

export function Providers({ children }: { children: React.ReactNode }) {
  const projectId = process.env.NEXT_PUBLIC_TRACEPILOT_PROJECT_ID || import.meta.env.VITE_TRACEPILOT_PROJECT_ID;
  return (
    <ErrorBoundary>
      <TracePilotProvider token={projectId} serviceName="web-client" enableSessionReplay={true}>
        {children}
        <SpeedInsights projectId={projectId} />
      </TracePilotProvider>
    </ErrorBoundary>
  );
}

// ── BACKEND (initExpressObservability MUST stay near top of file) ─────────
import { initExpressObservability, observabilityMiddleware, errorObservabilityMiddleware } from "@swapnil454/tracepilot/express";
import { createFirewallMiddleware } from "@swapnil454/tracepilot/firewall";
import { ContinuousProfiler } from "@swapnil454/tracepilot";
import express from "express";

initExpressObservability();
const app = express();
app.use(createFirewallMiddleware({ projectId: process.env.DEPLOYAI_PROJECT_ID }));
app.use(observabilityMiddleware());
// ... your API routes here ...
app.use(errorObservabilityMiddleware()); // MUST be last after routes
new ContinuousProfiler({ serviceName: "core-api" }).start();`,
        },
      },
      {
        id: "local-sdk-verification",
        heading: "4. How to Check Everything Works Locally",
        keywords: ["local test", "samples", "beacon", "adblocker", "debug"],
        paragraphs: [
          "Browsers send `LCP`, `CLS`, and `INP` batches when you click on the page or switch browser tabs so page loading stays instant:",
        ],
        steps: [
          "Pass `debug={true}` on `<SpeedInsights projectId={...} debug />` while testing locally to print captured vitals in Browser Console.",
          "Open your app tab, click anywhere on a button/link, then switch to another browser tab for 1 second to trigger immediate `sendBeacon` delivery.",
          "Check Chrome DevTools -> Network tab for `/v1/vitals` or `/v1/traces` returning `200`/`204`. (Disable Brave Shields / ad-blockers if localhost requests show blocked.)",
        ],
      },
    ],
  },
  {
    slug: "projects",
    category: "CORE PLATFORM",
    breadcrumbGroup: "CORE PLATFORM",
    title: "Projects & Configure Deployment Form",
    lead: "Manage imported repositories, review automatic stack analysis, and edit build commands, root directories, and hosting providers anytime using the Configure Deployment form.",
    youWillLearn: [
      "What Stack Analysis detects automatically across monorepos and single apps",
      "Every field inside Configure Deployment (`/dashboard/projects/[id]/configure`) with filled examples",
      "Using Project Overview, Routes, Errors & Traces sub-pages",
      "Switching global vs single-project view from the Header Switcher",
    ],
    dashboardPath: "/dashboard/projects",
    sections: [
      {
        id: "framework-detection",
        heading: "1. Automatic Stack Detection Defaults",
        keywords: ["monorepo", "stack analysis", "vite", "nextjs", "fastapi", "springboot", "nestjs"],
        paragraphs: [
          "DeployAI inspects folder structure (`client/`, `server/`, `apps/*`), `package.json`, `requirements.txt`, `go.mod`, and framework configs automatically:",
        ],
        table: {
          headers: ["Detected Stack", "Recommended Host", "Build / Install Command", "Output / Start Command"],
          rows: [
            ["Next.js App / Pages Router", "Vercel", "npm run build", ".next"],
            ["React + Vite / Vue / Astro", "Vercel or Netlify", "npm run build", "dist"],
            ["Express / NestJS / Fastify API", "Render or Railway", "npm install", "npm start"],
            ["Python FastAPI / Flask", "Render or Railway", "pip install -r requirements.txt", "uvicorn main:app --host 0.0.0.0 --port $PORT"],
          ],
        },
      },
      {
        id: "configure-deployment-form",
        heading: "2. Configure Deployment Form (Exact Field Guide + Example)",
        keywords: ["configure deployment", "frontend hosting", "backend hosting", "root directory", "build command", "start command"],
        paragraphs: [
          "Open any project -> Configure (`/dashboard/projects/[id]/configure`) whenever you rename folders (`frontend` -> `web`), switch build tools (`npm` -> `pnpm`), or change hosting providers:",
        ],
        formExamples: [
          {
            formName: "Configure Deployment — Platform & Build Settings",
            whereToOpen: "Sidebar -> Projects -> Click Project -> Configure (/dashboard/projects/[id]/configure)",
            summary: "Filled example for a TypeScript React Vite + Node.js Express monorepo hosted on Vercel + Render:",
            fields: [
              { field: "Frontend Hosting", meaning: "Cloud host for static/SSR web app (`None`, `Vercel`, `Netlify`)", example: "Vercel (Recommended)" },
              { field: "Backend Hosting", meaning: "Cloud host for API/worker container (`None`, `Render`, `Railway`)", example: "Render (Recommended)" },
              { field: "Frontend · Root Directory", meaning: "Subfolder holding frontend `package.json` (`/` if single app)", example: "client" },
              { field: "Frontend · Build Command", meaning: "Command run to bundle static HTML/JS/CSS", example: "npm run build" },
              { field: "Frontend · Output Directory", meaning: "Folder created after build finishes (`dist`, `.next`, `build`)", example: "dist" },
              { field: "Backend · Root Directory", meaning: "Subfolder holding backend server (`/` if single app)", example: "server" },
              { field: "Backend · Build/Install Command", meaning: "Command run before booting backend", example: "npm install" },
              { field: "Backend · Start Command", meaning: "Long-running server command binding `$PORT`", example: "node src/server.js" },
            ],
            submitNote: "Click Save & Deploy at top right to apply updated commands and start a fresh build right away.",
          },
        ],
      },
      {
        id: "project-overview-cockpit",
        heading: "3. Project Context Switcher & Overview Pages",
        keywords: ["overview", "routes", "errors", "traces", "all projects", "header switcher"],
        paragraphs: [
          "Use the top-left `All Projects` dropdown to focus the entire dashboard on one project cleanly. When a project is selected, sidebar links automatically carry that Project ID to Environment Variables, Firewall, Agent, Security Scans, and Sandboxes — and selecting `All Projects` returns to workspace-wide totals.",
        ],
      },
    ],
  },
  {
    slug: "deployments",
    category: "CORE PLATFORM",
    breadcrumbGroup: "CORE PLATFORM",
    title: "Deployments (Frontend, Backend & Fullstack)",
    lead: "Track every Frontend, Backend, and paired Fullstack rollout cleanly with streaming logs, provider badges, Resources links, Source commits, live Open Graph previews, and AI build failure diagnosis.",
    youWillLearn: [
      "Using Frontend, Backend & Fullstack feeds under Deployments",
      "What every status means (`Queued` -> `Building` -> `Deploying` -> `Deployed` / `Failed`)",
      "Auditing all 4 Deployment Detail tabs: Logs, Resources, Source, and Open Graph",
      "Fixing failed builds in one click with AI Error Analysis & Fix PRs",
    ],
    dashboardPath: "/dashboard/deployments/fullstack",
    sections: [
      {
        id: "deployment-categories",
        heading: "1. Frontend, Backend & Fullstack Deployment Views",
        keywords: ["frontend", "backend", "fullstack", "redeploy", "vercel", "render", "netlify", "railway"],
        paragraphs: [
          "Deployments stays expanded in your sidebar into Frontend (`/dashboard/deployments/frontend`), Backend (`/dashboard/deployments/backend`), and Fullstack (`/dashboard/deployments/fullstack`). Each card displays clear inline provider badges (`Vercel`, `Netlify`, `Render`, `Railway`) next to deployment duration, branch, and commit title.",
        ],
      },
      {
        id: "inspector-tabs",
        heading: "2. The 4 Deployment Detail Tabs Explained",
        keywords: ["open graph", "og:image", "twitter:card", "resources", "source", "build logs"],
        paragraphs: [
          "Click any deployment card (`/dashboard/deployments/[id]`) to inspect four deep tabs:",
        ],
        table: {
          headers: ["Tab Name", "What You See Inside", "Everyday Use Case"],
          rows: [
            ["Logs", "Line-by-line npm install, compiler build & container startup logs with Copy & error highlights", "Find exact missing modules, TypeScript lines, or crash stack traces"],
            ["Resources", "Frontend & Backend provider logos, active live HTTPS URLs & service details", "Verify provisioned infrastructure & open production site URLs"],
            ["Source", "Git branch name, commit SHA, author handle, commit message & command snapshot", "Confirm exact code revision & build overrides used"],
            ["Open Graph", "Server-fetched `og:title`, `og:description`, `og:image`, `twitter:card` & live social share card preview", "Verify X, LinkedIn, WhatsApp & Discord links render properly"],
          ],
        },
      },
      {
        id: "open-graph-deep-dive",
        heading: "3. Fixing Missing Tags in the Open Graph Tab",
        keywords: ["og:title", "og:description", "og:image", "twitter:card", "social preview"],
        paragraphs: [
          "If the Open Graph tab shows a missing image or blank description, add complete `openGraph` and `twitter` metadata inside Next.js `app/layout.tsx` (or `<meta property=\"og:...\">` tags inside `index.html`) and redeploy:",
        ],
        codeBlock: {
          filename: "client/app/layout.tsx (Clean Open Graph Setup)",
          language: "tsx",
          code: `export const metadata = {
  metadataBase: new URL("https://acme.example.com"),
  title: "Acme Feedback — Customer Roadmaps",
  description: "Collect, prioritize, and ship customer ideas in minutes.",
  openGraph: {
    title: "Acme Feedback",
    description: "Collect, prioritize, and ship customer ideas in minutes.",
    images: [{ url: "/og-cover.png", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
};`,
        },
      },
      {
        id: "example-failed-build-recovery",
        heading: "4. Recovering Failed Builds with AI Analysis",
        keywords: ["failed build", "ai analysis", "fix pr", "deployment analysis"],
        paragraphs: [
          "When a build exits with status `Failed`, click Analyze Error with AI inside the deployment's Logs tab. DeployAI reads the compiler failure, inspects matching repository files, explains the fix in simple terms, and lets you open a syntax-checked Fix PR directly on GitHub.",
        ],
      },
    ],
  },
  {
    slug: "environments",
    category: "CORE PLATFORM",
    breadcrumbGroup: "CORE PLATFORM",
    title: "Environment Variables (Add & Paste .env Forms)",
    lead: "Add encrypted secrets one-by-one or bulk-import full `.env` files across Frontend, Backend, and Shared scopes, wire live deployment URLs automatically, and choose between `Save` and `Save & Redeploy`.",
    youWillLearn: [
      "Viewing all project variables globally (`/dashboard/environments`) vs single-project (`/dashboard/environments/[projectId]`)",
      "Filling out every field in the Add Environment Variable Modal with real examples",
      "Using the Bulk Paste `.env` Importer safely",
      "When to click `Save` vs `Save & Redeploy` vs `Cancel`",
    ],
    dashboardPath: "/dashboard/environments",
    sections: [
      {
        id: "add-env-form-guide",
        heading: "1. Add Environment Variable Modal (Exact Form Guide)",
        keywords: ["add environment variable", "key", "value", "service scope", "variable type", "environments", "auto-inject"],
        paragraphs: [
          "Open Environment Variables (`/dashboard/environments` or click a specific project) and click Add Variable. Fill out the fields as shown below:",
        ],
        formExamples: [
          {
            formName: "Add / Edit Environment Variable Modal",
            whereToOpen: "Sidebar -> Environment Variables -> + Add Variable",
            summary: "Example adding a protected backend JWT signing secret vs a public frontend API URL:",
            fields: [
              { field: "Key", meaning: "Exact uppercase env variable name read by `process.env` or `import.meta.env`", example: "JWT_SECRET   (or VITE_API_URL)" },
              { field: "Value", meaning: "Plain value — or turn on Auto-Inject Live URL toggle for deploy URLs", example: "super_strong_random_64char_secret_key" },
              { field: "Auto-Inject Live URL (Checkbox)", meaning: "Replaces value automatically with deployed Backend/Frontend HTTPS URL", example: "Checked ONLY on API/CORS URL keys (CLIENT_URL / VITE_API_URL)" },
              { field: "Service Scope", meaning: "`Frontend` (Vercel/Netlify), `Backend` (Render/Railway), or `Shared` (both)", example: "Backend (for JWT_SECRET) | Frontend (for VITE_API_URL)" },
              { field: "Environments", meaning: "Toggle `Production`, `Preview`, and/or `Development` tiers", example: "Production + Preview" },
              { field: "Variable Type", meaning: "`Secret` hides/masks characters at rest; `Config` displays readable non-sensitive text", example: "Secret (for DB/JWT keys) | Config (for public URLs)" },
            ],
            submitNote: "Choose Save (updates vault immediately with zero pending build) or Save & Redeploy (syncs to Vercel/Render + triggers immediate rollout), or Cancel.",
          },
        ],
      },
      {
        id: "paste-env-tab-guide",
        heading: "2. Paste .env Tab (Bulk Import Example)",
        keywords: ["paste .env", "bulk import", ".env", "comments", "export"],
        paragraphs: [
          "Switching tabs inside the Add Variable modal to Paste .env lets you paste your entire local `.env` file at once. Lines starting with `#` are skipped automatically and quotes around values are stripped cleanly:",
        ],
        formExamples: [
          {
            formName: "Bulk Paste .env Form",
            whereToOpen: "Add Environment Variable Modal -> Paste .env Tab",
            summary: "Paste multiple KEY=VALUE pairs, pick target Scope & Environments once, and import together:",
            fields: [
              { field: ".env Content Textarea", meaning: "One `KEY=value` per line (`# comments` ignored cleanly)", example: "DATABASE_URL=postgres://user:pass@host/db?sslmode=require" },
              { field: "Mask values as Secrets (Checkbox)", meaning: "Marks all imported keys hidden/masked in UI tables", example: "Checked for database & API keys" },
              { field: "Service Scope & Environments", meaning: "Applies scope (`Frontend` / `Backend` / `Shared`) and target tier to the batch", example: "Backend · Production" },
            ],
            submitNote: "Click Import Variables -> Review created rows -> Edit any URL row to turn on Dynamic URL Injection if needed.",
          },
        ],
        codeBlock: {
          filename: "Ready-to-Paste .env Sample",
          language: "dotenv",
          code: `DATABASE_URL="postgresql://neondb_owner:pass@ep-cool-rain.aws.neon.tech/neondb?sslmode=require"
JWT_SECRET=4b7c9d1e2f3a4b5c6d7e8f9a0b1c2d3e
STRIPE_WEBHOOK_SECRET=whsec_1234567890abcdef
NEXT_PUBLIC_API_URL=https://api.myapp.com`,
        },
      },
      {
        id: "env-common-bugs",
        heading: "3. Inline Actions: View, Edit, Delete & Redeploy",
        keywords: ["view", "edit", "redeploy", "next_public_", "vite_"],
        paragraphs: [
          "Every row inside the Environment Variables table includes one-click View/Reveal (eye icon for Secrets), Edit, Redeploy, and Delete buttons. Always remember: never store private keys (`JWT_SECRET`, `MONGO_URI`) with Scope `Frontend` because frontend bundlers embed client variables visibly in browser JS.",
        ],
      },
    ],
  },
  {
    slug: "domains",
    category: "CORE PLATFORM",
    breadcrumbGroup: "CORE PLATFORM",
    title: "Custom Domains, DNS & Domain Analytics",
    lead: "Attach custom domains (`example.com`, `app.example.com`, `api.example.com`), verify live DNS records without SSL loops, and track domain-only request metrics inside Domain Analytics.",
    youWillLearn: [
      "Filling out the Add Custom Domain Form cleanly (`Domain`, `Environment`, `Cloudflare Token`)",
      "Exact DNS records (`A`, `CNAME`, `TXT`) to enter at Cloudflare / GoDaddy / Namecheap",
      "Avoiding SSL pending errors with Cloudflare Proxy (Grey vs Orange Cloud)",
      "Checking traffic & status codes inside Domain Analytics",
    ],
    dashboardPath: "/dashboard/domains",
    sections: [
      {
        id: "add-custom-domain-form",
        heading: "1. Add Custom Domain Form (Exact Field Guide)",
        keywords: ["custom domain", "add domain", "environment", "production", "preview", "cloudflare token"],
        paragraphs: [
          "Open Domains (`/dashboard/domains`) -> click Add Domain, choose which project and environment should serve the hostname, and configure automated DNS or manual verification:",
        ],
        formExamples: [
          {
            formName: "Add Custom Domain Modal",
            whereToOpen: "Sidebar -> Domains -> + Add Domain (/dashboard/domains)",
            summary: "Example binding a custom production web domain (or API subdomain):",
            fields: [
              { field: "Domain Name", meaning: "Exact domain without `https://` or trailing `/`", example: "app.example.com   (or api.example.com)" },
              { field: "Environment Dropdown", meaning: "Target tier (`Production` for main site, `Preview` for staging branch)", example: "Production" },
              { field: "Project / Service Link", meaning: "Choose whether domain points to Frontend host or Backend API", example: "acme-feedback · Frontend (Vercel)" },
              { field: "Cloudflare API Token (Optional)", meaning: "Scoped DNS Edit token if you want DeployAI to create CNAME/A records automatically", example: "cf_... (Scoped Zone:DNS:Edit)" },
            ],
            submitNote: "Click Add Domain -> Copy any displayed DNS records -> Wait 1–5 mins -> Click Verify DNS.",
          },
        ],
      },
      {
        id: "dns-records-example",
        heading: "2. Exact DNS Records Table (Cloudflare / Namecheap / Route53)",
        keywords: ["cname", "a record", "txt record", "cloudflare", "ssl", "grey cloud"],
        paragraphs: [
          "If adding DNS records manually at your registrar or Cloudflare dashboard, mirror this table:",
        ],
        codeBlock: {
          filename: "DNS Records Example",
          language: "text",
          code: `Type  | Name / Host | Target / Value                   | Cloudflare Proxy | TTL
------|-------------|----------------------------------|------------------|-----
CNAME | app         | cname.vercel-dns.com             | DNS Only (Grey)  | Auto
A     | @           | 76.76.21.21                      | DNS Only (Grey)  | Auto
CNAME | api         | my-service.onrender.com          | DNS Only (Grey)  | Auto
TXT   | _deployai   | deployai-site-verify=<projectId> | N/A              | Auto`,
        },
        callout: {
          tone: "warning",
          title: "Cloudflare SSL Stuck? Keep Proxy Set to DNS Only First",
          body: "Keep Cloudflare's orange cloud turned OFF (Grey Cloud / DNS Only) while Vercel or Render completes Let's Encrypt TLS certificate issuance. Once Domains reports SSL Active, you may enable Orange Cloud with SSL mode Full (Strict).",
        },
      },
      {
        id: "domain-analytics",
        heading: "3. Per-Domain Analytics (/dashboard/domains/[id]/analytics)",
        keywords: ["domain analytics", "bandwidth", "requests", "cache", "4xx", "5xx"],
        paragraphs: [
          "Click Analytics on any verified domain row to monitor total HTTP requests, bandwidth served, 2xx/3xx/4xx/5xx status breakdowns, unique visitor IPs, and TLS certificate expiration cleanly separate from `.vercel.app` test traffic.",
        ],
      },
    ],
  },
  {
    slug: "workflows",
    category: "CORE PLATFORM",
    breadcrumbGroup: "CORE PLATFORM",
    title: "Deployment Workflows",
    lead: "Follow multi-stage WorkflowRuns (`WorkflowRun`) cleanly from secret decryption through backend deployment, automatic URL wiring, frontend bundling, and live readiness verification.",
    youWillLearn: [
      "How DeployAI orchestrates backend-first full-stack builds safely",
      "Inspecting individual stage status and execution duration",
      "Diagnosing and re-running failed workflow steps cleanly",
    ],
    dashboardPath: "/dashboard/workflows",
    sections: [
      {
        id: "why-workflows-matter",
        heading: "1. What Happens Inside a Multi-Stage WorkflowRun",
        keywords: ["workflowrun", "durable", "monorepo", "orchestration", "recovery"],
        paragraphs: [
          "A full-stack deploy coordinates five sequential steps: decrypting AES-256 secrets, booting your Backend service to obtain a live API URL, writing that URL into Frontend env vars, building the Frontend app, and updating Backend CORS headers. Persisting these steps in `WorkflowRun` guarantees partial deploys can be audited and recovered cleanly.",
        ],
      },
      {
        id: "workflow-pipeline-stages",
        heading: "2. Standard Stage Trace & Meaning",
        keywords: ["stages", "pipeline", "scheduler", "durationMs"],
        paragraphs: [
          "Open Workflows (`/dashboard/workflows`) to inspect timing for each stage:",
        ],
        table: {
          headers: ["Stage #", "Stage Key", "What Completed"],
          rows: [
            ["1", "decrypt_and_resolve_env", "AES-256 decrypts project variables & flags Auto-Inject targets"],
            ["2", "deploy_backend_render", "Builds Backend container, waits for port binding & extracts live URL"],
            ["3", "inject_live_backend_url", "Passes live Backend URL into Frontend VITE_API_URL / NEXT_PUBLIC_API_URL"],
            ["4", "deploy_frontend_vercel", "Builds and publishes Frontend bundle with live Backend URL baked in"],
            ["5", "verify_health_endpoint", "Confirms CORS sync and checks service HTTP health"],
          ],
        },
        codeBlock: {
          filename: "Sample WorkflowRun Status JSON",
          language: "json",
          code: `{
  "workflowId": "wf_91a2c8",
  "status": "completed",
  "stages": [
    { "name": "decrypt_and_resolve_env", "status": "completed", "durationMs": 42 },
    { "name": "deploy_backend_render", "status": "completed", "durationMs": 41800 },
    { "name": "inject_live_backend_url", "status": "completed", "durationMs": 115 },
    { "name": "deploy_frontend_vercel", "status": "completed", "durationMs": 33400 },
    { "name": "verify_health_endpoint", "status": "completed", "durationMs": 290 }
  ]
}`,
        },
      },
      {
        id: "workflow-troubleshooting",
        heading: "3. Recovering Failed or Stalled Workflow Stages",
        keywords: ["failed workflow", "stalled", "re-run", "token expired"],
        paragraphs: [
          "If a stage stops at Stage 2 or Stage 4, click the failed step inside Workflows to read the exact provider message (most commonly an expired Vercel/Render API token or a TypeScript compilation error). Fix the token in Settings or patch the code, then trigger a clean Redeploy.",
        ],
        table: {
          headers: ["Failed Stage", "Usual Cause", "How to Resolve Quickly"],
          rows: [
            ["Stage 1 (decrypt_and_resolve_env)", "Invalid or empty required secret placeholder", "Open Environment Variables -> verify keys & scopes"],
            ["Stage 2 (deploy_backend_render)", "Server crashed on boot or ignored $PORT / expired Render key", "Check Logs -> bind 0.0.0.0:$PORT -> rotate Render API Key if 401"],
            ["Stage 4 (deploy_frontend_vercel)", "Frontend compile error (`tsc` / Vite) or expired Vercel token", "Click Analyze Error with AI inside Deployments -> Apply Fix PR"],
          ],
        },
      },
    ],
  },
  {
    slug: "logs",
    category: "OBSERVABILITY & MONITORING",
    breadcrumbGroup: "OBSERVABILITY",
    title: "Logs, Log Rules (Regex/Grok) & Alert Forms",
    lead: "Inspect live runtime and build logs, turn messy text log lines into structured searchable fields with the Create Pipeline (Log Rule) form + Sandbox tester, and trigger error notifications with Log Alert Rules.",
    youWillLearn: [
      "Streaming & filtering runtime vs build logs across deployments",
      "Filling out every field in Create New Pipeline (Log Rule Form) with Regex & Grok examples",
      "Testing log rules in Pipeline Sandbox before activating them",
      "Filling out the Create New Log Alert Rule form (`Threshold`, `Window`, `Delivery Channel`, `Cooldown`)",
    ],
    dashboardPath: "/dashboard/log-rules",
    sections: [
      {
        id: "live-and-build-logs",
        heading: "1. Live Logs & Build Logs Viewer",
        keywords: ["logs", "severity", "search logs", "stderr", "json log"],
        paragraphs: [
          "Open Logs (`/dashboard/logs`) to watch runtime logs across services, or `/dashboard/logs/[projectId]/[deploymentId]` to view a specific deployment's build logs. Filter by severity (`ERROR`, `WARN`, `INFO`), search text, and expand rows to inspect attached metadata like `traceId`, `status`, and `duration_ms`.",
        ],
      },
      {
        id: "log-rules-form-guide",
        heading: "2. Create New Pipeline (Log Rule Form) — Exact Field Guide",
        keywords: ["log rules", "create new pipeline", "pipeline name", "pattern type", "regex", "grok", "pipeline sandbox", "test pattern"],
        paragraphs: [
          "Apps often output plain text like `level=error service=payments-api status=502 duration=1840ms`. Creating a Log Rule extracts values automatically so you can filter by `status >= 500` or `service = payments-api` cleanly.",
          "Open Sidebar -> Log Rules -> Select your Project (opens `/dashboard/projects/[id]/logs/settings`). Notice the built-in Quick Templates (`Nginx Access (Regex)`, `Nginx Access (Grok)`, `Structured App Log (Grok)`, `Key-Value Error (Regex)`) and clickable `Grok Chips` right under the Pattern box!",
        ],
        formExamples: [
          {
            formName: "Create New Pipeline (Log Rule Form) & Pipeline Sandbox",
            whereToOpen: "Sidebar -> Log Rules -> Select Project (/dashboard/projects/[id]/logs/settings)",
            summary: "Example parsing Nginx/Express access logs into queryable fields (`ip`, `method`, `path`, `status`):",
            fields: [
              { field: "Quick Templates (Optional)", meaning: "One-click starter template (`Nginx Access`, `Structured App Log`, `Key-Value Error`)", example: "Click Key-Value Error (Regex) or build custom below" },
              { field: "Pipeline Name", meaning: "Short readable name for this parser rule", example: "API Access & Latency Parser" },
              { field: "Pattern Type", meaning: "Pick `Native Regex (Named Groups)` or `Grok Syntax`", example: "Grok Syntax   (easier with clickable tokens)" },
              { field: "Pattern", meaning: "Extraction formula using `(?<name>...)` (Regex) or `%{TOKEN:name}` (Grok)", example: "%{TIMESTAMP_ISO8601:ts} \\[%{LOGLEVEL:severity}\\] trace=%{UUID:trace_id} latency=%{NUMBER:latency_ms}ms %{GREEDYDATA:detail}" },
              { field: "Sample Raw Log Line (Sandbox)", meaning: "Paste 1 real log line from your app to test extraction safely", example: "2026-12-12T10:15:42Z [ERROR] trace=550e8400-e29b-41d4-a716-446655440000 latency=482.5ms timeout" },
            ],
            submitNote: "Click Test Pattern first -> Confirm Extracted JSON Result shows clean keys -> Click Save Rule (you can reorder or Pause/Play rules anytime).",
          },
        ],
        codeBlock: {
          filename: "Extracted JSON Output Verified in Pipeline Sandbox",
          language: "json",
          code: `{
  "ts": "2026-12-12T10:15:42Z",
  "severity": "ERROR",
  "trace_id": "550e8400-e29b-41d4-a716-446655440000",
  "latency_ms": "482.5",
  "detail": "timeout"
}`,
        },
      },
      {
        id: "log-alert-form-guide",
        heading: "3. Create New Log Alert Rule Form (Exact Field Guide)",
        keywords: ["log alerts", "rule name", "severity", "threshold", "time window", "delivery channel", "cooldown"],
        paragraphs: [
          "Open `/dashboard/logs/[projectId]/settings/alerts` (or click Alert Settings inside Project Logs) to receive alerts automatically whenever error logs spike:",
        ],
        formExamples: [
          {
            formName: "Create New Log Alert Rule Form",
            whereToOpen: "Logs -> Select Project -> Settings -> Alerts (/dashboard/logs/[projectId]/settings/alerts)",
            summary: "Example paging Slack whenever 10+ Critical errors happen within 5 minutes (at most once per 15 mins):",
            fields: [
              { field: "Rule Name", meaning: "Friendly name shown in Slack/email notifications", example: "Critical Backend Crash Spike" },
              { field: "Severity", meaning: "`Any Severity`, `Critical`, `High`, `Medium`, or `Low`", example: "Critical" },
              { field: "Threshold (Errors)", meaning: "Minimum matching errors needed before alerting", example: "10" },
              { field: "Time Window (Minutes)", meaning: "How many minutes back to count errors", example: "5" },
              { field: "Delivery Channel", meaning: "`Dashboard Only`, `Email`, `Slack Webhook`, or `Generic Webhook`", example: "Slack Webhook" },
              { field: "Target URL or Email Address", meaning: "Your Slack incoming webhook URL or developer email address", example: "https://hooks.slack.com/services/T000/B000/XXXX" },
              { field: "Cooldown (Minutes)", meaning: "Quiet period after firing so you don't get spammed every minute", example: "15" },
            ],
            submitNote: "Click Save Rule -> Alerts begin evaluating matching incoming logs immediately.",
          },
        ],
      },
    ],
  },
  {
    slug: "monitoring",
    category: "OBSERVABILITY & MONITORING",
    breadcrumbGroup: "OBSERVABILITY",
    title: "Monitoring & Infrastructure",
    lead: "Watch service uptime, response latency, CPU usage, Memory footprint, request throughput, and error rates live across Monitoring and Infrastructure — with full-row Maximize charts and `/health-2` readiness checks.",
    youWillLearn: [
      "Checking live service uptime and triggering instant probes in Monitoring",
      "Using Maximize mode across the 4 Infrastructure telemetry charts",
      "Adding a proper non-caching `/health-2` endpoint so monitors never report fake 200 OKs",
      "Running AI Monitoring Analysis during slowdowns",
    ],
    dashboardPath: "/dashboard/monitoring",
    sections: [
      {
        id: "infrastructure-graphs",
        heading: "1. Monitoring & Maximizeable Infrastructure Charts",
        keywords: ["infrastructure", "maximize", "cpu", "memory", "latency", "p95", "error rate"],
        paragraphs: [
          "Monitoring (`/dashboard/monitoring` or `/dashboard/projects/[id]/monitoring`) sweeps live endpoints automatically every 30 minutes and lets you click Check Now anytime.",
          "Infrastructure (`/dashboard/infrastructure` or `/dashboard/projects/[id]/infrastructure`) renders 4 live charts: CPU Usage, Memory Usage, Request Volume, and Error Rate. Click the Maximize icon on any chart to expand it cleanly across the entire horizontal width of your screen.",
        ],
      },
      {
        id: "health-route-best-practice",
        heading: "2. Writing a Real `/health-2` Readiness Endpoint",
        keywords: ["health check", "health-2", "readiness", "postgres", "mongodb", "no-store"],
        paragraphs: [
          "Instead of monitoring `/` (heavy HTML) or static `res.send('ok')` routes that stay green even when your database crashes, add `/health-2` returning `503` if your DB disconnects:",
        ],
        codeBlock: {
          filename: "Express Readiness Endpoint (server/src/app.js)",
          language: "javascript",
          code: `app.get("/health-2", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const dbOk = await pingDatabase();
  res.status(dbOk ? 200 : 503).json({
    status: dbOk ? "healthy" : "degraded",
    uptime: process.uptime(),
    rssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
  });
});`,
        },
      },
      {
        id: "monitoring-ai-analysis",
        heading: "3. Running AI Monitoring Analysis During Latency Spikes",
        keywords: ["ai analysis", "latency spike", "503", "cpu spike", "memory leak"],
        paragraphs: [
          "Whenever CPU stays pinned near 100%, RSS memory climbs steadily after deploys, or p95 latency degrades, click Analyze with AI inside Monitoring or Infrastructure. DeployAI correlates recent deployments, status error rates, and route patterns into an immediate engineering checklist.",
        ],
      },
    ],
  },
  {
    slug: "observability",
    category: "OBSERVABILITY & MONITORING",
    breadcrumbGroup: "OBSERVABILITY",
    title: "Zero-Code Observability, Dashboards, Sessions & Settings",
    lead: "Complete plain-English guide to every Observability module — W3C Distributed Traces, Service Topology, Add Widget Custom Dashboards, Trace Analysis, CPU Profiling Flamegraphs, RUM, DOM Session Replays, Correlated Logs, and Project Observability Settings.",
    youWillLearn: [
      "Wiring end-to-end W3C tracing cleanly without manual span boilerplate",
      "Reading Service Topology maps, Trace Analysis waterfalls & D3 CPU Profiling flamegraphs",
      "Filling out the Custom Dashboard & Add Widget Form step-by-step with real examples",
      "Enabling, filtering & replaying user bugs in Session Replays (`/dashboard/observability/sessions`)",
      "Filling out Project Observability Settings (Error Threshold, P99 Alert, Channels, Data Retention)",
    ],
    dashboardPath: "/dashboard/observability/topology",
    sections: [
      {
        id: "otel-instrumentation",
        heading: "1. Zero-Code Tracing Setup (Frontend + Backend)",
        keywords: ["opentelemetry", "traceparent", "span", "w3c", "redaction", "sdk"],
        paragraphs: [
          "`<TracePilotProvider>` automatically tags browser fetch/XHR calls with standard W3C `traceparent` headers, and `observabilityMiddleware()` reads them on your API. One click in the browser links directly to backend route execution and child DB queries.",
        ],
        codeBlock: {
          filename: "Frontend (main.tsx) + Backend (index.js) Tracing Setup",
          language: "tsx",
          code: `// Frontend: wrap root app
<TracePilotProvider token={projectId} serviceName="storefront-web" enableSessionReplay={true}>
  <App />
</TracePilotProvider>

// Backend: initialize BEFORE routes
initExpressObservability();
const app = express();
app.use(observabilityMiddleware());
app.post("/api/checkout", async (req, res) => {
  const charge = await withSpan("stripe.charge", () => runCharge(req.body));
  res.json(charge);
});
app.use(errorObservabilityMiddleware());`,
        },
      },
      {
        id: "topology-analysis-profiling",
        heading: "2. Service Topology, Trace Analysis & CPU Profiling Flamegraphs",
        keywords: ["topology", "trace analysis", "profiling", "flamegraph", "pprof", "p99", "waterfall"],
        paragraphs: [
          "Once traffic flows, three visual tools pinpoint bottlenecks immediately:",
        ],
        table: {
          headers: ["Tool & Route", "Plain-English Purpose", "What to Click When Debugging"],
          rows: [
            ["Service Topology (/observability/topology)", "Auto-drawn map showing Web App -> APIs -> DBs with live Req/sec & latency", "Click any red/slow arrow to jump directly to failing route traces"],
            ["Trace Analysis (/observability/analysis)", "Shows p50 / p95 / p99 speeds across every API route", "Click any slow trace row to see the waterfall timeline + View Related Logs"],
            ["Continuous Profiling (/observability/profiling)", "D3 CPU Flamegraph showing exact slow JS functions & line numbers", "Click wide horizontal bars to zoom into expensive loops or JSON.stringify"],
          ],
        },
      },
      {
        id: "custom-dashboards-form",
        heading: "3. Custom Dashboards & Add Widget Form (Exact Field Guide)",
        keywords: ["dashboards", "add widget", "widget title", "event name", "chart type", "aggregation", "property to aggregate"],
        paragraphs: [
          "Want a custom chart for `Pro Plan Signups`, `Checkout Revenue`, or `Failed Logins`? Open Observability -> Dashboards (`/dashboard/observability/dashboards/[projectId]`), click Create Dashboard, open it, and click Add Widget:",
        ],
        formExamples: [
          {
            formName: "Add Widget Modal (Custom Observability Dashboard)",
            whereToOpen: "Observability -> Dashboards -> Open Dashboard -> Add Widget",
            summary: "Example creating a chart tracking total daily Checkout Revenue (or Signups):",
            fields: [
              { field: "Widget Title", meaning: "Display heading shown at top of chart card", example: "Pro Plan Signups (24h)" },
              { field: "Event Name (Exact Match)", meaning: "Exact event string passed to `track(\"...\")` (or autocomplete pick)", example: "User Signed Up   (or checkout_completed)" },
              { field: "Chart Type", meaning: "`Line Chart`, `Bar Chart`, or `Big Number` KPI card", example: "Line Chart" },
              { field: "Time Window", meaning: "Range of ClickHouse data (`Last 1 Hour`, `Last 24 Hours`, `Last 7 Days`)", example: "Last 24 Hours" },
              { field: "Aggregation", meaning: "`Count Total Events`, `Sum of Property`, `Average`, `Max`, or `Min`", example: "Count Total Events   (or Sum of Property)" },
              { field: "Property to Aggregate", meaning: "Shown when Sum/Avg/Max/Min picked — numeric key from event payload", example: "revenue   (only if tracking track('purchase', { revenue: 29 }))" },
            ],
            submitNote: "Click Save Widget -> Your chart renders live ClickHouse data immediately on the dashboard grid.",
          },
        ],
      },
      {
        id: "session-replays-guide",
        heading: "4. Session Replays Setup & Viewer Controls (/observability/sessions)",
        keywords: ["session", "session replay", "sessions", "rrweb", "enablesessionreplay", "errorboundary", "video replay"],
        paragraphs: [
          "Session Replays record lightweight visual DOM snapshots (`rrweb`, NOT screen video capture — passwords inside `<input type=\"password\">` stay hidden automatically). When a user reports 'the checkout button did nothing', open Observability -> Sessions to watch what they saw and clicked right before the error!",
        ],
        formExamples: [
          {
            formName: "Session Replay Setup & Dashboard Viewer Controls",
            whereToOpen: "Code: <TracePilotProvider /> · View: Sidebar -> Observability -> Sessions (/dashboard/observability/sessions/[projectId])",
            summary: "Exact settings required to record & inspect user sessions smoothly:",
            fields: [
              { field: "token (Prop on TracePilotProvider)", meaning: "Your DeployAI Project ID from Overview", example: "process.env.NEXT_PUBLIC_TRACEPILOT_PROJECT_ID" },
              { field: "serviceName (Prop)", meaning: "Frontend label shown in Topology & Session metadata", example: "\"storefront-web\"" },
              { field: "enableSessionReplay (Prop)", meaning: "Turns DOM replay capture ON (`false` by default to save bandwidth)", example: "enableSessionReplay={true}" },
              { field: "allowedCorsUrls (Prop)", meaning: "Optional regex array of API origins that receive `traceparent` links", example: "[/^https:\\/\\/api\\.myapp\\.com/]" },
              { field: "Sessions View Switcher (UI)", meaning: "Toggle between compact `List` rows and thumbnail `Grid` cards", example: "List (shows route, duration, timestamp & errors cleanly)" },
            ],
            submitNote: "Click any recorded session -> Use Play/Pause, 1x–4x speed, and Console / Network error tabs beside the video player.",
          },
        ],
      },
      {
        id: "project-observability-settings-form",
        heading: "5. Observability Settings Form (/dashboard/[projectId]/settings)",
        keywords: ["observability settings", "settings form", "error rate threshold", "p99 latency alert", "data retention", "notification channels"],
        paragraphs: [
          "Control project-wide anomaly alert thresholds and ClickHouse telemetry retention lifecycles inside Project Settings (`/dashboard/[projectId]/settings`):",
        ],
        formExamples: [
          {
            formName: "Observability Settings (Alert Rules & Data Retention)",
            whereToOpen: "Open Project -> Settings (/dashboard/[projectId]/settings)",
            summary: "Recommended production defaults for alerting and log/trace storage retention:",
            fields: [
              { field: "Error Rate Threshold (%)", meaning: "Alert when HTTP 5xx percentage rises above this number", example: "5" },
              { field: "P99 Latency Alert (ms)", meaning: "Alert when slowest 1% requests exceed this response duration (ms)", example: "2000" },
              { field: "Notification Channels", meaning: "Checkboxes for `Slack Webhook` and `Email Alerts`", example: "Slack Webhook: Checked · Email Alerts: Checked" },
              { field: "Distributed Traces Retention", meaning: "How long detailed request spans stay stored (`14`, `30`, or `90 days`)", example: "30 days" },
              { field: "Application Logs Retention", meaning: "How long raw stdout/stderr logs stay searchable (`7`, `14`, or `30 days`)", example: "14 days" },
              { field: "Aggregated Metrics", meaning: "Long-term rollup timeseries (`90 days Fixed`)", example: "90 days (Fixed)" },
            ],
            submitNote: "Click Save Changes -> Settings save immediately with confirmation indicator.",
          },
        ],
      },
      {
        id: "rum-and-correlated-logs",
        heading: "6. RUM Vitals & Correlated Trace Logs",
        keywords: ["rum", "correlated logs", "traceid", "spanid", "troubleshooting"],
        paragraphs: [
          "RUM (`/observability/rum`) shows real browser navigation & AJAX fetch timings across countries/browsers, while Correlated Logs (`/observability/logs`) displays runtime log lines scoped to an exact `traceId` + `spanId` so you never grep timestamps blindly.",
          "Tip: If backend traces ever look disconnected from browser calls, ensure your backend CORS header explicitly allows `traceparent, tracestate, baggage`.",
        ],
      },
    ],
  },
  {
    slug: "analytics-speed",
    category: "OBSERVABILITY & MONITORING",
    breadcrumbGroup: "OBSERVABILITY",
    title: "Analytics & Speed Insights",
    lead: "Understand real-user Google Core Web Vitals (`LCP`, `INP`, `CLS`, `FCP`, `TTFB`), Real Experience Score (`RES`), instant Device/Route filters, visitor Analytics, and `<SpeedInsights />` configuration.",
    youWillLearn: [
      "Using instant `Mobile / Desktop`, `P75 / P95 / P99`, and `Route` filters cleanly",
      "What good vs poor Google Core Web Vitals scores mean in simple words",
      "Configuring `<SpeedInsights />` props (`projectId`, `sampleRate`, `route`, `debug`, `beforeSend`)",
      "Tracking custom conversions (`track(\"...\")`) in Web Analytics",
    ],
    dashboardPath: "/dashboard/speed-insights",
    sections: [
      {
        id: "speed-insights-filters",
        heading: "1. Using Live Speed Insights Filters & AI Advice",
        keywords: ["speed insights", "mobile", "desktop", "p75", "p95", "p99", "res"],
        paragraphs: [
          "Speed Insights (`/dashboard/speed-insights`) charts real visitor experience directly from ClickHouse without fake numbers. Click `All Devices` -> `Mobile` or `Desktop` to see numbers update immediately for mobile vs desktop hardware, toggle `P75` (standard) / `P95` / `P99`, or click any page under Routes.",
        ],
      },
      {
        id: "core-web-vitals-table",
        heading: "2. Plain-English Core Web Vitals Reference",
        keywords: ["lcp", "inp", "cls", "fcp", "ttfb", "core web vitals"],
        paragraphs: [
          "Every visitor beacon grades cleanly against Google's thresholds:",
        ],
        table: {
          headers: ["Vital", "Plain Meaning", "Good (Green)", "Poor (Red)"],
          rows: [
            ["LCP", "How fast the main hero image or big title appears", "<= 2.5s", "> 4.0s"],
            ["INP", "How snappy buttons & inputs feel right when clicked", "<= 200ms", "> 500ms"],
            ["CLS", "How much elements unexpectedly jump around during load", "<= 0.10", "> 0.25"],
            ["FCP", "First paint showing anything besides blank screen", "<= 1.8s", "> 3.0s"],
            ["TTFB", "How fast your server/CDN sends the first response byte", "<= 800ms", "> 1.8s"],
          ],
        },
      },
      {
        id: "speed-insights-config-form",
        heading: "3. <SpeedInsights /> Options & Next.js / React Setup",
        keywords: ["<SpeedInsights />", "beforeSend", "sampleRate", "debug", "layout.tsx"],
        paragraphs: [
          "Configure these optional props when dropping `<SpeedInsights />` into your app layout:",
        ],
        formExamples: [
          {
            formName: "<SpeedInsights /> Component Props",
            whereToOpen: "client/app/layout.tsx (Next.js) or client/src/main.tsx (React Vite)",
            summary: "Props accepted by `@swapnil454/tracepilot/speed-insights`:",
            fields: [
              { field: "projectId", meaning: "DeployAI Project ID (falls back to `NEXT_PUBLIC_TRACEPILOT_PROJECT_ID`)", example: "process.env.NEXT_PUBLIC_TRACEPILOT_PROJECT_ID" },
              { field: "environment", meaning: "`'production' | 'preview' | 'development'` tag on samples", example: "\"production\"" },
              { field: "sampleRate", meaning: "Number `0` to `1` (`1.0` captures 100% of visits)", example: "1.0" },
              { field: "route", meaning: "Optional manual dynamic route override (auto-detected if omitted)", example: "\"/products/[slug]\"" },
              { field: "debug", meaning: "Prints collected CWV values cleanly inside DevTools Console", example: "process.env.NODE_ENV === \"development\"" },
            ],
            submitNote: "Deploy once or click on localhost -> switch browser tab briefly -> Click Verify Setup inside Speed Insights.",
          },
        ],
      },
    ],
  },
  {
    slug: "issues-incidents-slos",
    category: "OBSERVABILITY & MONITORING",
    breadcrumbGroup: "OBSERVABILITY",
    title: "Issues, Alert Rules, Incidents, Status Pages & SLOs",
    lead: "Complete step-by-step form guides for every reliability workflow: fixing Issues with AI PRs, creating Alert Rules, logging Incidents, customizing Status Page Components & Settings, and defining SLO error budgets.",
    youWillLearn: [
      "Diagnosing crashes inside Issues & generating reviewed Fix PRs",
      "Filling out the Create Alert Rule Form (`/dashboard/alerts/[projectId]`)",
      "Filling out the Create Incident Modal (`/dashboard/incidents/[projectId]`)",
      "Filling out the Create SLO Form (`/dashboard/slos/[projectId]`)",
      "Managing Project Status Page Components & Branding",
    ],
    dashboardPath: "/dashboard/slos",
    sections: [
      {
        id: "issues-fix-pr",
        heading: "1. Issues: Crash Grouping & 1-Click Fix PRs",
        keywords: ["issues", "exceptions", "stack trace", "error grouping", "fix pr"],
        paragraphs: [
          "Runtime errors captured by `errorObservabilityMiddleware()` or `<ErrorBoundary>` appear cleanly in Issues (`/dashboard/issues/[projectId]`). Click any issue to view stack traces and frequency, then click Diagnose with AI or Create Fix PR.",
        ],
      },
      {
        id: "create-alert-rule-form",
        heading: "2. Create Alert Rule Form (Exact Field Guide)",
        keywords: ["alerts", "rule name", "metric", "condition", "evaluation window", "cooldown", "action destination"],
        paragraphs: [
          "Open Observability -> Alerts (`/dashboard/alerts/[projectId]`) -> Add Alert Rule to watch error spikes, p99 slowdowns, or availability drops automatically:",
        ],
        formExamples: [
          {
            formName: "Create Alert Rule Form",
            whereToOpen: "Sidebar -> Observability -> Alerts -> Select Project -> + Add Rule",
            summary: "Example alerting a Slack/Webhook (or opening an automated Status Page Incident) when 5xx Error Rate exceeds 5%:",
            fields: [
              { field: "Rule Name", meaning: "Short label identifying this alert", example: "High Checkout Error Rate" },
              { field: "Metric", meaning: "`Error Rate (%)`, `P99 Latency (ms)`, or `Uptime (%)`", example: "Error Rate (%)" },
              { field: "Condition", meaning: "Operator (`Greater Than` / `Less Than`) + numeric threshold", example: "Greater Than 5" },
              { field: "Evaluation Window (mins)", meaning: "Rolling lookback window measured in minutes", example: "5" },
              { field: "Cooldown (mins)", meaning: "Minimum delay before sending a repeat alert", example: "15" },
              { field: "Action / Destination", meaning: "`Dashboard (Silently Log)`, `Automated Status Page Incident`, or `Custom Webhook`", example: "Automated Status Page Incident" },
              { field: "Webhook URL / Component + Severity", meaning: "If Webhook: URL; if Status Page Incident: pick Affected Component & Severity (`Degraded`, `Major Outage`, `Critical Outage`) + `Auto-resolve` checkbox", example: "Component: Checkout API · Severity: Major Outage · Auto-resolve: ON" },
            ],
            submitNote: "Click Create Rule -> Rule begins checking ClickHouse metrics every evaluation cycle.",
          },
        ],
      },
      {
        id: "create-incident-form",
        heading: "3. Create Incident Modal (Exact Field Guide)",
        keywords: ["create incident", "incident title", "severity", "initial status", "affected components"],
        paragraphs: [
          "When you need to post a formal incident update for customers or teammates manually, open Incidents (`/dashboard/incidents/[projectId]`) -> Create Incident:",
        ],
        formExamples: [
          {
            formName: "Create Incident Modal",
            whereToOpen: "Sidebar -> Observability -> Incidents -> Select Project -> + Create Incident",
            summary: "Filled example communicating an active payment API degradation:",
            fields: [
              { field: "Incident Title", meaning: "Clear customer-readable summary title", example: "Elevated latency on Checkout & Payments API" },
              { field: "Severity", meaning: "Pick urgency level (`Degraded`, `Major Outage`, or `Critical Outage`)", example: "Degraded" },
              { field: "Initial Status", meaning: "`Investigating`, `Identified`, `Monitoring`, or `Resolved`", example: "Investigating" },
              { field: "Affected Components", meaning: "Checkboxes linking Status Page components impacted", example: "[x] Core API   [ ] Marketing Website" },
              { field: "Initial Update Message", meaning: "First public status note displayed on timeline", example: "We are investigating slower responses from payment webhooks and scaling workers now." },
            ],
            submitNote: "Click Create Incident -> Open incident card anytime to post progress updates until Resolved.",
          },
        ],
      },
      {
        id: "create-slo-form",
        heading: "4. Create SLO Form (Exact Field Guide)",
        keywords: ["slo", "slo name", "metric type", "data source", "target %", "window days", "error budget"],
        paragraphs: [
          "SLOs (`/dashboard/slos/[projectId]`) track how much reliability budget you have left over 7, 30, or 90 days:",
        ],
        formExamples: [
          {
            formName: "Create Service Level Objective (SLO) Modal",
            whereToOpen: "Sidebar -> Observability -> SLOs -> Select Project -> + Create SLO",
            summary: "Filled example tracking 99.9% monthly availability for your production API:",
            fields: [
              { field: "SLO Name", meaning: "Clear name for the reliability target", example: "Production API 99.9% Availability" },
              { field: "Metric Type", meaning: "Pick `Availability` (% non-5xx requests) or `Latency` (% requests below ms threshold)", example: "Availability" },
              { field: "Data Source", meaning: "`Observability Traces`, `RUM Vitals`, or `Monitoring Probes`", example: "Observability Traces" },
              { field: "Latency Threshold (ms) / Route", meaning: "Appears when Latency picked, or optional route prefix", example: "/api (or 300 ms if Latency SLO)" },
              { field: "Target (%)", meaning: "Desired uptime percentage (`99.9` allows ~43m outage per 30 days)", example: "99.9" },
              { field: "Window (Days)", meaning: "Rolling measurement window (`7`, `30`, or `90` days)", example: "30" },
            ],
            submitNote: "Click Create SLO -> Live status shows Meeting Target, Awaiting Samples, or Budget Breached cleanly.",
          },
        ],
      },
      {
        id: "project-status-pages",
        heading: "5. Project Status Pages: Components & Settings",
        keywords: ["status pages", "components", "public status", "/status/"],
        paragraphs: [
          "Open Status Pages (`/dashboard/status-pages/[projectId]`): click Components (`/components`) to add services (`Web App`, `Database`, `Auth API`), then open Settings (`/settings`) to configure title, description, and public share link `/status/[projectId]`.",
        ],
      },
    ],
  },
  {
    slug: "uptime-cron",
    category: "OBSERVABILITY & MONITORING",
    breadcrumbGroup: "OBSERVABILITY",
    title: "Uptime Cron Jobs (All Monitor, Maintenance & Team Forms)",
    lead: "Every Uptime Cron form explained cleanly in plain English with filled examples: HTTP/API/Keyword, Ping, TCP Port, DNS, UDP & Cron Heartbeat Monitors, Maintenance Windows, Groups, Team Member Invites, Integrations/API Keys, and Status Pages.",
    youWillLearn: [
      "Filling out the New Monitor Form across every check type (`HTTP`, `API`, `Keyword`, `Ping`, `Port`, `DNS`, `UDP`, `Cron Heartbeat`)",
      "Setting SSL checks, Request Timeouts, Slow Response alerts, Up Status Codes, Auth & Request Bodies",
      "Filling out the Schedule Maintenance Window Form (`One-time` vs `Weekly`, Days & Timezone)",
      "Inviting Team Members & configuring Escalation Delay + Repeat Interval",
      "Connecting Slack/Discord/Webhooks & generating Scoped API Keys",
    ],
    dashboardPath: "/dashboard/uptime-cron/monitoring/new",
    sections: [
      {
        id: "uptime-monitor-http-form",
        heading: "1. Monitor Setup Form — HTTP / API / Keyword (Exact Field Guide)",
        keywords: ["monitor setup form", "monitor type", "url to monitor", "monitor interval", "ssl checks", "up http status codes", "auth type", "http method", "request headers", "api assertions"],
        paragraphs: [
          "Open Uptime Cron Job -> Create Monitor (`/dashboard/uptime-cron/monitoring/new`). Pick `HTTP / Website monitoring`, `API monitoring`, or `Keyword monitoring` — every core and Advanced field works like this:",
        ],
        formExamples: [
          {
            formName: "New Monitor Form — HTTP / API / Keyword Settings",
            whereToOpen: "Sidebar -> Uptime Cron Job -> Monitoring -> + Create Monitor",
            summary: "Example monitoring a protected `/health-2` endpoint every 1 minute with JSON checks & Slack alert:",
            fields: [
              { field: "Monitor type", meaning: "Pick `HTTP / Website`, `API monitoring`, `Keyword`, `Ping`, `Port`, `DNS`, `UDP`, or `Cron job / Heartbeat`", example: "API monitoring" },
              { field: "URL to monitor", meaning: "Full public `https://` health endpoint URL", example: "https://api.myapp.com/health-2" },
              { field: "API Assertions (if API type)", meaning: "Check JSON keys (`Dot Path` or `JMESPath`) using `Equals`, `Contains`, `Exists`, etc.", example: "Path: status · Operator: Equals · Expected: healthy" },
              { field: "Keyword & Condition (if Keyword type)", meaning: "Text expected on page; choose `Start incident when keyword doesn't exist` (or `exists`)", example: "Keyword: Operational · Incident when doesn't exist" },
              { field: "Group & Add tags", meaning: "Organize monitors inside folders (`Default` or custom group) + searchable tags", example: "Group: Production APIs · Tags: prod, payments" },
              { field: "Who will notify you?", meaning: "Select checked team seats & connected Slack/Discord integrations", example: "[x] Dev On-Call   [x] #prod-alerts (Slack)" },
              { field: "Monitor interval (Slider)", meaning: "How frequently probes run (`15s`, `30s`, `1m`, `5m`, `30m`, `1h`–`24h`)", example: "1m (60s)" },
              { field: "SSL certificate and Domain checks", meaning: "Checkboxes: `Check SSL errors`, `SSL expiry reminders`, `Domain expiry reminders`", example: "All 3 Checked" },
              { field: "Advanced · Request timeout & Slow alert", meaning: "Max wait (`5s–60s`) before marking down + optional ms threshold warning", example: "Timeout: 15s · Slow response alert: 1500 ms" },
              { field: "Advanced · IP Version & Redirects", meaning: "`IPv4/IPv6 Priority` / `IPv4 only` / `IPv6 only` + `Follow redirections` checkbox", example: "IPv4 / IPv6 Priority · Follow redirections: ON" },
              { field: "Advanced · Up HTTP status codes", meaning: "Comma/chip HTTP codes treated as healthy (`2xx`, `200`, `204`, etc.)", example: "2xx" },
              { field: "Advanced · Authentication & HTTP Method", meaning: "`None`, `Basic`, `Digest`, or `Bearer` token + Method (`GET`, `POST`, etc.) + Body & Headers", example: "Auth: Bearer · Method: GET · Header: X-Monitor=1" },
            ],
            submitNote: "Click ✦ Create monitor -> First probe executes immediately and charts live response latency.",
          },
        ],
      },
      {
        id: "uptime-monitor-infra-forms",
        heading: "2. Monitor Setup Form — Ping, Port, DNS, UDP & Heartbeat Fields",
        keywords: ["ping monitoring", "port monitoring", "dns monitoring", "udp monitoring", "cron heartbeat", "grace period", "dns record type"],
        paragraphs: [
          "Selecting `Ping`, `Port`, `DNS`, `UDP`, or `Cron job / Heartbeat` swaps the top fields to match that exact protocol:",
        ],
        formExamples: [
          {
            formName: "Protocol-Specific Fields (Ping, Port, DNS, UDP & Heartbeat)",
            whereToOpen: "Create Monitor -> Select Monitor type (Ping / Port / DNS / UDP / Cron Heartbeat)",
            summary: "Exact inputs needed when monitoring non-HTTP servers or scheduled cron scripts:",
            fields: [
              { field: "Ping · IP or host to monitor", meaning: "Domain name or public IPv4/IPv6 address", example: "api.myapp.com   (or 203.0.113.10)" },
              { field: "Port · Host + UDP/TCP port", meaning: "Server hostname/IP + port number `1–65535` (PostgreSQL 5432, Redis 6379, SSH 22)", example: "Host: db.myapp.com · Port: 5432" },
              { field: "DNS · Domain + Record + Match + Resolver + Expected Values", meaning: "Verify `A`, `AAAA`, `CNAME`, `MX`, `TXT`, `NS`, or `SOA` records (`Authoritative` recommended to skip cache)", example: "Domain: example.com · Type: CNAME · Expected: cname.vercel-dns.com" },
              { field: "UDP · Probe Type (`Raw` / `DNS` / `SNMP`) + Port", meaning: "Use `DNS query` or `SNMP lookup` instead of Raw unless your daemon replies to raw bytes", example: "Host: 8.8.8.8 · Port: 53 · Probe: DNS query · Query: google.com" },
              { field: "Cron Heartbeat · Monitor Name, Interval & Grace period", meaning: "Dead-man's switch! Generates a unique ping URL; ping it at the end of your cron script", example: "Name: Nightly DB Backup · Expected: 24h · Grace period: 15m" },
            ],
            submitNote: "For Heartbeat monitors, copy the generated Ping URL after saving and add `curl -fsS <PING_URL>` to the end of your cron script.",
          },
        ],
      },
      {
        id: "maintenance-window-form",
        heading: "3. Schedule Maintenance Window Form (Exact Field Guide)",
        keywords: ["maintenance window", "friendly name", "recurrence", "one-time", "weekly", "timezone", "days to repeat"],
        paragraphs: [
          "Planning server upgrades or database migrations? Schedule a Maintenance Window (`/dashboard/uptime-cron/maintenance`) so temporary downtime never triggers false incident alerts:",
        ],
        formExamples: [
          {
            formName: "Schedule Maintenance Window Form",
            whereToOpen: "Sidebar -> Uptime Cron Job -> Maintenance",
            summary: "Example silencing monitor alerts every Sunday 2:00 AM IST for 30 minutes:",
            fields: [
              { field: "Friendly Name", meaning: "Reason shown on internal & public status boards", example: "Weekly Database Migration" },
              { field: "Recurrence", meaning: "`One-time` (specific calendar date) or `Weekly` (repeats selected days)", example: "Weekly" },
              { field: "Duration (min)", meaning: "Length of quiet window in minutes (`1–1440`) or quick preset (`15m`, `30m`, `1h`)", example: "30" },
              { field: "Days to repeat / Start Time", meaning: "If Weekly: toggle `Mo`–`Su` + `Start Time`; if One-time: `Start Date & Time`", example: "Days: Su · Start Time: 02:00" },
              { field: "IANA Timezone", meaning: "Local timezone applied cleanly with automatic Daylight Saving handling", example: "Asia/Kolkata   (or America/New_York)" },
              { field: "Monitors Included", meaning: "Search/select which monitors pause alerting during this window", example: "Production Payments API, Primary Postgres 5432" },
            ],
            submitNote: "Click Save Maintenance Window -> Status badges show In Maintenance during scheduled runs.",
          },
        ],
      },
      {
        id: "team-invites-integrations-forms",
        heading: "4. Team Member Invite, Integration & API Key Forms",
        keywords: ["team members", "invite", "role", "admin", "editor", "viewer", "slack", "webhook", "api key", "status page"],
        paragraphs: [
          "Use Team Members (`/dashboard/uptime-cron/team-members`), Integrations & API (`/dashboard/uptime-cron/integrations`), and Status Pages (`/dashboard/uptime-cron/status-pages/new`) with these exact fields:",
        ],
        formExamples: [
          {
            formName: "Invite Team Member + Connect Integration + Create API Key",
            whereToOpen: "Uptime Cron Job -> Team members / Integrations & API / Status pages",
            summary: "Three quick companion forms inside Uptime Cron Job:",
            fields: [
              { field: "Invite Member · Email + Name/Label + Group + Role", meaning: "Invite email, teammate name, team label & role (`Admin` full, `Editor` edit/pause, `Viewer` read-only)", example: "sarah@acme.com · Sarah Chen (SRE) · Core SRE · Admin" },
              { field: "Invite Member · Channels + Escalation Delay + Repeat", meaning: "Check `E-mail`, `SMS`, `Voice`, `Push/Webhook` + Wait delay (`Wait 3m`) + Repeat (`Every 15m`)", example: "E-mail + Slack Webhook · Delay: No delay · Repeat: Every 15m" },
              { field: "Integration Modal · Label + Webhook URL + Signing Secret", meaning: "Alert channel label (`#prod-alerts`), Slack/Discord/Webhook URL & optional HMAC secret", example: "Slack Webhook: https://hooks.slack.com/... · Signing Secret: whsec_prod" },
              { field: "Create API Key Modal · Key Label + Scope (+ Monitor)", meaning: "Name (`CI Exporter`), choose `main` (read+write), `readonly`, or single-`monitor` scope", example: "Label: GitHub Actions · Scope: main" },
              { field: "New Status Page · Name + URL Slug + Public Toggle", meaning: "Customer-facing status portal name, slug (`/status-page/<slug>`) & selected monitors", example: "Name: Acme Systems · Slug: acme-status · Public: ON" },
            ],
            submitNote: "Teammates accept pending invites right inside Notifications (`/dashboard/notifications`) to unlock the shared team sidebar.",
          },
        ],
      },
    ],
  },
  {
    slug: "firewall",
    category: "SECURITY & AI AGENT",
    breadcrumbGroup: "SECURITY",
    title: "Web Application Firewall (Rules, IP & Bot Forms)",
    lead: "Complete plain-English guide to every Firewall tab and form: creating Custom WAF Rules step-by-step, banning or bypassing IPs in Persistent Actions, tuning Bot Management & AI Crawlers, checking Page Integrity, and setting up Node/Next/Python/Java/SPA protection.",
    youWillLearn: [
      "What all 7 Firewall tabs show (`Overview`, `Rules`, `Audit Log`, `Bot Management`, `Page Integrity`, `Traffic`, `Persistent Actions`)",
      "Filling out the Add / Edit Firewall Rule Modal with 3 copy-ready real security examples",
      "Adding permanent IP/CIDR bans or safe office bypasses in Persistent Actions",
      "Tuning Bot Management (`Off`/`Log`/`Challenge`/`Block`) & AI Crawler rules",
      "Installing WAF SDKs cleanly across Node, Next.js, Python FastAPI, Java, Go & Frontend SPAs",
    ],
    dashboardPath: "/dashboard/firewall",
    sections: [
      {
        id: "firewall-7-tabs",
        heading: "1. What All 7 Firewall Tabs Do",
        keywords: ["overview", "rules", "audit log", "bot management", "page integrity", "traffic", "persistent actions", "kill switch"],
        paragraphs: [
          "Open Firewall from the sidebar (select a project first to view all 7 tabs):",
        ],
        table: {
          headers: ["Tab", "Simple Meaning", "When You Use It"],
          rows: [
            ["Overview", "Health dashboard + Master Kill-Switch + Attack Challenge Mode + System Mitigations", "Instant panic toggle if site is under attack"],
            ["Rules", "Your custom if-then rules (`if path starts with /api/auth -> rate limit`)", "Protect login, signup, checkout, or admin endpoints"],
            ["Audit Log", "Live log of every allowed, challenged, rate-limited & blocked request (with filters + TTL cleanup)", "Verify your rule matched cleanly without blocking real users"],
            ["Bot Management", "Stops scrapers & controls AI crawlers (`GPTBot`, `ClaudeBot`, `Bytespider`, `CCBot`)", "Stop content scraping & automated brute force bots"],
            ["Page Integrity", "Scans your live frontend URL for security headers (`CSP`, `HSTS`) & 3rd-party scripts", "Verify no rogue script injected onto your production frontend"],
            ["Traffic", "Interactive timeline chart comparing Allowed vs Denied / Rate-Limited / Challenged volume", "See attack spikes over 1h, 24h, 7d, or 30d"],
            ["Persistent Actions", "Permanent `Deny` IP/CIDR blocklist & `Bypass Firewall` trusted allowlist", "Ban repeat attackers forever or whitelist webhook/office IPs"],
          ],
        },
      },
      {
        id: "waf-rule-form-guide",
        heading: "2. Create Firewall Rule Modal (Exact Field Guide + 3 Real Examples)",
        keywords: ["firewall rule", "rule name", "field", "operator", "priority", "match value", "action", "rate limit", "how to add rule"],
        paragraphs: [
          "Open Firewall -> select project -> click Rules -> Add Rule. Rules evaluate in order by `Priority` (lower number `1` runs before `10`):",
        ],
        formExamples: [
          {
            formName: "Create / Edit Firewall Rule Modal",
            whereToOpen: "Sidebar -> Firewall -> [Project] -> Rules -> + Add Rule",
            summary: "Example 1 — Slow down login brute-force attempts on `/api/auth` to 15 tries per minute per IP:",
            fields: [
              { field: "Rule Name", meaning: "Short clear description shown in Audit Logs when triggered", example: "Throttle /api/auth Login Brute Force" },
              { field: "Field", meaning: "Part of incoming request to inspect (`Request Path`, `Client IP`, `Country Code`, `User-Agent`, `HTTP Method`, `Query String`)", example: "Request Path" },
              { field: "Operator", meaning: "How to compare (`Starts with`, `Equals`, `Contains`, `Not equals`)", example: "Starts with" },
              { field: "Priority", meaning: "Evaluation order (`1` runs first; keep Bypass rules high priority like `1–5`)", example: "10" },
              { field: "Match Value", meaning: "Exact text, path prefix, country ISO (`US`/`RU`), IP, or method to match", example: "/api/auth" },
              { field: "Action", meaning: "Pick `Allow`, `Log`, `Challenge` (403 verify), `Rate Limit` (429), or `Deny` (403 block)", example: "Rate Limit" },
              { field: "Max Requests & Window (Seconds)", meaning: "Shown when `Rate Limit` selected — max hits allowed per IP within window", example: "Max Requests: 15   ·   Window: 60s (returns HTTP 429)" },
            ],
            submitNote: "Click Save Rule -> Active apps pull updated rules automatically within seconds — no restart needed.",
          },
        ],
        table: {
          headers: ["More Common Rule Goals", "Field + Operator + Value", "Action to Pick"],
          rows: [
            ["Block `/wp-admin` or `.env` scanner bots", "Request Path · Contains · `.env` (or `/wp-login.php`)", "Deny (403)"],
            ["Block an abusive Country temporarily", "Country Code · Equals · `XX` (2-letter ISO code)", "Challenge or Deny"],
            ["Log suspicious `curl` or `python-requests` hits", "User-Agent · Contains · `python-requests`", "Log Only (check Audit Log before blocking!)"],
          ],
        },
      },
      {
        id: "persistent-ip-bot-form-guide",
        heading: "3. Persistent IP Actions Form & Bot Management Controls",
        keywords: ["persistent actions", "ip or cidr", "bypass", "deny", "bot protection", "ai crawlers", "attack challenge mode"],
        paragraphs: [
          "Need to block a specific attacker IP forever, whitelist your QA office IP so rules never block teammates, or block AI scrapers?",
        ],
        formExamples: [
          {
            formName: "Persistent IP Actions & Bot Management Settings",
            whereToOpen: "Firewall -> Persistent Actions Tab & Bot Management Tab",
            summary: "Includes built-in Anti-Lockout CIDR guard (refuses accidental `0.0.0.0/0` block):",
            fields: [
              { field: "IP or CIDR", meaning: "Single IPv4/IPv6 or CIDR subnet range (`198.51.100.0/24`)", example: "203.0.113.10   (or 203.0.113.0/24)" },
              { field: "Action Dropdown", meaning: "`Deny (Block IP)` blocks permanently · `Bypass Firewall` skips all WAF checks", example: "Deny (Block IP)" },
              { field: "Optional note", meaning: "Short reason visible to teammates (`max 140 chars`)", example: "Credential stuffing spike Dec 14" },
              { field: "Bot Management · Protection Mode", meaning: "Controls headless scrapers (`Off`, `Log`, `Challenge`, `Block`)", example: "Challenge   (or Log first to test)" },
              { field: "Bot Management · AI Crawlers Mode", meaning: "Handles `GPTBot`, `ClaudeBot`, `Bytespider`, `PerplexityBot` (`Allow`, `Log`, `Block`)", example: "Block" },
            ],
            submitNote: "Click Apply IP Rule -> Entry protects all matching requests immediately.",
          },
        ],
      },
      {
        id: "waf-integration-examples",
        heading: "4. Middleware Setup Across Express, Next.js, Python & SPAs",
        keywords: ["createfirewallmiddleware", "withfirewall", "initbrowserfirewallshield", "fastapi", "python"],
        paragraphs: [
          "Click SDK Setup inside Firewall to pick your runtime tab (`Next.js`, `Node / Express`, `Python`, `Java`, `Go`, or `Frontend SPA`) or generate an instant Setup PR:",
        ],
        codeBlock: {
          filename: "Express, Next.js Middleware & Frontend SPA WAF Snippets",
          language: "typescript",
          code: `// 1. Node.js / Express
import { createFirewallMiddleware } from "@swapnil454/tracepilot/firewall";
app.use(createFirewallMiddleware({ projectId: process.env.DEPLOYAI_PROJECT_ID }));

// 2. Next.js Edge / Middleware (middleware.ts)
import { NextResponse } from "next/server";
import { withFirewall } from "@swapnil454/tracepilot/firewall";
export const middleware = withFirewall(() => NextResponse.next(), {
  projectId: process.env.NEXT_PUBLIC_TRACEPILOT_PROJECT_ID,
});

// 3. Frontend-Only SPA (React / Vite — telemetry + headless/XSS shield)
import { initBrowserFirewallShield } from "@swapnil454/tracepilot/firewall";
initBrowserFirewallShield({ projectId: import.meta.env.VITE_TRACEPILOT_PROJECT_ID });`,
        },
      },
    ],
  },
  {
    slug: "agent",
    category: "SECURITY & AI AGENT",
    breadcrumbGroup: "SECURITY",
    title: "DeployAI Agent (Code Reviews, Chat & Usage)",
    lead: "Run manual Pull Request reviews that catch deep multi-line logic and security flaws with zero hallucinated packages, post inline comments to GitHub, open verified 1-click Fix PRs, and ask Agent Chat anything about your workspace.",
    youWillLearn: [
      "Triggering manual `Review Open PR` reviews & optional GitHub PR webhook toggles",
      "How DeployAI validates every suggested patch against real syntax & `package.json`",
      "Using Agent Chat + grouped Conversation History safely without leaking secret values",
      "Auditing AI execution counts inside Agent Usage",
    ],
    dashboardPath: "/dashboard/agent",
    sections: [
      {
        id: "pr-review-pipeline",
        heading: "1. Running Pull Request Code Reviews (/dashboard/agent)",
        keywords: ["code review", "pr review", "review open pr", "patch validator", "multi-line", "risk score", "fix pr"],
        paragraphs: [
          "Open Agent -> Code Reviews (`/dashboard/agent/[projectId]`). Reviews trigger manually whenever you click Review Open PR (preventing unwanted token burn on draft PRs), unless you opt into automatic webhooks per project.",
          "Before displaying any code patch, `agentPatchValidator.service.js` anchors findings strictly to real GitHub diff hunks, reads surrounding file lines + `package.json`, and runs syntax verification so broken/invented suggestions never reach your UI.",
        ],
        formExamples: [
          {
            formName: "Agent Code Reviews Controls & Fix Actions",
            whereToOpen: "Sidebar -> Agent -> Code Reviews (/dashboard/agent/[projectId])",
            summary: "Step-by-step workflow to review an open GitHub Pull Request and apply safe fixes:",
            fields: [
              { field: "Project / Open PR Selector", meaning: "Pick connected GitHub repo & active Pull Request number", example: "acme-feedback · PR #14 (feat: checkout route)" },
              { field: "Review Trigger", meaning: "Click Review Open PR manually (or toggle Auto-Review Webhook ON)", example: "Manual Click: Review Open PR" },
              { field: "Findings & Risk Score (0–100)", meaning: "Multi-line findings grouped by Critical/High/Medium with exact diff lines", example: "Risk Score: 72 · Missing req.user ownership check" },
              { field: "Post Review / Create Fix PR", meaning: "Publish inline comments to GitHub PR OR commit syntax-verified patch onto clean fix branch", example: "Click Create Fix PR" },
            ],
            submitNote: "Review PR findings cleanly on GitHub -> Merge verified fix branch when CI passes.",
          },
        ],
      },
      {
        id: "agent-chat-tools",
        heading: "2. Agent Chat & Prompt Examples (/dashboard/agent/chat)",
        keywords: ["agent chat", "new chat", "chat history", "tools", "search_repo_files"],
        paragraphs: [
          "Open Agent -> New Chat to start multi-turn debugging conversations. Past threads organize automatically beneath New Chat into `Today`, `Yesterday`, `Previous 7 Days`, and `Older` right in the sidebar.",
          "Agent Chat calls 7 read-only workspace tools safely (reading file contents, deployments, firewall posture, and env KEY names while never exposing decrypted secrets):",
        ],
        codeBlock: {
          filename: "Copy-Paste Prompts for Agent Chat",
          language: "text",
          code: `1. "Check my latest failed deployment for acme-feedback and explain the exact error line."
2. "Search my backend files for routes missing input validation or auth checks."
3. "Compare my Frontend and Backend environment variable keys without revealing secret values."`,
        },
      },
    ],
  },
  {
    slug: "security",
    category: "SECURITY & AI AGENT",
    breadcrumbGroup: "SECURITY",
    title: "Security Scans & Persistent Vulnerability Ledger",
    lead: "Run deep on-demand repository security audits combining multi-file AST data-flow tracing, hardcoded secret checks, and live OSV CVE dependency matching — with persistent Open -> Verified Fixed tracking.",
    youWillLearn: [
      "Running manual deep Security Scans against any branch (`/dashboard/security/scans`)",
      "Understanding Cross-File Attack Vectors (`CWE`) & OSV lockfile advisories (`CVE`)",
      "Opening 1-click syntax-checked patches via Fix with Agent",
      "How persistent finding reconciliation auto-verifies fixes on next scan",
    ],
    dashboardPath: "/dashboard/security/scans",
    sections: [
      {
        id: "security-scan-launcher-form",
        heading: "1. Running a Deep Security Scan (/dashboard/security/scans)",
        keywords: ["security scan", "run scan", "branch", "osv", "cve", "ast"],
        paragraphs: [
          "Security Scans run purely on-demand when you click Run Security Scan so large repositories never burn unnecessary resources automatically. DeployAI fetches the repo tarball in bounded memory (`securityTarball.service.js`) and executes cross-file AST sink tracing + OSV CVE matching.",
        ],
        formExamples: [
          {
            formName: "Security Scan Launcher & Filter Controls",
            whereToOpen: "Sidebar -> Scans (/dashboard/security/scans/[projectId])",
            summary: "Scan your Production branch or any feature branch on demand:",
            fields: [
              { field: "Project Switcher", meaning: "Pick repository to scan", example: "acme-feedback" },
              { field: "Target Branch", meaning: "Default `main` or select active PR/staging branch", example: "main" },
              { field: "Scan Engines Run Automatically", meaning: "AST Data-Flow Tracer + Secret Audit + OSV CVE Lockfile Check", example: "All 3 run in one sweep" },
            ],
            submitNote: "Click Run Security Scan -> Inspect summary cards -> Click Open Vulnerabilities Ledger to fix findings.",
          },
        ],
      },
      {
        id: "vulnerability-ledger",
        heading: "2. Persistent Vulnerability Ledger & Fix with Agent",
        keywords: ["vulnerabilities", "ledger", "fix with agent", "verified fixed", "ignored", "math.random"],
        paragraphs: [
          "Every finding stays tracked inside Vulnerabilities (`/dashboard/security/vulnerabilities/[projectId]`) with statuses `Open`, `Ignored`, or `Verified Fixed`. Clicking Fix with Agent builds a verified unified diff (replacing predictable `Math.random()`, fixing injection sinks, or bumping vulnerable packages), lets you preview `+`/`-` changes, and opens a GitHub Fix PR:",
        ],
        codeBlock: {
          filename: "Verified Patch Example (src/App.jsx)",
          language: "diff",
          code: `- let char = Math.floor(Math.random() * str.length + 1);
+ const array = new Uint32Array(1);
+ window.crypto.getRandomValues(array);
+ const char = array[0] % str.length;`,
        },
      },
    ],
  },
  {
    slug: "sandboxes",
    category: "SECURITY & AI AGENT",
    breadcrumbGroup: "SECURITY",
    title: "Cloud Sandboxes, Studio Forms & Snapshots",
    lead: "Launch isolated Linux workspaces in seconds to run autonomous coding agents, preview full-stack dev servers over HTTPS, or test untrusted code offline — with every Launcher, Studio, and Snapshot field explained clearly.",
    youWillLearn: [
      "Choosing between `Run a Coding Agent`, `Run My Code` & `Test Untrusted Code (Offline Safe)`",
      "Filling out every Workspace Setup & Advanced Option field cleanly",
      "Operating all 6 Studio tabs (`AI Agent`, `Code Runner`, `Terminal/PTY`, `Files`, `Preview Links`, `Git Changes`)",
      "Filling out the Save Snapshot Modal & reusing snapshots for instant boot",
    ],
    dashboardPath: "/dashboard/sandboxes",
    sections: [
      {
        id: "sandbox-presets-table",
        heading: "1. Three Workload Presets & Credit Protection Caps",
        keywords: ["modal", "gvisor", "microvm", "air-gapped", "offline safe", "ttl", "presets"],
        paragraphs: [
          "Open Sandboxes (`/dashboard/sandboxes`) and pick one of three ready-made workload presets. Automatic guardrails keep usage completely predictable: max `3` running sandboxes simultaneously, max `2 vCPU / 2 GB RAM`, max `30 min` TTL, and automatic `5 min` idle shutoff.",
        ],
        table: {
          headers: ["Preset Option", "Internet Access", "Best For"],
          rows: [
            ["Run a Coding Agent (AI Agent)", "Allowed + clones selected Git repo", "Giving DeployAI / Claude / Codex / OpenCode an isolated container to code & test"],
            ["Run My Code (Dev Server)", "Allowed + HTTPS Preview Links", "Booting Vite/Next/Express/FastAPI dev servers with instant share URLs"],
            ["Test Untrusted Code (Offline Safe)", "BLOCKED completely (Air-Gapped)", "Safely running unfamiliar AI scripts with zero risk of leaking keys over internet"],
          ],
        },
      },
      {
        id: "sandbox-launcher-form",
        heading: "2. Workspace Setup & Advanced Options Form (Exact Field Guide)",
        keywords: ["workspace setup", "project repository", "environment", "pre-install cli tool", "auto-stop timer", "isolation mode", "compute size", "preview ports", "temporary environment variables"],
        paragraphs: [
          "Fill out the right-hand Workspace Setup panel using this complete field reference:",
        ],
        formExamples: [
          {
            formName: "Workspace Setup Launcher + Advanced Options",
            whereToOpen: "Sidebar -> Sandboxes -> Overview -> + New Sandbox (/dashboard/sandboxes)",
            summary: "Example launching an isolated Coding Agent sandbox on a Node.js repo with preview port `3000`:",
            fields: [
              { field: "Workload Preset (Left Card)", meaning: "Pick `Run a Coding Agent`, `Run My Code`, or `Test Untrusted Code`", example: "Run a Coding Agent" },
              { field: "Project Repository", meaning: "`Empty workspace` or pick any imported GitHub repo to clone into `/workspace/repo`", example: "your-username/acme-feedback (main)" },
              { field: "Environment", meaning: "Base image (`Node.js 22`, `Python 3.12`, `Full-Stack Node + Tools`, or any Saved Snapshot!)", example: "Node.js 22   (or Snapshot: deps-cached)" },
              { field: "Pre-Install CLI Tool (if Agent)", meaning: "`DeployAI + Claude Code`, `Codex`, `OpenCode`, or `Built-in Agent Only`", example: "DeployAI Built-in Agent Only" },
              { field: "Auto-Stop Timer", meaning: "Hard maximum lifetime before container auto-stops (`5`, `10`, `20`, or `30 minutes`)", example: "10 minutes" },
              { field: "Workspace Name (Optional)", meaning: "Short label to find it easily in Workspace History", example: "api-feature-test" },
              { field: "Advanced · Isolation Mode", meaning: "`Standard (Fast Sandbox / gVisor)` or `Dedicated VM (MicroVM)`", example: "Standard (Fast Sandbox)" },
              { field: "Advanced · Compute Size", meaning: "`Small (0.5 vCPU · 512 MB)`, `Standard (1 vCPU · 1 GB)`, or `Large (2 vCPU · 2 GB)`", example: "Standard · 1 vCPU · 1 GB" },
              { field: "Advanced · Preview Ports", meaning: "Comma-separated server ports to expose via public HTTPS links", example: "3000, 5173" },
              { field: "Advanced · Startup Command", meaning: "Optional shell command run automatically right as sandbox boots", example: "npm install && npm test" },
              { field: "Advanced · Temporary Environment Variables", meaning: "One `KEY=VALUE` per line passed directly into Modal RAM — NEVER saved to MongoDB!", example: "ANTHROPIC_API_KEY=sk-ant-...\\nNODE_ENV=development" },
              { field: "Advanced · Turn off all outbound internet", meaning: "Locks container completely offline (forced ON in Offline Safe mode)", example: "Unchecked (Agent needs npm/API) | Checked (Untrusted Code)" },
            ],
            submitNote: "Click Launch Sandbox -> Sandbox Studio opens immediately below once container reports Running.",
          },
        ],
      },
      {
        id: "sandbox-studio-and-snapshot-form",
        heading: "3. Sandbox Studio Tabs & Save Snapshot Modal",
        keywords: ["studio", "ai agent", "code runner", "pty", "files", "preview links", "git changes", "save snapshot", "snapshot name"],
        paragraphs: [
          "Inside the active Studio panel, pick between `AI Agent` (pick agent CLI + type goal prompt), `Code Runner` (pick `JavaScript`, `Python`, or `Bash` + paste multi-line code cleanly), `Terminal` (run single commands or toggle `Interactive terminal (PTY)`), `Files`, `Preview Links` (open live port HTTPS URLs), and `Git Changes`.",
          "Finished installing big packages? Save the container filesystem cleanly so future sandboxes boot instantly:",
        ],
        formExamples: [
          {
            formName: "Save Snapshot Modal",
            whereToOpen: "Running Sandbox Header -> Click Save Snapshot (/dashboard/sandboxes/snapshots)",
            summary: "Captures your entire installed `/workspace` image cleanly (up to 20 saved snapshots, 30-day TTL):",
            fields: [
              { field: "Snapshot Name", meaning: "Descriptive label shown inside the Environment dropdown when launching future sandboxes", example: "acme-node22-installed" },
              { field: "Notes (Optional)", meaning: "Short reminder of what packages or setup steps are included", example: "Has node_modules + playwright + built client bundle" },
            ],
            submitNote: "Click Save Snapshot -> Pick `Snapshot: acme-node22-installed` inside Environment on your next launch.",
          },
        ],
      },
    ],
  },
  {
    slug: "usages",
    category: "RESOURCES & REFERENCE",
    breadcrumbGroup: "RESOURCES",
    title: "AI, Backend & Frontend Resource Usage",
    lead: "Inspect token consumption across every AI capability with clean 15-per-page paginated Recent AI Activity (30-day TTL protection), alongside Frontend Usage and Backend Usage hosting telemetry.",
    youWillLearn: [
      "What triggers each AI capability bar in Usages (`/dashboard/usages`)",
      "Navigating paginated Recent AI Activity (`15 rows/page`, automatic 30-day TTL cleanup)",
      "Checking Vercel/Netlify metrics in Frontend Usage & Render/Railway compute in Backend Usage",
    ],
    dashboardPath: "/dashboard/usages",
    sections: [
      {
        id: "usage-breakdown",
        heading: "1. AI Capability Graphs & Pagination Rules (/dashboard/usages)",
        keywords: ["usages", "deployment analysis", "pr analysis", "pagination", "15 per page", "ttl"],
        paragraphs: [
          "Open Usages (`/dashboard/usages`) to inspect combined usage totals, daily capability bar charts (including `Deployment Analysis` and `PR Analysis / Code Reviews`), and paginated audit logs (`15 rows per page`, capping recent detailed rows while keeping MongoDB bounded automatically via a 30-day TTL index).",
        ],
        table: {
          headers: ["Category", "Where Triggered", "Related Page"],
          rows: [
            ["Deployment Analysis", "Clicking Analyze Error with AI on failed builds or health checks", "/dashboard/deployments/[id]"],
            ["PR Analysis / Code Reviews", "Running manual Review Open PR or AST patch verification", "/dashboard/agent"],
            ["Security Scans & Auto-Fix", "Running Run Security Scan or Fix with Agent diff patches", "/dashboard/security/scans"],
            ["Agent Chat & Analytics Insights", "Conversational workspace questions, Sandbox loops & CWV insights", "/dashboard/agent/chat, /dashboard/speed-insights"],
          ],
        },
      },
      {
        id: "frontend-backend-usage",
        heading: "2. Frontend Usage & Backend Usage Pages",
        keywords: ["backend usage", "frontend usage", "bandwidth", "render compute"],
        paragraphs: [
          "Open Frontend Usage (`/dashboard/frontend-usage`) for edge bandwidth, CDN requests, and client build counts, and Backend Usage (`/dashboard/backend-usage`) for API container uptime, request volume, and server resource consumption.",
        ],
      },
      {
        id: "usage-pagination-and-ttl",
        heading: "3. Pagination, Retention & Preventing Unexpected Token Growth",
        keywords: ["pagination", "15 per page", "30-day ttl", "token control"],
        paragraphs: [
          "Recent AI Activity paginates strictly at `15` items per page (showing up to the latest `30` detailed rows), while MongoDB enforces an automatic 30-day TTL index on `AiUsage`. Because heavy Code Reviews and Security Scans run manually unless you opt into webhooks, token usage stays transparent and easy to audit.",
        ],
      },
    ],
  },
  {
    slug: "support",
    category: "RESOURCES & REFERENCE",
    breadcrumbGroup: "RESOURCES",
    title: "Settings, Notifications, Account Menu & Support Forms",
    lead: "Complete plain-English walkthroughs for every remaining workspace form: connecting GitHub & Cloud Provider tokens in Settings, managing Uptime Team Invites in Notifications, and opening Support Tickets.",
    youWillLearn: [
      "Connecting GitHub, Vercel, Render, Netlify, Railway & Cloudflare inside Settings (`/dashboard/settings`)",
      "Accepting pending team invitations in Notifications (`/dashboard/notifications`)",
      "Filling out the New Support Case Form (`/dashboard/support`) cleanly",
      "Using the bottom-left Account Popover shortcuts",
    ],
    dashboardPath: "/dashboard/settings",
    sections: [
      {
        id: "settings-vault-form",
        heading: "1. Settings -> Connected Accounts Vault Form (/dashboard/settings)",
        keywords: ["settings", "connected accounts", "connect vercel", "connect render", "connect netlify", "connect railway", "oauth", "api key"],
        paragraphs: [
          "Open Settings from the bottom-left Account Menu (`...` next to your username -> Account Settings, or click Settings directly in the sidebar). Every token you paste is encrypted with AES-256 and never displayed back in plain text.",
        ],
        formExamples: [
          {
            formName: "Settings -> Integrations Connection Modal",
            whereToOpen: "Sidebar -> Settings (/dashboard/settings) -> Click Connect Token / API Key on any provider",
            summary: "Exact credential format accepted for each provider:",
            fields: [
              { field: "GitHub", meaning: "Uses 1-click OAuth (no manual copy-paste needed!)", example: "Click Connect GitHub -> Authorize App" },
              { field: "Vercel Token Input", meaning: "Personal Access Token created at vercel.com/account/tokens", example: "vcp_1a2b3c... (Access Token)" },
              { field: "Render API Key Input", meaning: "API Key created under Render Account Settings -> API Keys", example: "rnd_1a2b3c... (API Key)" },
              { field: "Netlify Token Input", meaning: "Personal Access Token under Netlify User Settings -> Applications", example: "nfp_1a2b3c... (Personal Token)" },
              { field: "Railway Token Input", meaning: "Account Token under railway.app/account/tokens", example: "rw_... (Account API Token)" },
            ],
            submitNote: "Click Connect / Save -> Status row updates to Connected; click View Documentation anytime inside Settings for step-by-step screenshots.",
          },
        ],
      },
      {
        id: "notifications-and-account-menu",
        heading: "2. Notifications & Bottom-Left Account Popover",
        keywords: ["notifications", "invites", "accept", "account popover", "logout"],
        paragraphs: [
          "Pending team invites from Uptime Cron Workspaces show a bright green badge beside Notifications (`/dashboard/notifications`). Click Accept to immediately add the shared team's monitors into your sidebar.",
          "Click the `...` button beside your avatar at the bottom-left of the sidebar anytime to jump directly to Documentation, Support, Home Page, Notifications, Workflows, Status Pages, or Log Out.",
        ],
      },
      {
        id: "support-ticket-form",
        heading: "3. New Support Case Form (/dashboard/support)",
        keywords: ["support", "create case", "problem area", "severity level", "subject", "description"],
        paragraphs: [
          "Need help troubleshooting a build, DNS record, or invoice? Open Support (`/dashboard/support`) to chat with AI Pre-Triage or submit a live engineering ticket:",
        ],
        formExamples: [
          {
            formName: "New Support Case Form",
            whereToOpen: "Sidebar -> Support (/dashboard/support) -> + New Support Case",
            summary: "Fill these 4 fields cleanly to get instant AI context + live Socket.IO engineer responses:",
            fields: [
              { field: "Problem Area", meaning: "Pick `General Enquiry`, `Deployment Issue`, `Invoice Enquiry`, or `Account Access`", example: "Deployment Issue" },
              { field: "Severity Level", meaning: "`Severity 3 - General question`, `Severity 2 - Production impact`, or `Severity 1 - Critical outage`", example: "Severity 2 - Production impact" },
              { field: "Subject", meaning: "Short 1-line summary of the problem", example: "Vercel build fails on /client after enabling Auto-Inject" },
              { field: "Description", meaning: "Include project name, exact error line, and what you already tried", example: "Project acme-feedback gives CORS 403 when calling /api/orders after redeploy..." },
            ],
            submitNote: "Click Submit Ticket -> Opens live real-time case thread (`/dashboard/support/[caseId]`).",
          },
        ],
      },
    ],
  },
];

export const DOC_PAGE_MAP = new Map<string, DocPage>(DOC_PAGES.map((p) => [p.slug, p]));

export function docPageToMarkdown(page: DocPage): string {
  const lines: string[] = [
    `# ${page.title}`,
    "",
    page.lead,
    "",
    "## You will learn",
    ...page.youWillLearn.map((item) => `- ${item}`),
    "",
  ];

  for (const sec of page.sections) {
    lines.push(`## ${sec.heading}`, "");
    for (const p of sec.paragraphs) {
      lines.push(p, "");
    }
    if (sec.steps && sec.steps.length > 0) {
      sec.steps.forEach((st, idx) => {
        lines.push(`${idx + 1}. ${st}`);
      });
      lines.push("");
    }
    if (sec.bullets && sec.bullets.length > 0) {
      for (const b of sec.bullets) {
        lines.push(`- ${b}`);
      }
      lines.push("");
    }
    if (sec.table) {
      lines.push(`| ${sec.table.headers.join(" | ")} |`);
      lines.push(`| ${sec.table.headers.map(() => "---").join(" | ")} |`);
      for (const row of sec.table.rows) {
        lines.push(`| ${row.join(" | ")} |`);
      }
      lines.push("");
    }
    if (sec.formExamples && sec.formExamples.length > 0) {
      for (const fe of sec.formExamples) {
        lines.push(`### Form Guide: ${fe.formName}`, `*Where to open:* ${fe.whereToOpen}`, "", fe.summary, "");
        lines.push(`| Exact Field Label | What to Enter | Example Value |`);
        lines.push(`| --- | --- | --- |`);
        for (const row of fe.fields) {
          lines.push(`| ${row.field} | ${row.meaning} | ${row.example} |`);
        }
        lines.push("", `> **After filling:** ${fe.submitNote}`, "");
      }
    }
    if (sec.codeBlock) {
      lines.push(
        `\`\`\`${sec.codeBlock.language}`,
        sec.codeBlock.code,
        "```",
        ""
      );
    }
    if (sec.callout) {
      lines.push(`> **${sec.callout.title}:** ${sec.callout.body}`, "");
    }
  }

  return lines.join("\n").trim();
}
