import Deployment from '../models/Deployment.js';
import Project from '../models/Project.js';
import ConnectedAccount from '../models/ConnectedAccount.js';
import User from '../models/User.js';
import { decryptSecret, encryptSecret } from '../utils/encryption.js';
import { captureDeploymentScreenshot } from '../services/screenshot.service.js';
import { getVercelToken, getVercelUser, createVercelProject, updateVercelEnvVars, triggerVercelDeploy, getVercelDeployments, getVercelProjects, getVercelProject, getVercelDeploymentEvents, updateVercelProject } from './providers/vercel.service.js';
import { getRailwayToken, getRailwayMe, getRailwayWorkspaces, createRailwayProject, getProjectEnvironments, createRailwayService, setRailwayVariables, triggerRailwayDeployment } from './providers/railway.service.js';
import { getRenderToken, getRenderOwner, createRenderWebService, getRenderDeployStatus, updateRenderEnvVars, triggerRenderDeploy, getRenderService, getRenderDeploys } from './providers/render.service.js';

export const createLog = (level, step, message, metadata = {}) => ({ level, step, message, metadata, timestamp: new Date() });

export const appendLog = async (deploymentId, level, step, message, metadata={}) => {
  const logEntry = createLog(level, step, message, metadata);
  
  const deployment = await Deployment.findById(deploymentId);
  if (!deployment) return;

  await Deployment.updateOne(
    { _id: deploymentId },
    { $push: { logs: { $each: [logEntry], $slice: -1000 } } }
  );

  if (deployment.type !== 'full' && deployment.orchestrationGroupId) {
    await Deployment.updateOne(
      { orchestrationGroupId: deployment.orchestrationGroupId, type: 'full' },
      { $push: { logs: { $each: [logEntry], $slice: -1000 } } }
    );
  }
};

export const startFrontendProviderDeployment = async (deployment, project, injectedEnvVars = []) => {
  const projectId = project._id;
  const userId = project.userId;
  const platform = project.configuration.frontendPlatform;

  await appendLog(deployment._id, 'info', 'init', `Starting frontend deployment on ${platform}`);

  const token = await getVercelToken(userId);
  if (!token) throw new Error("Vercel is not connected. Please connect it first.");
  
  const user = await getVercelUser(token);
  const envVarsMap = new Map();
  if (project.configuration.envVariables?.shared) {
    for (const env of project.configuration.envVariables.shared) {
      if (env.key && env.key.trim() !== '') {
        envVarsMap.set(env.key, {
          value: decryptSecret(env.valueEncrypted) || "",
          isSecret: env.isSecret,
          environments: env.environments
        });
      }
    }
  }
  if (project.configuration.envVariables && project.configuration.envVariables.frontend) {
    for (const env of project.configuration.envVariables.frontend) {
      if (env.key && env.key.trim() !== '') {
        envVarsMap.set(env.key, {
          value: decryptSecret(env.valueEncrypted) || "",
          isSecret: env.isSecret,
          environments: env.environments
        });
      }
    }
  }
  if (injectedEnvVars && injectedEnvVars.length > 0) {
    for (const env of injectedEnvVars) {
      if (env.key && env.key.trim() !== '') {
        envVarsMap.set(env.key, { value: env.value || "", isSecret: false, environments: ["production", "preview", "development"] });
      }
    }
  }
  const envVars = Array.from(envVarsMap, ([key, data]) => ({ key, ...data }));

  let providerServiceId = project.configuration.vercelProjectId;
  let deploymentUrl;
  let dashboardUrl;
  let providerDeploymentId = null;
  const safeRepoName = (project.repoName || 'app').toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  let projectName = `${safeRepoName}-deployra`;
  let installCommandPayload = project.configuration.installCommand;

  if (providerServiceId) {
    await appendLog(deployment._id, 'info', 'project_update', `Found existing Vercel project (${projectName}). Preparing redeployment...`);
    await updateVercelEnvVars(token, providerServiceId, envVars);
    await updateVercelProject(token, providerServiceId, { installCommand: installCommandPayload || null });
    
    await appendLog(deployment._id, 'info', 'deploy_trigger', 'Triggering redeployment on Vercel...');
    try {
      const deployRes = await triggerVercelDeploy(token, {
        name: projectName, projectId: providerServiceId, repoFullName: project.repoFullName, branch: project.selectedBranch
      });
      providerDeploymentId = deployRes.id || deployRes.uid || null;
      deploymentUrl = deployRes.url ? `https://${deployRes.url}` : null;
    } catch (deployErr) {
      throw new Error('Vercel API trigger failed: ' + deployErr.message);
    }
  } else {
    await appendLog(deployment._id, 'info', 'project_create', 'Creating new Vercel Project linked to GitHub...');
    try {
      const vercelProj = await createVercelProject(token, {
        name: projectName, repoFullName: project.repoFullName, branch: project.selectedBranch,
        rootDir: project.configuration.frontendRoot, buildCommand: project.configuration.frontendBuildCommand,
        installCommand: installCommandPayload, outputDirectory: project.configuration.outputDirectory, envVars
      });
      providerServiceId = vercelProj.id;
      project.configuration.vercelProjectId = providerServiceId;
      await Project.updateOne({ _id: project._id }, { $set: { 'configuration.vercelProjectId': providerServiceId } });
    } catch (createErr) {
      if (createErr.message.includes('already in use') || createErr.message.includes('exists')) {
        const projectsRes = await getVercelProjects(token);
        const existingProj = projectsRes.projects.find(p => p.name === projectName);
        if (existingProj) {
          providerServiceId = existingProj.id;
          project.configuration.vercelProjectId = providerServiceId;
          await Project.updateOne({ _id: project._id }, { $set: { 'configuration.vercelProjectId': providerServiceId } });
          await updateVercelEnvVars(token, providerServiceId, envVars);
        } else throw createErr;
      } else throw createErr;
    }
    
    await appendLog(deployment._id, 'info', 'deploy_trigger', 'Triggering initial Vercel deployment...');
    const deployRes = await triggerVercelDeploy(token, {
      name: projectName, projectId: providerServiceId, repoFullName: project.repoFullName, branch: project.selectedBranch
    });
    providerDeploymentId = deployRes.id || deployRes.uid || null;
    deploymentUrl = deployRes.url ? `https://${deployRes.url}` : null;
  }

  dashboardUrl = `https://vercel.com/${user.username}/${projectName}`;
  await Deployment.findByIdAndUpdate(deployment._id, {
    providerServiceId,
    ...(providerDeploymentId ? { providerDeploymentId } : {}),
    deploymentUrl,
    providerUrl: deploymentUrl,
    providerDashboardUrl: dashboardUrl
  });

  return { token, providerServiceId, providerDeploymentId, username: user.username, projectName };
};

