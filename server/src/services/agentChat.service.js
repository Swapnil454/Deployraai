import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import Project from "../models/Project.js";
import Deployment from "../models/Deployment.js";
import AgentReview from "../models/AgentReview.js";
import AgentChatThread from "../models/AgentChatThread.js";
import { FirewallConfig } from "../models/FirewallConfig.js";
import AiUsage from "../models/AiUsage.js";
import { GitHubService } from "./providers/github.service.js";
import { resolveGithubTokenForUser, extractOwnerAndRepo } from "./agentReviewEngine.service.js";

const AGENT_TOOL_DECLARATIONS = [
  {
    name: "list_user_projects",
    description: "Lists the authenticated user's projects in DeployAI with IDs, repos, platforms, and status.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_project_deployments",
    description: "Fetches recent deployments and failure error summaries/log tails for a project.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        projectId: { type: SchemaType.STRING, description: "MongoDB Project _id" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "get_project_env_keys",
    description: "Lists configured environment variable keys, scopes, and target environments (without secret values).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        projectId: { type: SchemaType.STRING, description: "MongoDB Project _id" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "get_pr_reviews",
    description: "Fetches DeployAI Agent PR code review findings and risk scores for a project.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        projectId: { type: SchemaType.STRING, description: "MongoDB Project _id" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "get_firewall_status",
    description: "Inspects Firewall & WAF configuration (challenge mode, custom rules count, kill switch) for a project.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        projectId: { type: SchemaType.STRING, description: "MongoDB Project _id" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "search_repo_files",
    description: "Searches repository file paths matching a keyword in the project's GitHub repo.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        projectId: { type: SchemaType.STRING, description: "MongoDB Project _id" },
        query: { type: SchemaType.STRING, description: "Filename or path substring to match" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "read_repo_file",
    description: "Reads source code from a specific file in the project's GitHub repository (bounded slice).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        projectId: { type: SchemaType.STRING, description: "MongoDB Project _id" },
        filePath: { type: SchemaType.STRING, description: "Relative file path in repo" },
      },
      required: ["projectId", "filePath"],
    },
  },
];

