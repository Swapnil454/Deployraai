import express from 'express';
import safeRegex from 'safe-regex';
import axios from 'axios';
import { requireAuth, verifyProjectOwnership } from '../middleware/auth.middleware.js';
import Project from '../models/Project.js';

const router = express.Router();

const GROK_PATTERNS = {
  IP: '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',
  IPV4: '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',
  WORD: '\\b\\w+\\b',
  INT: '[+-]?[0-9]+',
  NUMBER: '[+-]?\\d+(?:\\.\\d+)?',
  FLOAT: '[+-]?\\d+(?:\\.\\d+)?',
  NOTSPACE: '\\S+',
  DATA: '.*?',
  GREEDYDATA: '.*',
  UUID: '[A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12}',
  TIMESTAMP_ISO8601: '\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?',
  HTTPDATE: '\\d{2}/[A-Z][a-z]{2}/\\d{4}:\\d{2}:\\d{2}:\\d{2} [+-]\\d{4}',
  URIPATHPARAM: "/[A-Za-z0-9$.+!*'(){},~:;=@#%&/?_\\-]*",
  URIPATH: "/[A-Za-z0-9$.+!*'(){},~:;=@#%&/_\\-]*",
  URI: '[A-Za-z][A-Za-z0-9+.-]*://\\S+',
  USER: '[a-zA-Z0-9._-]+',
  USERNAME: '[a-zA-Z0-9._-]+',
  HOSTNAME: '[A-Za-z0-9._-]+',
  LOGLEVEL: '(?:DEBUG|INFO|WARN|WARNING|ERROR|FATAL|TRACE|CRITICAL|debug|info|warn|warning|error|fatal|trace|critical)',
  QUOTEDSTRING: '(?:"[^"]*"|\'[^\']*\')',
  QS: '(?:"[^"]*"|\'[^\']*\')',
};

function compileGrokPatternString(pattern) {
  return String(pattern || '').replace(
    /%\{([A-Z0-9_]+)(?::([a-zA-Z_][a-zA-Z0-9_]*))?\}/g,
    (_match, token, field) => {
      const inner = GROK_PATTERNS[token] || '\\S+';
      return field ? `(?<${field}>${inner})` : `(?:${inner})`;
    }
  );
}

