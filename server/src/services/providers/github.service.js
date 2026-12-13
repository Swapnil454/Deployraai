import axios from 'axios';

export class GitHubService {
  constructor(token) {
    this.token = token;
    this.api = axios.create({
      baseURL: 'https://api.github.com',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
      },
      timeout: 15000,
    });
  }

  async getDefaultBranch(owner, repo) {
    const res = await this.api.get(`/repos/${owner}/${repo}`);
    return res.data.default_branch;
  }

  async getBranchSha(owner, repo, branch) {
    const res = await this.api.get(`/repos/${owner}/${repo}/git/refs/heads/${branch}`);
    return res.data.object.sha;
  }

  async getRepoTree(owner, repo, sha) {
    try {
      const res = await this.api.get(`/repos/${owner}/${repo}/git/trees/${sha}?recursive=1`);
      if (res.data && res.data.tree) {
        // Filter out typical noise directories to save tokens
        return res.data.tree
          .filter(item => item.type === 'blob' && !item.path.includes('node_modules/') && !item.path.includes('.git/') && !item.path.includes('dist/') && !item.path.includes('build/'))
          .map(item => item.path);
      }
      return [];
    } catch (err) {
      console.error("Failed to get repo tree:", err.message);
      return [];
    }
  }

  async getRawRepoTree(owner, repo, ref) {
    const res = await this.api.get(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
    const tree = Array.isArray(res.data?.tree) ? res.data.tree : [];
    const entries = tree
      .filter((item) => {
        const p = item.path || '';
        return !p.startsWith('.git/') && p !== '.git' && !p.includes('node_modules/');
      })
      .map((item) => ({
        path: item.path,
        type: item.type === 'tree' ? 'directory' : 'file',
        size: typeof item.size === 'number' ? item.size : 0,
        sha: item.sha,
      }));
    return {
      sha: res.data?.sha || ref,
      truncated: Boolean(res.data?.truncated),
      entries,
    };
  }

  async getFileContentMeta(owner, repo, path, ref) {
    try {
      const cleanPath = String(path || '').replace(/^\/+/, '');
      const encodedPath = cleanPath.split('/').map(encodeURIComponent).join('/');
      const res = await this.api.get(`/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`);
      const data = res.data;
      if (Array.isArray(data)) {
        return null;
      }
      const size = typeof data.size === 'number' ? data.size : 0;
      const rawBase64 = typeof data.content === 'string' ? data.content.replace(/\n/g, '') : '';
      const buffer = rawBase64 ? Buffer.from(rawBase64, 'base64') : Buffer.alloc(0);
      const isBinary = buffer.includes(0);
      return {
        path: data.path || cleanPath,
        size,
        sha: data.sha,
        htmlUrl: data.html_url || null,
        isBinary,
        content: isBinary ? null : buffer.toString('utf8'),
      };
    } catch (err) {
      if (err.response && err.response.status === 404) {
        return null;
      }
      throw err;
    }
  }

  async createBranch(owner, repo, newBranchName, sourceSha) {
    await this.api.post(`/repos/${owner}/${repo}/git/refs`, {
      ref: `refs/heads/${newBranchName}`,
      sha: sourceSha,
    });
  }

  async getFileContent(owner, repo, path, branch) {
    try {
      const res = await this.api.get(`/repos/${owner}/${repo}/contents/${path}?ref=${branch}`);
      const content = Buffer.from(res.data.content, 'base64').toString('utf8');
      return { content, sha: res.data.sha };
    } catch (err) {
      if (err.response && err.response.status === 404) {
        return null; // File doesn't exist
      }
      throw err;
    }
  }

  async createOrUpdateFile(owner, repo, path, message, content, sha, branch) {
    const data = {
      message,
      content: Buffer.from(content).toString('base64'),
      branch,
    };
    if (sha) {
      data.sha = sha;
    }
    const res = await this.api.put(`/repos/${owner}/${repo}/contents/${path}`, data);
    return res.data;
  }

  async createPullRequest(owner, repo, title, body, head, base) {
    const res = await this.api.post(`/repos/${owner}/${repo}/pulls`, {
      title,
      body,
      head,
      base,
    });
    return res.data;
  }

  async listPullRequests(owner, repo, state = 'all', perPage = 30, page = 1) {
    const res = await this.api.get(`/repos/${owner}/${repo}/pulls`, {
      params: { state, per_page: perPage, page, sort: 'updated', direction: 'desc' },
    });
    return Array.isArray(res.data) ? res.data : [];
  }

  async getPullRequest(owner, repo, pullNumber) {
    const res = await this.api.get(`/repos/${owner}/${repo}/pulls/${pullNumber}`);
    return res.data;
  }

  async getPullRequestFiles(owner, repo, pullNumber) {
    const res = await this.api.get(`/repos/${owner}/${repo}/pulls/${pullNumber}/files`, {
      params: { per_page: 100 },
    });
    return Array.isArray(res.data) ? res.data : [];
  }

  async createPullRequestReview(owner, repo, pullNumber, { body, commitId, event = 'COMMENT', comments = [] }) {
    const payload = { body, event };
    if (commitId) payload.commit_id = commitId;
    if (Array.isArray(comments) && comments.length > 0) payload.comments = comments;
    const res = await this.api.post(`/repos/${owner}/${repo}/pulls/${pullNumber}/reviews`, payload);
    return res.data;
  }

  async createPullRequestComment(owner, repo, pullNumber, body) {
    const res = await this.api.post(`/repos/${owner}/${repo}/issues/${pullNumber}/comments`, { body });
    return res.data;
  }

  async listRepoWebhooks(owner, repo) {
    const res = await this.api.get(`/repos/${owner}/${repo}/hooks`, { params: { per_page: 100 } });
    return Array.isArray(res.data) ? res.data : [];
  }

  async createRepoWebhook(owner, repo, webhookUrl, secret, events = ['pull_request']) {
    const res = await this.api.post(`/repos/${owner}/${repo}/hooks`, {
      name: 'web',
      active: true,
      events,
      config: {
        url: webhookUrl,
        content_type: 'json',
        secret,
        insecure_ssl: '0',
      },
    });
    return res.data;
  }

  async deleteRepoWebhook(owner, repo, hookId) {
    await this.api.delete(`/repos/${owner}/${repo}/hooks/${hookId}`);
  }

  async getCommit(owner, repo, ref) {
    const res = await this.api.get(`/repos/${owner}/${repo}/commits/${encodeURIComponent(ref)}`);
    return res.data;
  }

  async getRepoTarball(owner, repo, ref, maxBytes = 25 * 1024 * 1024) {
    const res = await this.api.get(
      `/repos/${owner}/${repo}/tarball/${encodeURIComponent(ref)}`,
      {
        responseType: 'arraybuffer',
        maxContentLength: maxBytes,
        maxBodyLength: maxBytes,
        timeout: 30000,
      }
    );
    return Buffer.from(res.data);
  }

  async createCommitStatus(owner, repo, sha, { state, context = 'DeployAI Security Scan', description, targetUrl }) {
    const payload = {
      state, // 'error' | 'failure' | 'pending' | 'success'
      context,
      description: String(description || '').slice(0, 140),
    };
    if (targetUrl) payload.target_url = targetUrl;
    const res = await this.api.post(`/repos/${owner}/${repo}/statuses/${encodeURIComponent(sha)}`, payload);
    return res.data;
  }
}