export const checkFrontendProviderStatus = async (deploymentId, token, providerServiceId, pollStartTime, username, projectName, domainSnapshot) => {
  const deploysResp = await getVercelDeployments(token, providerServiceId);
  if (!deploysResp || !deploysResp.deployments) return { done: false, status: 'initializing' };

  const validDeployments = deploysResp.deployments.filter(d => d.createdAt > pollStartTime);
  if (validDeployments.length === 0) return { done: false, status: 'queued' };

  const latest = validDeployments[0];
  const status = latest.readyState; 

  if (status === 'READY') {
    let deploymentUrl = domainSnapshot?.frontendPrimaryDomain ? `https://${domainSnapshot.frontendPrimaryDomain}` : `https://${latest.url}`;
    let dashboardUrl = latest.inspectorUrl || `https://vercel.com/${username}/${projectName}`;
    
    try {
      const projectData = await getVercelProject(token, providerServiceId);
      if (projectData && projectData.targets && projectData.targets.production) {
        const prodTarget = projectData.targets.production;
        const mainAlias = (prodTarget.alias || []).find(a => a.includes('vercel.app')) || (prodTarget.alias || [])[0];
        if (mainAlias) deploymentUrl = `https://${mainAlias}`;
        else if (prodTarget.url) deploymentUrl = `https://${prodTarget.url}`;
      }
    } catch(e) {}

    await Deployment.findByIdAndUpdate(deploymentId, {
      deploymentUrl, providerUrl: deploymentUrl, providerDashboardUrl: dashboardUrl, providerDeploymentId: latest.uid || latest.id
    });
    return { done: true, status: 'completed', url: deploymentUrl, dashboardUrl };
  } else if (status === 'ERROR' || status === 'CANCELED') {
    const failedVercelDeployId = latest.uid || latest.id;
    let errorMsg = `Vercel build failed with status: ${status}`;
    const logLines = [];
    try {
      const events = await getVercelDeploymentEvents(token, failedVercelDeployId);
      if (events && events.length > 0) {
        for (const ev of events) {
          const msg = ev.text || ev.payload?.text || ev.message || ev.payload?.info?.name;
          if (msg && typeof msg === 'string' && msg.trim()) {
            logLines.push(msg.trim());
          }
        }
      }
      if (latest.errorMessage) {
        logLines.unshift(`Vercel Error: ${latest.errorMessage}${latest.errorCode ? ` (${latest.errorCode})` : ''}`);
      }
    } catch(e) {}

    if (logLines.length > 0) {
      errorMsg += `\nLogs:\n${logLines.slice(-120).join('\n')}`;
    }

    await Deployment.findByIdAndUpdate(deploymentId, {
      ...(failedVercelDeployId ? { providerDeploymentId: failedVercelDeployId } : {}),
      providerDashboardUrl: latest.inspectorUrl || `https://vercel.com/${username}/${projectName}`,
    });

    return { done: true, status: 'failed', error: errorMsg, logLines: logLines.slice(-120) };
  }

  return { done: false, status: status.toLowerCase() };
};

