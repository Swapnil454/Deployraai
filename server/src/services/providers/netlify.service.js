import ConnectedAccount from "../../models/ConnectedAccount.js";
import { decryptSecret } from "../../utils/encryption.js";

const NETLIFY_API_BASE = "https://api.netlify.com/api/v1";

export const getNetlifyToken = async (userId) => {
  const account = await ConnectedAccount.findOne({
    userId,
    provider: "netlify",
    status: "connected",
  });
  if (!account) {
    throw new Error("Netlify account not connected.");
  }
  if (account.accessTokenEncrypted) {
    return decryptSecret(account.accessTokenEncrypted);
  }
  if (account.accessToken) {
    return account.accessToken;
  }
  throw new Error("Netlify token unavailable.");
};

export const netlifyAPI = async (token, method, endpoint, body = null) => {
  const url = `${NETLIFY_API_BASE}${endpoint}`;
  const options = {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(15000),
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const text = await response.text();

  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    if (!response.ok) {
      throw new Error(`Netlify API HTTP ${response.status}: ${text.slice(0, 120)}`);
    }
    throw new Error(`Netlify API parse error: ${err.message}`);
  }

  if (!response.ok) {
    throw new Error(data?.message || data?.error || `Netlify API Error: ${response.status}`);
  }

  return data;
};

export const getNetlifyDeploy = async (token, deployId) => {
  return netlifyAPI(token, "GET", `/deploys/${encodeURIComponent(deployId)}`);
};

export const listNetlifyDeployFiles = async (token, deployId) => {
  return netlifyAPI(token, "GET", `/deploys/${encodeURIComponent(deployId)}/files`);
};

export const listNetlifyDeployFunctions = async (token, deployId) => {
  return netlifyAPI(token, "GET", `/deploys/${encodeURIComponent(deployId)}/functions`);
};

export const getNetlifyDeployFile = async (token, deployId, filePath) => {
  const normalizedPath = String(filePath || "").replace(/^\/+/, "");
  const encodedSegments = normalizedPath
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/");

  const url = `${NETLIFY_API_BASE}/deploys/${encodeURIComponent(deployId)}/files/${encodedSegments}`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Netlify File API HTTP ${response.status}: ${errText.slice(0, 140)}`);
  }

  const buf = Buffer.from(await response.arrayBuffer());
  return buf.toString("utf8");
};