function compileAndValidatePattern(patternType, pattern) {
  const trimmed = String(pattern || '').trim();
  if (!trimmed) {
    return { error: 'Pattern is required' };
  }
  if (!['regex', 'grok'].includes(patternType)) {
    return { error: 'Pattern type must be "regex" or "grok"' };
  }

  let regexSource = trimmed;
  if (patternType === 'grok') {
    if (!/%\{[A-Z0-9_]+:[a-zA-Z_][a-zA-Z0-9_]*\}/.test(trimmed)) {
      return { error: 'Grok pattern must include at least one named capture like %{IP:client_ip} or %{WORD:method}.' };
    }
    regexSource = compileGrokPatternString(trimmed);
  } else if (!/\(\?<[a-zA-Z_][a-zA-Z0-9_]*>/.test(trimmed)) {
    return { error: 'Regex pattern must include at least one Named Capture Group, e.g. (?<field_name>\\S+).' };
  }

  let compiled;
  try {
    compiled = new RegExp(regexSource);
  } catch (e) {
    return { error: `Invalid regular expression syntax: ${e.message}` };
  }

  const redosTarget =
    patternType === 'grok'
      ? trimmed.replace(/%\{([A-Z0-9_]+)(?::([a-zA-Z_][a-zA-Z0-9_]*))?\}/g, 'TOKEN')
      : regexSource;

  if (!safeRegex(redosTarget)) {
    return { error: 'Pattern rejected: vulnerable to catastrophic backtracking (ReDoS). Simplify nested quantifiers.' };
  }

  return { compiled, regexSource };
}

function extractFields(regex, message) {
  const safeMessage = message.length > 2000 ? message.substring(0, 2000) : message;
  const match = safeMessage.match(regex);
  if (!match || !match.groups) return null;

  const extracted = {};
  for (const [k, v] of Object.entries(match.groups)) {
    if (v !== undefined && v !== null) {
      extracted[k] = String(v);
    }
  }
  return Object.keys(extracted).length > 0 ? extracted : null;
}

function notifyIngestorCacheInvalidation(projectId) {
  let ingestorUrl = process.env.INGESTOR_URL || 'http://localhost:4317';
  if (ingestorUrl.includes(process.env.RENDER_EXTERNAL_URL || 'deployraai.onrender.com')) {
    ingestorUrl = 'http://localhost:4317';
  }
  axios
    .post(
      `${ingestorUrl}/logs/internal/invalidate-cache/${encodeURIComponent(projectId)}`,
      {},
      {
        headers: { 'x-internal-secret': process.env.INTERNAL_API_SECRET || '' },
        timeout: 2000,
      }
    )
    .catch(() => {});
}

router.use(requireAuth);

router.get('/:projectId/pipelines', verifyProjectOwnership, async (req, res) => {
  try {
    const project = await Project.findById(req.params.projectId);
    res.json(project?.logPipelines || []);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch log pipelines' });
  }
});

router.post('/:projectId/pipelines', verifyProjectOwnership, async (req, res) => {
  try {
    const { name, patternType, pattern, active } = req.body;
    const cleanName = String(name || '').trim();
    if (!cleanName || !patternType || !pattern) {
      return res.status(400).json({ error: 'Name, patternType, and pattern are required' });
    }

    const validation = compileAndValidatePattern(patternType, pattern);
    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const project = await Project.findById(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Prevent O(N*M) CPU Exhaustion: Limit max pipelines per project
    if (project.logPipelines && project.logPipelines.length >= 10) {
      return res.status(400).json({ error: 'Maximum of 10 log pipelines allowed per project to ensure optimal ingestion performance.' });
    }

    const newPipeline = {
      name: cleanName,
      patternType,
      pattern: String(pattern).trim(),
      active: active !== undefined ? Boolean(active) : true,
    };

    if (!project.logPipelines) {
      project.logPipelines = [];
    }
    project.logPipelines.push(newPipeline);

    await project.save();
    notifyIngestorCacheInvalidation(req.params.projectId);
    res.json(project.logPipelines);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create log pipeline' });
  }
});

router.post('/:projectId/pipelines/test', verifyProjectOwnership, async (req, res) => {
  try {
    const { patternType, pattern, sampleLog, mode = 'single' } = req.body || {};
    const sample = String(sampleLog || '').trim();
    if (!sample) {
      return res.status(400).json({ error: 'Sample raw log line is empty.' });
    }

    if (mode === 'all') {
      const project = await Project.findById(req.params.projectId);
      const activePipelines = (project?.logPipelines || []).filter((p) => p.active);
      if (activePipelines.length === 0) {
        return res.json({
          matched: false,
          fields: null,
          matchedPipeline: null,
          error: 'No active saved pipelines on this project to evaluate.',
        });
      }

      for (const p of activePipelines) {
        const compiled = compileAndValidatePattern(p.patternType, p.pattern);
        if (compiled.error || !compiled.compiled) continue;
        const fields = extractFields(compiled.compiled, sample);
        if (fields) {
          return res.json({
            matched: true,
            fields,
            compiledRegex: compiled.regexSource,
            matchedPipeline: {
              _id: p._id,
              name: p.name,
              patternType: p.patternType,
            },
          });
        }
      }

      return res.json({
        matched: false,
        fields: null,
        matchedPipeline: null,
        error: `None of the ${activePipelines.length} active pipeline(s) matched the sample log line.`,
      });
    }

    const validation = compileAndValidatePattern(patternType, pattern);
    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const fields = extractFields(validation.compiled, sample);
    if (!fields) {
      return res.json({
        matched: false,
        fields: null,
        compiledRegex: validation.regexSource,
        error: 'Pattern did not match the sample log line or extracted no named fields.',
      });
    }

    return res.json({
      matched: true,
      fields,
      compiledRegex: validation.regexSource,
      matchedPipeline: null,
    });
  } catch (err) {
    console.error('[LogPipelines] Test failed:', err);
    res.status(500).json({ error: 'Failed to test pipeline pattern' });
  }
});

router.patch('/:projectId/pipelines/reorder', verifyProjectOwnership, async (req, res) => {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array is required' });
    }
    const project = await Project.findById(req.params.projectId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const byId = new Map((project.logPipelines || []).map((p) => [p._id.toString(), p]));
    const reordered = [];
    for (const id of orderedIds) {
      const found = byId.get(String(id));
      if (found) {
        reordered.push(found);
        byId.delete(String(id));
      }
    }
    for (const leftover of byId.values()) {
      reordered.push(leftover);
    }

    project.logPipelines = reordered;
    await project.save();
    notifyIngestorCacheInvalidation(req.params.projectId);
    res.json({ success: true, logPipelines: project.logPipelines });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to reorder log pipelines' });
  }
});

router.patch('/:projectId/pipelines/:pipelineId', verifyProjectOwnership, async (req, res) => {
  try {
    const project = await Project.findById(req.params.projectId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const pipeline = (project.logPipelines || []).find(
      (p) => p._id.toString() === req.params.pipelineId
    );
    if (!pipeline) {
      return res.status(404).json({ error: 'Log pipeline not found' });
    }

    const nextName = req.body.name !== undefined ? String(req.body.name).trim() : pipeline.name;
    const nextType = req.body.patternType !== undefined ? req.body.patternType : pipeline.patternType;
    const nextPattern = req.body.pattern !== undefined ? String(req.body.pattern).trim() : pipeline.pattern;
    const nextActive = req.body.active !== undefined ? Boolean(req.body.active) : pipeline.active;

    if (!nextName) {
      return res.status(400).json({ error: 'Pipeline name cannot be empty' });
    }

    if (req.body.patternType !== undefined || req.body.pattern !== undefined) {
      const validation = compileAndValidatePattern(nextType, nextPattern);
      if (validation.error) {
        return res.status(400).json({ error: validation.error });
      }
    }

    pipeline.name = nextName;
    pipeline.patternType = nextType;
    pipeline.pattern = nextPattern;
    pipeline.active = nextActive;

    await project.save();
    notifyIngestorCacheInvalidation(req.params.projectId);
    res.json({ success: true, logPipelines: project.logPipelines, pipeline });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update log pipeline' });
  }
});

router.delete('/:projectId/pipelines/:pipelineId', verifyProjectOwnership, async (req, res) => {
  try {
    const project = await Project.findById(req.params.projectId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    project.logPipelines = (project.logPipelines || []).filter(
      (p) => p._id.toString() !== req.params.pipelineId
    );
    await project.save();
    notifyIngestorCacheInvalidation(req.params.projectId);
    res.json({ success: true, logPipelines: project.logPipelines });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete log pipeline' });
  }
});

export default router;
