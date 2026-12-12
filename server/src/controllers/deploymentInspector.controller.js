import Deployment from "../models/Deployment.js";
import {
  fetchDeploymentResources,
  fetchDeploymentSourceTree,
  fetchDeploymentSourceFile,
  fetchDeploymentOpenGraph,
} from "../services/deploymentInspector.service.js";

async function loadOwnedDeployment(deploymentId, userId) {
  const deployment = await Deployment.findById(deploymentId).populate(
    "projectId",
    "repoName repoFullName repoOwner defaultBranch"
  );
  if (!deployment) {
    const err = new Error("Deployment not found");
    err.statusCode = 404;
    throw err;
  }
  if (deployment.userId.toString() !== userId.toString()) {
    const err = new Error("Access denied");
    err.statusCode = 403;
    throw err;
  }
  return deployment;
}

export const getDeploymentResources = async (req, res) => {
  try {
    const { deploymentId } = req.params;
    const deployment = await loadOwnedDeployment(deploymentId, req.user.userId);
    const data = await fetchDeploymentResources(deployment, req.user.userId);
    res.json(data);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to load deployment resources" });
  }
};

export const getDeploymentSourceTree = async (req, res) => {
  try {
    const { deploymentId } = req.params;
    const mode = req.query.mode === "output" ? "output" : "git";
    const deployment = await loadOwnedDeployment(deploymentId, req.user.userId);
    const data = await fetchDeploymentSourceTree(deployment, req.user.userId, mode);
    res.json(data);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to load deployment source tree" });
  }
};

export const getDeploymentSourceFile = async (req, res) => {
  try {
    const { deploymentId } = req.params;
    const mode = req.query.mode === "output" ? "output" : "git";
    const path = typeof req.query.path === "string" ? req.query.path : "";
    const fileId = typeof req.query.fileId === "string" ? req.query.fileId : "";
    const deployment = await loadOwnedDeployment(deploymentId, req.user.userId);
    const data = await fetchDeploymentSourceFile(deployment, req.user.userId, { mode, path, fileId });
    res.json(data);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to load source file" });
  }
};

export const getDeploymentOpenGraph = async (req, res) => {
  try {
    const { deploymentId } = req.params;
    const path = typeof req.query.path === "string" ? req.query.path : "/";
    const renderJs = req.query.renderJs === "true";
    const deployment = await loadOwnedDeployment(deploymentId, req.user.userId);
    const data = await fetchDeploymentOpenGraph(deployment, { path, renderJs });
    res.json(data);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to inspect Open Graph metadata" });
  }
};