async function executeAgentTool(name, args, userId, defaultProjectId) {
  const pid = args?.projectId || defaultProjectId;

  switch (name) {
    case "list_user_projects": {
      const projects = await Project.find({ userId })
        .select("repoName repoFullName status selectedBranch configuration.frontendPlatform configuration.backendPlatform updatedAt")
        .sort({ updatedAt: -1 })
        .limit(25)
        .lean();
      return { projects };
    }

    case "get_project_deployments": {
      if (!pid) return { error: "projectId is required" };
      const owned = await Project.findOne({ _id: pid, userId }).select("_id repoName").lean();
      if (!owned) return { error: "Project not found or access denied" };
      const deps = await Deployment.find({ projectId: pid })
        .select("type platform status deploymentUrl errorMessage createdAt logs")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean();
      return {
        deployments: deps.map((d) => ({
          _id: d._id,
          type: d.type,
          platform: d.platform,
          status: d.status,
          deploymentUrl: d.deploymentUrl,
          errorMessage: d.errorMessage || null,
          createdAt: d.createdAt,
          recentLogs: (d.logs || []).slice(-12).map((l) => `[${l.level}] ${l.step}: ${l.message}`),
        })),
      };
    }

    case "get_project_env_keys": {
      if (!pid) return { error: "projectId is required" };
      const project = await Project.findOne({ _id: pid, userId })
        .select("repoName configuration.envVariables")
        .lean();
      if (!project) return { error: "Project not found or access denied" };
      const mapKeys = (arr = []) =>
        arr.map((e) => ({
          key: e.key,
          isSecret: e.isSecret !== false,
          environments: e.environments || ["production"],
        }));
      return {
        frontend: mapKeys(project.configuration?.envVariables?.frontend),
        backend: mapKeys(project.configuration?.envVariables?.backend),
        shared: mapKeys(project.configuration?.envVariables?.shared),
      };
    }

    case "get_pr_reviews": {
      if (!pid) return { error: "projectId is required" };
      const owned = await Project.findOne({ _id: pid, userId }).select("_id").lean();
      if (!owned) return { error: "Project not found or access denied" };
      const reviews = await AgentReview.find({ projectId: pid, userId })
        .select("prNumber prTitle prState riskScore status summary findings createdAt")
        .sort({ createdAt: -1 })
        .limit(8)
        .lean();
      return { reviews };
    }

    case "get_firewall_status": {
      if (!pid) return { error: "projectId is required" };
      const owned = await Project.findOne({ _id: pid, userId }).select("_id").lean();
      if (!owned) return { error: "Project not found or access denied" };
      const fw = await FirewallConfig.findOne({ projectId: pid })
        .select("attackChallengeMode systemMitigations botProtection rules ipBlocks sdkVerification")
        .lean();
      return {
        firewall: fw || { systemMitigations: true, attackChallengeMode: false, customRulesCount: 0 },
      };
    }

    case "search_repo_files": {
      if (!pid) return { error: "projectId is required" };
      const project = await Project.findOne({ _id: pid, userId }).lean();
      if (!project) return { error: "Project not found or access denied" };
      const { owner, repo } = extractOwnerAndRepo(project);
      const token = await resolveGithubTokenForUser(userId);
      const github = new GitHubService(token);
      const branch = project.selectedBranch || (await github.getDefaultBranch(owner, repo));
      const sha = await github.getBranchSha(owner, repo, branch);
      const tree = await github.getRepoTree(owner, repo, sha);
      const q = String(args?.query || "").trim().toLowerCase();
      const matched = q ? tree.filter((p) => p.toLowerCase().includes(q)) : tree;
      return { branch, files: matched.slice(0, 60), totalMatched: matched.length };
    }

    case "read_repo_file": {
      if (!pid || !args?.filePath) return { error: "projectId and filePath are required" };
      const project = await Project.findOne({ _id: pid, userId }).lean();
      if (!project) return { error: "Project not found or access denied" };
      const { owner, repo } = extractOwnerAndRepo(project);
      const token = await resolveGithubTokenForUser(userId);
      const github = new GitHubService(token);
      const branch = project.selectedBranch || (await github.getDefaultBranch(owner, repo));
      const meta = await github.getFileContentMeta(owner, repo, args.filePath, branch);
      if (!meta || !meta.content) return { error: `File "${args.filePath}" not found` };
      const lines = meta.content.split(/\r?\n/).slice(0, 260);
      return {
        filePath: meta.path,
        branch,
        content: lines.map((l, i) => `${i + 1}: ${l}`).join("\n").slice(0, 12000),
      };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

export async function runAgentChatTurn({
  userId,
  threadId,
  projectId,
  userMessage,
  onEvent,
}) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  let thread;
  if (threadId) {
    thread = await AgentChatThread.findOne({ _id: threadId, userId });
    if (!thread) throw new Error("Chat thread not found.");
  } else {
    thread = await AgentChatThread.create({
      userId,
      projectId: projectId || null,
      title: String(userMessage).trim().slice(0, 56) || "New Agent Chat",
      messages: [],
    });
  }

  const effectiveProjectId = projectId || thread.projectId || null;
  let projectContextText = "Scope: All User Projects";
  if (effectiveProjectId) {
    const p = await Project.findOne({ _id: effectiveProjectId, userId })
      .select("repoName repoFullName selectedBranch configuration.frontendPlatform configuration.backendPlatform")
      .lean();
    if (p) {
      projectContextText = `Focused Project: ${p.repoFullName || p.repoName} (ID: ${p._id}, Branch: ${p.selectedBranch || "main"}, FE: ${p.configuration?.frontendPlatform || "none"}, BE: ${p.configuration?.backendPlatform || "none"})`;
    }
  }

  const historyContents = (thread.messages || []).slice(-12).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  thread.messages.push({
    role: "user",
    content: userMessage,
    toolCalls: [],
    createdAt: new Date(),
  });
  thread.lastMessageAt = new Date();
  if (thread.messages.length === 1) {
    thread.title = String(userMessage).trim().slice(0, 56) || "New Agent Chat";
  }
  await thread.save();

  onEvent?.("thread", { threadId: thread._id, title: thread.title });

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const modelName = "gemini-2.5-flash";
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction: `You are DeployAI Agent — a senior full-stack, security, and cloud infrastructure engineer inside the DeployAI dashboard.
${projectContextText}
Use the provided tools whenever the user asks about their repositories, code, failed deployments, PR reviews, firewall status, or environment variable keys.
Never invent file contents, deployment errors, or PR findings — inspect them first with tools.
Never claim access to secret env var values (you only inspect keys for security). Provide concise, actionable engineering answers with clean code blocks when proposing fixes.`,
    tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
  });

  const chat = model.startChat({ history: historyContents });
  const toolCallsRecorded = [];
  let totalTokens = 0;

  let currentResponse = await chat.sendMessage(userMessage);
  totalTokens += Number(currentResponse.response.usageMetadata?.totalTokenCount || 0);

  for (let round = 0; round < 5; round += 1) {
    const calls = currentResponse.response.functionCalls?.() || [];
    if (!calls || calls.length === 0) break;

    const responseParts = [];
    for (const call of calls) {
      onEvent?.("tool_call", { name: call.name, args: call.args || {} });
      let toolOutput;
      try {
        toolOutput = await executeAgentTool(call.name, call.args || {}, userId, effectiveProjectId);
      } catch (toolErr) {
        toolOutput = { error: toolErr.message };
      }
      const summary = toolOutput?.error
        ? `Error: ${toolOutput.error}`
        : `Completed ${call.name}`;
      toolCallsRecorded.push({ name: call.name, summary });
      onEvent?.("tool_result", { name: call.name, summary });

      responseParts.push({
        functionResponse: {
          name: call.name,
          response: toolOutput,
        },
      });
    }

    currentResponse = await chat.sendMessage(responseParts);
    totalTokens += Number(currentResponse.response.usageMetadata?.totalTokenCount || 0);
  }

  const finalText = currentResponse.response.text()?.trim() || "I inspected your workspace but couldn't generate a response.";

  // Stream text cleanly in responsive chunks for smooth live rendering
  const chunkSize = 24;
  for (let i = 0; i < finalText.length; i += chunkSize) {
    onEvent?.("token", { text: finalText.slice(i, i + chunkSize) });
  }

  thread.messages.push({
    role: "assistant",
    content: finalText,
    toolCalls: toolCallsRecorded,
    tokensUsed: totalTokens,
    createdAt: new Date(),
  });
  thread.totalTokens = (thread.totalTokens || 0) + totalTokens;
  thread.lastMessageAt = new Date();
  await thread.save();

  await AiUsage.create({
    userId,
    projectId: effectiveProjectId || undefined,
    feature: "agent_chat",
    model: modelName,
    tokensUsed: totalTokens,
  }).catch(() => {});

  onEvent?.("done", {
    threadId: thread._id,
    title: thread.title,
    tokensUsed: totalTokens,
    toolCalls: toolCallsRecorded,
  });

  return thread;
}