export const startBackendProviderDeployment = async (deployment, project, injectedEnvVars = []) => {
  const projectId = project._id;
  const userId = project.userId;
  const platform = project.configuration.backendPlatform;
  const safeRepoName = (project.repoName || 'app').toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const projectName = `${safeRepoName}-deployra`;

  if (platform === 'railway') {
    const token = await getRailwayToken(userId);
    if (!token) throw new Error("Railway is not connected.");
    
    let teamId = null;
    try {
      const workspacesRes = await getRailwayWorkspaces(token);
      const teams = workspacesRes?.teams?.edges || workspacesRes?.me?.teams?.edges;
      if (teams && teams.length > 0) teamId = teams[0].node.id;
    } catch (wsErr) {}

    let providerProjectId = project.configuration.railwayProjectId;
    if (!providerProjectId) {
      await appendLog(deployment._id, 'info', 'project_create', 'Creating Railway project');
      const railProj = await createRailwayProject(token, `deploy-ai-${projectId.toString().slice(-6)}`, teamId);
      providerProjectId = railProj.projectCreate.id;
      project.configuration.railwayProjectId = providerProjectId;
      await Project.updateOne({ _id: project._id }, { $set: { 'configuration.railwayProjectId': providerProjectId } });
    }

    const envs = await getProjectEnvironments(token, providerProjectId);
    const providerEnvironmentId = envs.environments.edges[0].node.id;

    let providerServiceId;
    try {
      const railSvc = await createRailwayService(token, providerProjectId, {
        name: 'backend', repoFullName: project.repoFullName, branch: project.selectedBranch
      });
      providerServiceId = railSvc.serviceCreate.id;
    } catch (svcErr) {
      const railSvc = await createRailwayService(token, providerProjectId, { name: 'backend' });
      providerServiceId = railSvc.serviceCreate.id;
    }

    const varsMap = {};
    if (project.configuration.envVariables?.shared) {
      for (const env of project.configuration.envVariables.shared) {
        if (env.key && env.key.trim() !== '') varsMap[env.key] = decryptSecret(env.valueEncrypted);
      }
    }
    if (project.configuration.envVariables && project.configuration.envVariables.backend) {
      for (const env of project.configuration.envVariables.backend) {
        if (env.key && env.key.trim() !== '') varsMap[env.key] = decryptSecret(env.valueEncrypted);
      }
    }
    if (injectedEnvVars && injectedEnvVars.length > 0) {
      for (const env of injectedEnvVars) varsMap[env.key] = env.value;
    }
    await setRailwayVariables(token, providerProjectId, providerEnvironmentId, providerServiceId, varsMap);

    await appendLog(deployment._id, 'info', 'deploy_trigger', 'Triggering Railway deployment');
    await triggerRailwayDeployment(token, providerServiceId, providerEnvironmentId);

    const dashboardUrl = `https://railway.app/project/${providerProjectId}`;
    await Deployment.findByIdAndUpdate(deployment._id, {
       providerProjectId, providerEnvironmentId, providerServiceId,
       providerUrl: dashboardUrl, providerDashboardUrl: dashboardUrl
    });

    let railwayUrl = null;
    if (deployment.domainSnapshot?.backendPrimaryDomain) {
      railwayUrl = `https://${deployment.domainSnapshot.backendPrimaryDomain}`;
    }

    return { platform: 'railway', token, providerServiceId, providerEnvironmentId, newDeployId: null, url: railwayUrl, dashboardUrl };
  } else if (platform === 'render') {
    const token = await getRenderToken(userId);
    if (!token) throw new Error('Render is not connected.');
    const owner = await getRenderOwner(token);
    
    const varsMap = {};
    if (project.configuration.envVariables?.shared) {
       for (const env of project.configuration.envVariables.shared) {
          if (env.key && env.key.trim() !== '') varsMap[env.key] = decryptSecret(env.valueEncrypted);
       }
    }
    if (project.configuration.envVariables && project.configuration.envVariables.backend) {
       for (const env of project.configuration.envVariables.backend) {
          if (env.key && env.key.trim() !== '') varsMap[env.key] = decryptSecret(env.valueEncrypted);
       }
    }
    if (injectedEnvVars && injectedEnvVars.length > 0) {
       for (const env of injectedEnvVars) varsMap[env.key] = env.value;
    }
    const envVarsArray = Object.entries(varsMap).map(([key, value]) => ({ key, value }));
    
    let providerServiceId = deployment.providerServiceId || project.configuration.renderServiceId;
    if (!providerServiceId) {
       await appendLog(deployment._id, 'info', 'project_create', 'Creating Render Web Service...');
       const renderSvc = await createRenderWebService(token, owner.id, {
         name: projectName, repoFullName: project.repoFullName, branch: project.selectedBranch,
         rootDir: project.configuration.backendRoot, buildCommand: project.configuration.backendBuildCommand,
         startCommand: project.configuration.backendStartCommand, envVars: envVarsArray
       });
       providerServiceId = renderSvc.id || renderSvc.service?.id;
       project.configuration.renderServiceId = providerServiceId;
       await Project.updateOne({ _id: project._id }, { $set: { 'configuration.renderServiceId': providerServiceId } });
    } else {
       await updateRenderEnvVars(token, providerServiceId, envVarsArray);
    }
       
    await appendLog(deployment._id, 'info', 'deploy_trigger', 'Triggering Render deployment');
    const deployTriggerRes = await triggerRenderDeploy(token, providerServiceId);
    const newDeployId = deployTriggerRes?.deploy?.id || deployTriggerRes?.id;
    
    const dashboardUrl = `https://dashboard.render.com/web/${providerServiceId}`;
    await Deployment.findByIdAndUpdate(deployment._id, {
       providerServiceId,
       ...(newDeployId ? { providerDeploymentId: newDeployId } : {}),
       providerUrl: dashboardUrl,
       providerDashboardUrl: dashboardUrl
    });

    return { platform: 'render', token, providerServiceId, newDeployId, dashboardUrl };
  }
};

