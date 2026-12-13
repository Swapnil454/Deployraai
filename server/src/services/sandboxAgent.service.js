import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import AiUsage from "../models/AiUsage.js";
import {
  SANDBOX_LIMITS,
  execInSandbox,
  listSandboxFiles,
  readSandboxFile,
  writeSandboxFile,
  refreshSandboxTunnels,
  sanitizePosixPath,
} from "./sandboxRuntime.service.js";

const SANDBOX_AGENT_TOOLS = [
  {
    name: "list_files",
    description: "Lists files and folders inside a directory of the isolated Linux sandbox.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        path: { type: SchemaType.STRING, description: "Directory path inside sandbox, e.g. /workspace or /workspace/repo" },
      },
      required: ["path"],
    },
  },
  {
    name: "read_file",
    description: "Reads UTF-8 source code or config file inside the sandbox.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        path: { type: SchemaType.STRING, description: "File path inside sandbox" },
      },
      required: ["path"],
    },
  },
  {
    name: "write_file",
    description: "Creates or overwrites a UTF-8 file inside the sandbox. Parent directories must already exist or be created first via run_command.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        path: { type: SchemaType.STRING, description: "Target file path inside sandbox" },
        content: { type: SchemaType.STRING, description: "Complete UTF-8 file content to write" },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "run_command",
    description: "Executes a bash shell command inside the isolated Linux sandbox (npm install, tests, builds, mkdir, git status, background servers with logs, curl checks). Returns exitCode, stdout, stderr.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        command: { type: SchemaType.STRING, description: "Bash command to run" },
        cwd: { type: SchemaType.STRING, description: "Working directory (defaults to sandbox workdir)" },
      },
      required: ["command"],
    },
  },
  {
    name: "search_files",
    description: "Searches filenames or source text across files in the sandbox directory.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        pattern: { type: SchemaType.STRING, description: "Search term or regex pattern" },
        path: { type: SchemaType.STRING, description: "Directory to search in (default /workspace)" },
      },
      required: ["pattern"],
    },
  },
  {
    name: "refresh_tunnels",
    description: "Refreshes and returns public HTTPS *.modal.host preview URLs for any servers listening on exposed ports.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {},
    },
  },
];

function summarizeToolArgs(name, args) {
  if (!args || typeof args !== "object") return "";
  if (name === "run_command") return String(args.command || "").slice(0, 140);
  if (name === "read_file" || name === "list_files" || name === "write_file") {
    return String(args.path || "");
  }
  if (name === "search_files") return `${args.pattern || ""} in ${args.path || "/workspace"}`;
  return "";
}

