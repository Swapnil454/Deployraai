import ConnectedAccount from "../../models/ConnectedAccount.js";
import { decryptSecret } from "../../utils/encryption.js";

const vercelAPI = async (token, method, endpoint, body = null) => {
  const url = `https://api.vercel.com${endpoint}`;
  const options = {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    }
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  options.signal = AbortSignal.timeout(15000);
  const response = await fetch(url, options);
  const text = await response.text();

  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    if (!response.ok) {
      throw new Error(`Vercel API HTTP ${response.status}: ${text.substring(0, 100)}`);
    }
    throw new Error(`Vercel API parsing error: ${err.message}`);
  }

  if (!response.ok) {
    throw new Error(data.error?.message || `Vercel API Error: ${response.status}`);
  }

  return data;
};

export const getVercelToken = async (userId) => {
  const account = await ConnectedAccount.findOne({ userId, provider: 'vercel' });
  if (!account) return null;
  return decryptSecret(account.accessTokenEncrypted);
};

export const getVercelUser = async (token) => {
  const data = await vercelAPI(token, 'GET', '/v2/user');
  return data.user;
};

export const createVercelProject = async (token, config) => {
  const payload = {
    name: config.name,
    framework: config.framework || null,
    gitRepository: {
      type: "github",
      repo: config.repoFullName
    }
  };

  if (config.rootDir && config.rootDir !== '/') {
    payload.rootDirectory = config.rootDir;
  }
  if (config.buildCommand) payload.buildCommand = config.buildCommand;
  if (config.installCommand) payload.installCommand = config.installCommand;
  if (config.outputDirectory) payload.outputDirectory = config.outputDirectory;

  if (config.envVars && config.envVars.length > 0) {
    payload.environmentVariables = config.envVars.map(env => ({
      type: "plain",
      key: env.key,
      value: env.value,
      target: ["production", "preview", "development"]
    }));
  }

  return vercelAPI(token, 'POST', '/v9/projects', payload);
};

export const updateVercelProject = async (token, projectId, updates) => {
  return vercelAPI(token, 'PATCH', `/v9/projects/${projectId}`, updates);
};

export const getVercelEnvVars = async (token, projectId) => {
  return vercelAPI(token, 'GET', `/v9/projects/${projectId}/env`);
};

export const deleteVercelEnvVar = async (token, projectId, envId) => {
  return vercelAPI(token, 'DELETE', `/v9/projects/${projectId}/env/${envId}`);
};

export const updateVercelEnvVars = async (token, projectId, envVars) => {
  // Vercel v10 /env?upsert=true will update existing or create new
  if (!envVars || envVars.length === 0) return;
  
  const VALID_TARGETS = new Set(["production", "preview", "development"]);
  const payload = envVars.map(env => {
    const rawTargets = Array.isArray(env.environments) && env.environments.length > 0
      ? env.environments.filter(t => VALID_TARGETS.has(t))
      : ["production", "preview", "development"];
    return {
      type: env.isSecret === true ? "encrypted" : "plain",
      key: env.key,
      value: env.value,
      target: rawTargets.length > 0 ? rawTargets : ["production", "preview", "development"]
    };
  });

  // Note: Vercel expects a single object for POST /v10/projects/:id/env?upsert=true
  // We'll iterate and push each variable
  for (const env of payload) {
    await vercelAPI(token, 'POST', `/v10/projects/${projectId}/env?upsert=true`, env);
  }
};

export const triggerVercelDeploy = async (token, config) => {
  // Vercel v13 API requires the numeric GitHub repoId
  let repoId = null;
  try {
    const githubRes = await fetch(`https://api.github.com/repos/${config.repoFullName}`, { signal: AbortSignal.timeout(15000) });
    if (githubRes.ok) {
      const githubData = await githubRes.json();
      repoId = githubData.id;
    }
  } catch (err) {
    console.warn("Failed to fetch numeric GitHub repoId:", err.message);
  }

  const payload = {
    name: config.name,
    project: config.projectId || config.projectName, // Vercel project ID or name
    target: "production",
    gitSource: {
      type: "github",
      repo: config.repoFullName,
      ref: config.branch || "main"
    }
  };

  if (repoId) {
    payload.gitSource.repoId = repoId;
  }

  return vercelAPI(token, 'POST', '/v13/deployments', payload);
};

export const getVercelDeployments = async (token, projectId) => {
  // Fetch latest deployments for the project
  return vercelAPI(token, 'GET', `/v6/deployments?projectId=${projectId}&limit=5`);
};

export const deleteVercelDeployment = async (token, deploymentId) => {
  return vercelAPI(token, 'DELETE', `/v13/deployments/${deploymentId}`);
};

export const rollbackVercelDeployment = async (token, projectId, deploymentId) => {
  return vercelAPI(token, 'POST', `/v1/projects/${projectId}/rollback/${deploymentId}`);
};

export const promoteVercelDeployment = async (token, projectId, deploymentId) => {
  return vercelAPI(token, 'POST', `/v10/projects/${projectId}/promote/${deploymentId}`);
};