export const checkBackendProviderStatus = async (deploymentId, token, platform, providerServiceId, providerDeploymentId, domainSnapshot) => {
  if (platform === 'railway') {
    // Railway marks as completed instantly in API
    let railwayUrl = domainSnapshot?.backendPrimaryDomain ? `https://${domainSnapshot.backendPrimaryDomain}` : null;
    return { done: true, status: 'completed', url: railwayUrl };
  } else if (platform === 'render') {
    if (!providerDeploymentId) {
      try {
        const deploys = await getRenderDeploys(token, providerServiceId);
        if (deploys && deploys.length > 0) {
          providerDeploymentId = deploys[0].deploy?.id || deploys[0].id;
        }
      } catch (e) {}
    }
    
    if (!providerDeploymentId) return { done: false, status: 'initializing' };
    
    const deployStatus = await getRenderDeployStatus(token, providerServiceId, providerDeploymentId);
    const st = deployStatus?.deploy?.status || deployStatus?.status;
    if (st === 'live') {
      let pollRenderUrl = domainSnapshot?.backendPrimaryDomain ? `https://${domainSnapshot.backendPrimaryDomain}` : null;
      try {
        if (!pollRenderUrl) {
          const svcDetails = await getRenderService(token, providerServiceId);
          const rawUrl = svcDetails?.serviceDetails?.url || svcDetails?.service?.url || svcDetails?.url;
          if (rawUrl) pollRenderUrl = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
        }
      } catch(e) {}
      await Deployment.findByIdAndUpdate(deploymentId, {
        providerDeploymentUrl: pollRenderUrl, deploymentUrl: pollRenderUrl
      });
      return { done: true, status: 'completed', url: pollRenderUrl };
    } else if (st === 'build_failed' || st === 'update_failed' || st === 'canceled' || st === 'deactivated') {
      const logLines = [];
      try {
        const url = process.env.RENDER_API_URL || 'https://api.render.com/v1';
        const logsRes = await fetch(`${url}/services/${providerServiceId}/logs?limit=100`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        if (logsRes.ok) {
          const text = await logsRes.text();
          try {
            const parsed = JSON.parse(text);
            const entries = Array.isArray(parsed) ? parsed : (parsed.logs || []);
            for (const entry of entries) {
              const msg = entry.message || entry.text || (typeof entry === 'string' ? entry : '');
              if (msg && msg.trim()) logLines.push(msg.trim());
            }
          } catch {
            text.split('\n').filter(Boolean).forEach((l) => logLines.push(l.trim()));
          }
        }
      } catch (e) {}
      const detail = deployStatus?.deploy?.finishedAt ? ` (${deployStatus.deploy.status})` : '';
      const errorMsg = `Render build ${st}${detail}` + (logLines.length ? `\nLogs:\n${logLines.slice(-100).join('\n')}` : '');
      return { done: true, status: 'failed', error: errorMsg, logLines: logLines.slice(-100) };
    }
    return { done: false, status: st };
  }
};

export const updateBackendEnvAndRedeploy = async (deployment, project, frontendUrl, backendProviderCtx) => {
  try {
    const platform = backendProviderCtx.platform;
    const token = backendProviderCtx.token;
    
    const Project = (await import('../models/Project.js')).default;
    const latestProject = await Project.findById(project._id);
    if (!latestProject) throw new Error("Project not found");
    
    const targetEnv = latestProject.configuration.envVariables.backend?.find(e => e.isFrontendUrlTarget);
    if (!targetEnv) {
      await appendLog(deployment._id, 'info', 'env_setup', 'No backend variable marked for Frontend URL injection. Skipping backend background redeploy.');
      return;
    }
    
    await appendLog(deployment._id, 'info', 'env_setup', `Injecting Frontend URL into backend variable: ${targetEnv.key}`);
    
    targetEnv.valueEncrypted = encryptSecret(frontendUrl);
    latestProject.markModified('configuration.envVariables');
    await latestProject.save();
    
    const varsMap = {};
    if (latestProject.configuration.envVariables?.shared) {
      for (const env of latestProject.configuration.envVariables.shared) {
        if (env.key && env.key.trim() !== '') {
           varsMap[env.key] = decryptSecret(env.valueEncrypted);
        }
      }
    }
    if (latestProject.configuration.envVariables && latestProject.configuration.envVariables.backend) {
      for (const env of latestProject.configuration.envVariables.backend) {
        if (env.key && env.key.trim() !== '') {
           varsMap[env.key] = decryptSecret(env.valueEncrypted);
        }
      }
    }
    varsMap[targetEnv.key] = frontendUrl;
    
    if (platform === 'railway') {
      const providerProjectId = project.configuration.railwayProjectId;
      const providerEnvironmentId = backendProviderCtx.providerEnvironmentId || deployment.providerEnvironmentId;
      const providerServiceId = backendProviderCtx.providerServiceId || deployment.providerServiceId;
      
      await setRailwayVariables(token, providerProjectId, providerEnvironmentId, providerServiceId, varsMap);
      await appendLog(deployment._id, 'info', 'deploy_trigger', 'Triggering Railway background redeployment to apply Frontend URL');
      await triggerRailwayDeployment(token, providerServiceId, providerEnvironmentId);
      
    } else if (platform === 'render') {
      const providerServiceId = backendProviderCtx.providerServiceId || deployment.providerServiceId;
      const envVarsArray = Object.entries(varsMap).map(([key, value]) => ({ key, value }));
      
      await updateRenderEnvVars(token, providerServiceId, envVarsArray);
      await appendLog(deployment._id, 'info', 'deploy_trigger', 'Triggering Render background redeployment to apply Frontend URL');
      await triggerRenderDeploy(token, providerServiceId);
    }
    
  } catch (err) {
    await appendLog(deployment._id, 'error', 'env_setup', `Failed to inject Frontend URL into backend: ${err.message}`);
    console.error("Failed to update backend env and redeploy:", err);
  }
};