export async function runSandboxAgentTask(
  sandboxDoc,
  userId,
  { prompt, agentMode = "deployai", io = null } = {}
) {
  if (sandboxDoc.status !== "running") {
    throw new Error("Sandbox must be running before starting an agent task.");
  }

  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) throw new Error("Agent prompt is required.");
  if (cleanPrompt.length > 8000) throw new Error("Prompt exceeds 8000 characters.");

  const started = Date.now();
  const room = `sandbox:${sandboxDoc._id}`;
  const mode = ["deployai", "claude", "codex", "opencode"].includes(agentMode)
    ? agentMode
    : "deployai";

  // Mode B: External CLI headless execution (claude -p / codex exec / opencode run)
  if (mode !== "deployai") {
    if (sandboxDoc.blockNetwork) {
      throw new Error(
        `${mode} CLI requires outbound API connectivity. Switch to DeployAI Built-in Agent or enable outbound network.`
      );
    }

    const cliPromptFile = "/tmp/.deployai_agent_prompt.txt";
    await writeSandboxFile(sandboxDoc, cliPromptFile, cleanPrompt);

    const cliCommandMap = {
      claude: `if ! command -v claude >/dev/null 2>&1; then echo "Claude Code CLI is not installed in this image. Switch to Node 22 template or run DeployAI Agent." >&2; exit 1; fi; claude -p "$(cat '${cliPromptFile}')" --output-format text`,
      codex: `if ! command -v codex >/dev/null 2>&1; then echo "OpenAI Codex CLI is not installed in this image. Switch to Node 22 template or run DeployAI Agent." >&2; exit 1; fi; codex exec "$(cat '${cliPromptFile}')"`,
      opencode: `if ! command -v opencode >/dev/null 2>&1; then echo "OpenCode CLI is not installed in this image. Switch to Node 22 template or run DeployAI Agent." >&2; exit 1; fi; opencode run "$(cat '${cliPromptFile}')"`,
    };

    const steps = [
      {
        tool: `${mode}_cli`,
        argsSummary: cleanPrompt.slice(0, 140),
        resultSummary: "Executed non-interactive CLI run inside sandbox",
        ranAt: new Date(),
      },
    ];

    io?.to(room).emit("sandbox:agent_step", {
      sandboxId: String(sandboxDoc._id),
      step: steps[0],
    });

    const execRes = await execInSandbox(sandboxDoc, cliCommandMap[mode], {
      cwd: sandboxDoc.workdir || "/workspace",
      timeoutMs: SANDBOX_LIMITS.MAX_EXEC_TIMEOUT_MS,
      io,
    });

    const summary =
      execRes.exitCode === 0
        ? execRes.stdout || `${mode} completed successfully.`
        : `${mode} exited with code ${execRes.exitCode}:\n${execRes.stderr || execRes.stdout}`;

    const runEntry = {
      prompt: cleanPrompt,
      agentMode: mode,
      status: execRes.exitCode === 0 ? "completed" : "failed",
      summary: summary.slice(0, 16000),
      filesChanged: [],
      steps,
      tokensUsed: 0,
      durationMs: Date.now() - started,
      ranAt: new Date(),
    };

    sandboxDoc.agentRuns = [...(sandboxDoc.agentRuns || []).slice(-14), runEntry];
    await sandboxDoc.save();
    io?.to(room).emit("sandbox:agent_done", {
      sandboxId: String(sandboxDoc._id),
      run: runEntry,
    });
    return { run: runEntry, sandbox: sandboxDoc.toObject() };
  }

  // Mode A: DeployAI Autonomous Coding Agent (Multi-turn tool loop inside live container)
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing in server environment.");
  }

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const modelName = "gemini-2.5-flash";
  const workdir = sandboxDoc.workdir || "/workspace";

  const systemInstruction = `You are DeployAI Autonomous Coding Agent operating directly inside a live isolated Linux sandbox container.
Workspace root: ${workdir}
Repo: ${sandboxDoc.repoFullName ? `${sandboxDoc.repoFullName} (${sandboxDoc.branch || "main"})` : "Custom scratch workspace"}
Network mode: ${sandboxDoc.blockNetwork ? "OFFLINE (all outbound network blocked)" : "Outbound allowed"}
Exposed TLS ports: ${sandboxDoc.exposedPorts?.length ? sandboxDoc.exposedPorts.join(", ") : "none"}

Rules:
1. Always inspect files first using list_files or read_file before assuming project structure or code.
2. When making changes, write complete, clean code via write_file (create parent directories with run_command mkdir -p if needed).
3. ALWAYS verify your changes by actually running build, test, syntax checks, or curl probes via run_command. Never claim tests pass unless you observed exitCode === 0.
4. If starting a background web server on one of the exposed ports, bind to 0.0.0.0, background it cleanly (nohup ... > /tmp/app.log 2>&1 &), sleep 1s and curl http://127.0.0.1:<port>, and call refresh_tunnels so the user gets live HTTPS links.
5. In your final response, summarize: what was inspected, exact files created/modified, commands run with exit codes, and verified outcome.`;

  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction,
    tools: [{ functionDeclarations: SANDBOX_AGENT_TOOLS }],
  });

  const chat = model.startChat();
  const recordedSteps = [];
  const filesChangedSet = new Set();
  let totalTokens = 0;

  let currentResponse = await chat.sendMessage(cleanPrompt);
  totalTokens += Number(currentResponse.response.usageMetadata?.totalTokenCount || 0);

  for (let round = 0; round < 10; round += 1) {
    const calls = currentResponse.response.functionCalls?.() || [];
    if (!calls || calls.length === 0) break;

    const responseParts = [];
    for (const call of calls) {
      const args = call.args || {};
      const argsSummary = summarizeToolArgs(call.name, args);
      let toolResult;
      let resultSummary = "ok";

      try {
        if (call.name === "list_files") {
          const listing = await listSandboxFiles(sandboxDoc, args.path || workdir);
          toolResult = {
            path: listing.path,
            entries: listing.entries.slice(0, 120),
          };
          resultSummary = `${listing.entries.length} entries`;
        } else if (call.name === "read_file") {
          const file = await readSandboxFile(sandboxDoc, args.path);
          toolResult = {
            path: file.path,
            size: file.size,
            content: String(file.content || "").slice(0, 24_000),
          };
          resultSummary = `Read ${file.size} bytes`;
        } else if (call.name === "write_file") {
          const targetPath = sanitizePosixPath(args.path, workdir);
          const written = await writeSandboxFile(sandboxDoc, targetPath, args.content || "");
          filesChangedSet.add(written.path);
          toolResult = written;
          resultSummary = `Wrote ${written.size} bytes`;
        } else if (call.name === "run_command") {
          const res = await execInSandbox(sandboxDoc, args.command, {
            cwd: args.cwd || workdir,
            timeoutMs: 90_000,
            io,
          });
          toolResult = {
            exitCode: res.exitCode,
            stdout: String(res.stdout || "").slice(0, 16_000),
            stderr: String(res.stderr || "").slice(0, 8_000),
            durationMs: res.durationMs,
          };
          resultSummary = `exit ${res.exitCode} (${res.durationMs}ms)`;
        } else if (call.name === "search_files") {
          const searchDir = sanitizePosixPath(args.path || workdir, workdir);
          const safePattern = String(args.pattern || "").replace(/'/g, "'\\''").slice(0, 120);
          const res = await execInSandbox(
            sandboxDoc,
            `grep -rnI --exclude-dir=node_modules --exclude-dir=.git -- '${safePattern}' '${searchDir}' | head -n 80`,
            { cwd: workdir, timeoutMs: 20_000 }
          );
          toolResult = {
            matches: String(res.stdout || "").trim(),
          };
          resultSummary = res.stdout?.trim()
            ? `${res.stdout.trim().split("\n").length} matches`
            : "No matches";
        } else if (call.name === "refresh_tunnels") {
          const tunnels = await refreshSandboxTunnels(sandboxDoc);
          toolResult = { tunnels };
          resultSummary = `${tunnels.length} preview URLs`;
        } else {
          toolResult = { error: `Unknown tool: ${call.name}` };
          resultSummary = "Unknown tool";
        }
      } catch (toolErr) {
        toolResult = { error: toolErr?.message || "Tool execution failed" };
        resultSummary = `Error: ${toolErr?.message || "failed"}`;
      }

      const stepObj = {
        tool: call.name,
        argsSummary,
        resultSummary,
        ranAt: new Date(),
      };
      recordedSteps.push(stepObj);
      io?.to(room).emit("sandbox:agent_step", {
        sandboxId: String(sandboxDoc._id),
        step: stepObj,
      });

      responseParts.push({
        functionResponse: {
          name: call.name,
          response: toolResult,
        },
      });
    }

    currentResponse = await chat.sendMessage(responseParts);
    totalTokens += Number(currentResponse.response.usageMetadata?.totalTokenCount || 0);
  }

  const finalSummary =
    currentResponse.response.text()?.trim() ||
    "Completed sandbox inspection and execution steps.";

  const runEntry = {
    prompt: cleanPrompt,
    agentMode: "deployai",
    status: "completed",
    summary: finalSummary.slice(0, 16_000),
    filesChanged: Array.from(filesChangedSet),
    steps: recordedSteps,
    tokensUsed: totalTokens,
    durationMs: Date.now() - started,
    ranAt: new Date(),
  };

  sandboxDoc.agentRuns = [...(sandboxDoc.agentRuns || []).slice(-14), runEntry];
  await sandboxDoc.save();

  await AiUsage.create({
    userId,
    projectId: sandboxDoc.projectId || undefined,
    feature: "agent_chat",
    model: modelName,
    tokensUsed: totalTokens,
  }).catch(() => {});

  io?.to(room).emit("sandbox:agent_done", {
    sandboxId: String(sandboxDoc._id),
    run: runEntry,
  });

  return { run: runEntry, sandbox: sandboxDoc.toObject() };
}