export const getVercelProjects = async (token) => {
  return vercelAPI(token, 'GET', '/v9/projects');
};

export const deleteVercelProject = async (token, projectId) => {
  return vercelAPI(token, 'DELETE', `/v9/projects/${projectId}`);
};

export const getVercelProject = async (token, projectId) => {
  return vercelAPI(token, 'GET', `/v9/projects/${projectId}`);
};

export const getVercelDeployment = async (token, deploymentId) => {
  return vercelAPI(token, 'GET', `/v13/deployments/${encodeURIComponent(deploymentId)}`);
};

export const getVercelDeploymentFiles = async (token, deploymentId) => {
  return vercelAPI(token, 'GET', `/v6/deployments/${encodeURIComponent(deploymentId)}/files`);
};

export const getVercelDeploymentFileContent = async (token, deploymentId, fileId, filePath = '') => {
  const qs = filePath ? `?path=${encodeURIComponent(filePath)}` : '';
  const url = `https://api.vercel.com/v8/deployments/${encodeURIComponent(deploymentId)}/files/${encodeURIComponent(fileId)}${qs}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Vercel File API HTTP ${response.status}: ${errText.slice(0, 140)}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await response.json();
    if (typeof json?.data === 'string') {
      return Buffer.from(json.data, 'base64').toString('utf8');
    }
    return JSON.stringify(json, null, 2);
  }

  const buf = Buffer.from(await response.arrayBuffer());
  return buf.toString('utf8');
};

export const assignVercelAlias = async (token, deploymentId, alias) => {
  return vercelAPI(token, 'POST', `/v2/deployments/${deploymentId}/aliases`, { alias });
};

export const getVercelDeploymentEvents = async (token, deploymentId) => {
  const url = `https://api.vercel.com/v2/deployments/${deploymentId}/events`;
  const options = {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`
    }
  };
  options.signal = AbortSignal.timeout(15000);
  const response = await fetch(url, options);
  const text = await response.text();
  try {
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : (data.events || []);
  } catch (err) {
    const lines = text.split('\n').filter(Boolean);
    const events = [];
    for (const line of lines) {
      try {
        events.push(JSON.parse(line));
      } catch (e) {}
    }
    return events;
  }
};

export const addVercelDomain = async (token, projectId, domain) => {
  const payload = { name: domain };
  const data = await vercelAPI(token, 'POST', `/v10/projects/${projectId}/domains`, payload);
  return data;
};

export const getVercelDomain = async (token, projectId, domain) => {
  const data = await vercelAPI(token, 'GET', `/v9/projects/${projectId}/domains/${domain}`);
  return data;
};

export const forceVerifyVercelDomain = async (token, projectId, domain) => {
  const data = await vercelAPI(token, 'POST', `/v9/projects/${projectId}/domains/${domain}/verify`);
  return data;
};

export const removeVercelDomain = async (token, projectId, domain) => {
  const data = await vercelAPI(token, 'DELETE', `/v9/projects/${projectId}/domains/${domain}`);
  return data;
};

export const updateVercelDomain = async (token, projectId, domain, options) => {
  const data = await vercelAPI(token, 'PATCH', `/v9/projects/${projectId}/domains/${domain}`, options);
  return data;
};

export const validateVercelToken = async (token) => {
  try {
    await vercelAPI(token, 'GET', `/v2/user`);
    return true;
  } catch (error) {
    console.error('Vercel validation error:', error.message || error);
    return false;
  }
};

export const registerVercelLogDrain = async (token, vercelProjectId, internalProjectId, webhookSecret, ingestorUrl) => {
  const payload = {
    name: `Tracepilot — ${internalProjectId}`,
    type: 'ndjson',
    url: `${ingestorUrl}/logs/vercel/${internalProjectId}`,
    secret: webhookSecret,
    projectIds: [vercelProjectId],
    deliveryFormat: 'ndjson',
  };

  return vercelAPI(token, 'POST', '/v1/integrations/log-drains', payload);
};

export const getVercelFirewallConfig = async (token, vercelProjectId) => {
  return vercelAPI(
    token,
    'GET',
    `/v1/security/firewall/config?projectId=${encodeURIComponent(vercelProjectId)}&configVersion=active`
  );
};

export const updateVercelFirewallConfig = async (token, vercelProjectId, body) => {
  return vercelAPI(
    token,
    'PUT',
    `/v1/security/firewall/config?projectId=${encodeURIComponent(vercelProjectId)}`,
    body
  );
};

export const updateVercelAttackMode = async (token, vercelProjectId, attackModeEnabled) => {
  const payload = attackModeEnabled
    ? {
        projectId: vercelProjectId,
        attackModeEnabled: true,
        attackModeActiveUntil: Date.now() + 60 * 60 * 1000,
      }
    : {
        projectId: vercelProjectId,
        attackModeEnabled: false,
      };
  return vercelAPI(token, 'POST', '/v1/security/attack-mode', payload);
};

