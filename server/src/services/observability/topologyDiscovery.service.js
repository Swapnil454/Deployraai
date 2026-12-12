import Project from '../../models/Project.js';
import Monitor from '../../models/Monitor.js';
import DomainSetup from '../../models/DomainSetup.js';
import Deployment from '../../models/Deployment.js';
import User from '../../models/User.js';
import { GitHubService } from '../providers/github.service.js';
import { decryptSecret } from '../../utils/encryption.js';

const STATIC_SCAN_CACHE = new Map(); // key -> { data, expiresAt }
const STATIC_CACHE_TTL_MS = 5 * 60 * 1000;

// Maps env variable key names (never secret values) -> integration definitions
const ENV_INTEGRATION_RULES = [
  // Email providers
  { keyPattern: /RESEND_API_KEY|RESEND_KEY/i, id: 'email:resend', label: 'Resend Email API', category: 'email', provider: 'Resend' },
  { keyPattern: /SENDGRID_API_KEY/i, id: 'email:sendgrid', label: 'SendGrid Email', category: 'email', provider: 'Twilio SendGrid' },
  { keyPattern: /MAILGUN_API_KEY|MAILGUN_DOMAIN/i, id: 'email:mailgun', label: 'Mailgun Email', category: 'email', provider: 'Mailgun' },
  { keyPattern: /POSTMARK_SERVER_TOKEN|POSTMARK_API/i, id: 'email:postmark', label: 'Postmark Email', category: 'email', provider: 'Postmark' },
  { keyPattern: /BREVO_API_KEY|SENDINBLUE_API_KEY/i, id: 'email:brevo', label: 'Brevo Email API', category: 'email', provider: 'Brevo' },
  { keyPattern: /^(SMTP_|MAIL_HOST|EMAIL_HOST|NODEMAILER_)/i, id: 'email:smtp', label: 'SMTP Mail Server', category: 'email', provider: 'SMTP' },
  { keyPattern: /^(EMAIL_FROM|MAIL_FROM)$/i, id: 'email:mail_config', label: 'Transactional Email', category: 'email', provider: 'Email Service' },

  // AI / LLM providers
  { keyPattern: /OPENAI_API_KEY/i, id: 'ai:openai', label: 'OpenAI API', category: 'ai', provider: 'OpenAI' },
  { keyPattern: /GEMINI_API_KEY|GOOGLE_GENERATIVE_AI|GOOGLE_AI_API_KEY/i, id: 'ai:gemini', label: 'Google Gemini AI', category: 'ai', provider: 'Google AI' },
  { keyPattern: /ANTHROPIC_API_KEY|CLAUDE_API_KEY/i, id: 'ai:anthropic', label: 'Anthropic Claude AI', category: 'ai', provider: 'Anthropic' },
  { keyPattern: /GROQ_API_KEY/i, id: 'ai:groq', label: 'Groq AI API', category: 'ai', provider: 'Groq' },
  { keyPattern: /MISTRAL_API_KEY/i, id: 'ai:mistral', label: 'Mistral AI', category: 'ai', provider: 'Mistral' },
  { keyPattern: /OPENROUTER_API_KEY/i, id: 'ai:openrouter', label: 'OpenRouter AI', category: 'ai', provider: 'OpenRouter' },
  { keyPattern: /COHERE_API_KEY/i, id: 'ai:cohere', label: 'Cohere AI', category: 'ai', provider: 'Cohere' },
  { keyPattern: /REPLICATE_API_TOKEN/i, id: 'ai:replicate', label: 'Replicate AI', category: 'ai', provider: 'Replicate' },
  { keyPattern: /HUGGINGFACE|HF_TOKEN/i, id: 'ai:huggingface', label: 'HuggingFace Inference', category: 'ai', provider: 'HuggingFace' },

  // Payments
  { keyPattern: /STRIPE_SECRET_KEY|STRIPE_PUBLISHABLE_KEY|STRIPE_WEBHOOK_SECRET/i, id: 'pay:stripe', label: 'Stripe Payments', category: 'payments', provider: 'Stripe' },
  { keyPattern: /RAZORPAY_KEY/i, id: 'pay:razorpay', label: 'Razorpay Payments', category: 'payments', provider: 'Razorpay' },
  { keyPattern: /PAYPAL_CLIENT/i, id: 'pay:paypal', label: 'PayPal Payments', category: 'payments', provider: 'PayPal' },
  { keyPattern: /LEMONSQUEEZY/i, id: 'pay:lemonsqueezy', label: 'Lemon Squeezy', category: 'payments', provider: 'Lemon Squeezy' },

  // Databases
  { keyPattern: /^(POSTGRES_URI|POSTGRES_URL|DATABASE_URL|PG_URI|PGHOST|NEON_DATABASE_URL)$/i, id: 'db:postgresql', label: 'PostgreSQL', category: 'database', provider: 'PostgreSQL' },
  { keyPattern: /^(MONGO_URI|MONGODB_URI|MONGO_URL)$/i, id: 'db:mongodb', label: 'MongoDB', category: 'database', provider: 'MongoDB' },
  { keyPattern: /^SUPABASE_(URL|SERVICE_ROLE_KEY|ANON_KEY)$/i, id: 'db:supabase', label: 'Supabase', category: 'database', provider: 'Supabase' },
  { keyPattern: /^(MYSQL_URL|MYSQL_HOST)$/i, id: 'db:mysql', label: 'MySQL', category: 'database', provider: 'MySQL' },
  { keyPattern: /^CLICKHOUSE_(URL|HOST)$/i, id: 'db:clickhouse', label: 'ClickHouse Analytics DB', category: 'database', provider: 'ClickHouse' },

  // Caches & Queues
  { keyPattern: /^(REDIS_URL|REDIS_HOST|UPSTASH_REDIS_REST_URL)$/i, id: 'cache:redis', label: 'Redis Cache', category: 'cache', provider: 'Redis' },
  { keyPattern: /^(KAFKA_|CLOUDKARAFKA_)/i, id: 'queue:kafka', label: 'Apache Kafka', category: 'queue', provider: 'Kafka' },
  { keyPattern: /^(RABBITMQ_|AMQP_URL|CLOUDAMQP_URL)$/i, id: 'queue:rabbitmq', label: 'RabbitMQ', category: 'queue', provider: 'RabbitMQ' },

  // Object Storage / Media
  { keyPattern: /^CLOUDINARY_/i, id: 'storage:cloudinary', label: 'Cloudinary Media', category: 'storage', provider: 'Cloudinary' },
  { keyPattern: /^(AWS_S3_|S3_BUCKET|AWS_ACCESS_KEY_ID)/i, id: 'storage:s3', label: 'AWS S3 Storage', category: 'storage', provider: 'Amazon S3' },
  { keyPattern: /^(R2_|CLOUDFLARE_R2_)/i, id: 'storage:r2', label: 'Cloudflare R2', category: 'storage', provider: 'Cloudflare R2' },
  { keyPattern: /^UPLOADTHING_/i, id: 'storage:uploadthing', label: 'UploadThing Storage', category: 'storage', provider: 'UploadThing' },

  // Auth & Identity
  { keyPattern: /^CLERK_/i, id: 'auth:clerk', label: 'Clerk Auth', category: 'auth', provider: 'Clerk' },
  { keyPattern: /^AUTH0_/i, id: 'auth:auth0', label: 'Auth0 Identity', category: 'auth', provider: 'Auth0' },
  { keyPattern: /^FIREBASE_/i, id: 'auth:firebase', label: 'Firebase Services', category: 'auth', provider: 'Firebase' },
  { keyPattern: /^GOOGLE_CLIENT_ID$/i, id: 'auth:google_oauth', label: 'Google OAuth', category: 'auth', provider: 'Google Identity' },

  // Messaging / Notifications / Observability
  { keyPattern: /^TWILIO_/i, id: 'msg:twilio', label: 'Twilio SMS / Voice', category: 'messaging', provider: 'Twilio' },
  { keyPattern: /^SLACK_(WEBHOOK|BOT|TOKEN)/i, id: 'msg:slack', label: 'Slack Webhooks', category: 'messaging', provider: 'Slack' },
  { keyPattern: /^DISCORD_(WEBHOOK|BOT|TOKEN)/i, id: 'msg:discord', label: 'Discord Webhooks', category: 'messaging', provider: 'Discord' },
  { keyPattern: /^TELEGRAM_BOT_TOKEN$/i, id: 'msg:telegram', label: 'Telegram Bot API', category: 'messaging', provider: 'Telegram' },
  { keyPattern: /^SENTRY_DSN$/i, id: 'ext:sentry', label: 'Sentry Error Tracking', category: 'external_api', provider: 'Sentry' },
];

// Maps npm / PyPI / Go / Ruby / PHP / Java / Rust packages -> integration definitions
const PACKAGE_INTEGRATION_RULES = [
  // Email (Node / Python / Go / Ruby / PHP / Rust / Java)
  { pkgPattern: /^resend$|resend-go|resend-php|resend-ruby/i, id: 'email:resend', label: 'Resend Email API', category: 'email', provider: 'Resend' },
  { pkgPattern: /^nodemailer$|^lettre$|^fastapi-mail$|^spring-boot-starter-mail$/i, id: 'email:smtp', label: 'SMTP / Mailer', category: 'email', provider: 'SMTP / Nodemailer' },
  { pkgPattern: /^@sendgrid\/mail$|^sendgrid$/i, id: 'email:sendgrid', label: 'SendGrid Email', category: 'email', provider: 'Twilio SendGrid' },
  { pkgPattern: /^mailgun/i, id: 'email:mailgun', label: 'Mailgun Email', category: 'email', provider: 'Mailgun' },
  { pkgPattern: /^postmark$/i, id: 'email:postmark', label: 'Postmark Email', category: 'email', provider: 'Postmark' },

  // AI / LLM
  { pkgPattern: /^openai$|go-openai|async-openai|ruby-openai|openai-php/i, id: 'ai:openai', label: 'OpenAI API', category: 'ai', provider: 'OpenAI' },
  { pkgPattern: /^@google\/(generative-ai|genai)$|^google-generativeai$|^google-genai$|generative-ai-go/i, id: 'ai:gemini', label: 'Google Gemini AI', category: 'ai', provider: 'Google AI' },
  { pkgPattern: /^@anthropic-ai\/sdk$|^anthropic$/i, id: 'ai:anthropic', label: 'Anthropic Claude AI', category: 'ai', provider: 'Anthropic' },
  { pkgPattern: /^groq-sdk$|^groq$/i, id: 'ai:groq', label: 'Groq AI API', category: 'ai', provider: 'Groq' },
  { pkgPattern: /^mistralai$|^@mistralai\//i, id: 'ai:mistral', label: 'Mistral AI', category: 'ai', provider: 'Mistral' },
  { pkgPattern: /^ai$|^langchain|^@langchain\//i, id: 'ai:sdk', label: 'AI / LLM SDK', category: 'ai', provider: 'AI SDK' },

  // Payments
  { pkgPattern: /^stripe$|stripe-go|stripe-php|stripe-java/i, id: 'pay:stripe', label: 'Stripe Payments', category: 'payments', provider: 'Stripe' },
  { pkgPattern: /^razorpay$/i, id: 'pay:razorpay', label: 'Razorpay Payments', category: 'payments', provider: 'Razorpay' },

  // Databases
  { pkgPattern: /^pg$|^@neondatabase\/serverless$|^postgres$|^psycopg2(?:-binary)?$|^psycopg$|^asyncpg$|lib\/pq|jackc\/pgx|tokio-postgres|postgresql/i, id: 'db:postgresql', label: 'PostgreSQL', category: 'database', provider: 'PostgreSQL' },
  { pkgPattern: /^mongoose$|^mongodb$|^pymongo$|^motor$|^mongoid$|mongo-driver|spring-boot-starter-data-mongodb/i, id: 'db:mongodb', label: 'MongoDB', category: 'database', provider: 'MongoDB' },
  { pkgPattern: /^@supabase\/supabase-js$|^supabase$|supabase-go/i, id: 'db:supabase', label: 'Supabase', category: 'database', provider: 'Supabase' },
  { pkgPattern: /^mysql2?$|^pymysql$|^aiomysql$|^mysqlclient$/i, id: 'db:mysql', label: 'MySQL', category: 'database', provider: 'MySQL' },
  { pkgPattern: /^@clickhouse\/client$|^clickhouse-connect$|^clickhouse-driver$/i, id: 'db:clickhouse', label: 'ClickHouse DB', category: 'database', provider: 'ClickHouse' },

  // Caches & Queues
  { pkgPattern: /^ioredis$|^redis$|^@upstash\/redis$|go-redis|upstash-redis|predis|spring-boot-starter-data-redis/i, id: 'cache:redis', label: 'Redis Cache', category: 'cache', provider: 'Redis' },
  { pkgPattern: /^bullmq$|^bull$|^celery$|^sidekiq$/i, id: 'queue:jobs', label: 'Background Job Queue', category: 'queue', provider: 'Job Queue' },
  { pkgPattern: /^amqplib$|^pika$|^kombu$|amqp091-go|spring-boot-starter-amqp/i, id: 'queue:rabbitmq', label: 'RabbitMQ', category: 'queue', provider: 'RabbitMQ' },
  { pkgPattern: /^kafkajs$|^kafka-python$|^aiokafka$|kafka-go|spring-kafka/i, id: 'queue:kafka', label: 'Apache Kafka', category: 'queue', provider: 'Kafka' },

  // Storage
  { pkgPattern: /^cloudinary$/i, id: 'storage:cloudinary', label: 'Cloudinary Media', category: 'storage', provider: 'Cloudinary' },
  { pkgPattern: /^@aws-sdk\/client-s3$|^aws-sdk$|^boto3$|aws-sdk-go|aws-sdk-s3|aws-sdk-php|aws-java-sdk/i, id: 'storage:s3', label: 'AWS S3 Storage', category: 'storage', provider: 'Amazon S3' },
  { pkgPattern: /^uploadthing$|^@uploadthing\//i, id: 'storage:uploadthing', label: 'UploadThing Storage', category: 'storage', provider: 'UploadThing' },

  // Auth & Messaging
  { pkgPattern: /^@clerk\/|^clerk-backend-api$/i, id: 'auth:clerk', label: 'Clerk Auth', category: 'auth', provider: 'Clerk' },
  { pkgPattern: /^firebase-admin$|^firebase$/i, id: 'auth:firebase', label: 'Firebase Services', category: 'auth', provider: 'Firebase' },
  { pkgPattern: /^twilio$|twilio-ruby|twilio\/sdk/i, id: 'msg:twilio', label: 'Twilio SMS / Voice', category: 'messaging', provider: 'Twilio' },
  { pkgPattern: /^@slack\/web-api$|^@slack\/webhook$|^slack-sdk$/i, id: 'msg:slack', label: 'Slack API', category: 'messaging', provider: 'Slack' },
  { pkgPattern: /^discord\.js$|^discord\.py$/i, id: 'msg:discord', label: 'Discord Bot', category: 'messaging', provider: 'Discord' },
  { pkgPattern: /^telegraf$|^node-telegram-bot-api$|^python-telegram-bot$|^aiogram$/i, id: 'msg:telegram', label: 'Telegram Bot API', category: 'messaging', provider: 'Telegram' },
  { pkgPattern: /^@sentry\/|^sentry-sdk$|sentry-go|sentry-ruby|sentry\/sentry-laravel/i, id: 'ext:sentry', label: 'Sentry Monitoring', category: 'external_api', provider: 'Sentry' },
];

const IGNORE_LITERAL_URL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'example.com',
  'www.w3.org',
  'schemas.openxmlformats.org',
  'reactjs.org',
  'react.dev',
  'nodejs.org',
  'vitejs.dev',
  'github.com',
  'raw.githubusercontent.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'deployraai.onrender.com',
  'deployraai-56i8.onrender.com',
]);

function normalizePath(root, file) {
  const cleanRoot = String(root || '/').replace(/^\/+|\/+$/g, '');
  return cleanRoot ? `${cleanRoot}/${file}` : file;
}

function parseDepsFromManifest(filename, content) {
  const deps = new Set();
  if (!content) return [];
  if (filename.endsWith('package.json')) {
    try {
      const parsed = JSON.parse(content);
      for (const k of Object.keys(parsed.dependencies || {})) deps.add(k);
      for (const k of Object.keys(parsed.devDependencies || {})) deps.add(k);
    } catch {}
  } else if (filename.endsWith('requirements.txt')) {
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const pkg = trimmed.split(/[=<>!~\[\s]/)[0]?.trim();
      if (pkg) deps.add(pkg);
    }
  } else if (filename.endsWith('pyproject.toml') || filename.endsWith('Pipfile')) {
    const matches = content.match(/["']([a-zA-Z0-9._-]+)(?:[=<>!~\[]|["'])/g) || [];
    for (const m of matches) {
      deps.add(m.replace(/["'=<>!~\[]/g, '').trim());
    }
  } else if (filename.endsWith('go.mod')) {
    for (const line of content.split(/\r?\n/)) {
      const m = line.trim().match(/^([^\s/]+\/[^\s]+)/);
      if (m) deps.add(m[1]);
    }
  } else if (filename.endsWith('Gemfile')) {
    const matches = content.match(/gem\s+["']([^"']+)["']/g) || [];
    for (const m of matches) {
      const pkg = m.replace(/gem\s+["']|["']/g, '').trim();
      if (pkg) deps.add(pkg);
    }
  } else if (filename.endsWith('composer.json')) {
    try {
      const parsed = JSON.parse(content);
      for (const k of Object.keys(parsed.require || {})) deps.add(k);
    } catch {}
  } else if (filename.endsWith('Cargo.toml')) {
    for (const line of content.split(/\r?\n/)) {
      const m = line.trim().match(/^([a-zA-Z0-9_-]+)\s*=/);
      if (m) deps.add(m[1]);
    }
  } else if (filename.endsWith('pom.xml') || filename.includes('build.gradle')) {
    for (const rule of PACKAGE_INTEGRATION_RULES) {
      const hint = content.match(/[a-zA-Z0-9_.-]{3,60}/g) || [];
      for (const tok of hint) {
        if (rule.pkgPattern.test(tok)) deps.add(tok);
      }
    }
  }
  return Array.from(deps);
}

function findMatchingNode(nodes, target) {
  // Match existing runtime nodes semantically (e.g. 'db:postgresql' matches Neon PostgreSQL node,
  // 'email:resend' matches 'ext:api.resend.com' node).
  for (const n of nodes) {
    if (n.id === target.id) return n;
    if (
      target.category === 'database' &&
      n.data?.serviceType === 'database' &&
      (n.id.toLowerCase() === target.provider.toLowerCase() ||
        String(n.data?.sdkLanguage || '').toLowerCase() === target.provider.toLowerCase() ||
        String(n.data?.details?.provider || '').toLowerCase().includes(target.provider.toLowerCase()))
    ) {
      return n;
    }
    if (
      n.data?.serviceType === target.category &&
      n.data?.details?.provider &&
      String(n.data.details.provider).toLowerCase() === target.provider.toLowerCase()
    ) {
      return n;
    }
  }
  return null;
}

async function scanGitHubIntegrations(project, forceRefresh) {
  const projectId = String(project._id);
  const cached = STATIC_SCAN_CACHE.get(projectId);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const findings = []; // { id, label, category, provider, scope: 'backend'|'frontend', packages: [], endpoints: [] }
  try {
    const owner = project.repoOwner || project.repoFullName?.split('/')[0];
    const repo = project.repoName || project.repoFullName?.split('/')[1];
    const branch = project.selectedBranch || project.defaultBranch || 'main';
    if (!owner || !repo) return findings;

    const user = await User.findById(project.userId).select('githubAccessTokenEncrypted').lean();
    if (!user?.githubAccessTokenEncrypted) return findings;
    const token = decryptSecret(user.githubAccessTokenEncrypted);
    if (!token) return findings;

    const github = new GitHubService(token);
    const feRoot = project.analysis?.frontend?.path || project.configuration?.frontendRoot || '/';
    const beRoot = project.analysis?.backend?.path || project.configuration?.backendRoot || '/';

    const candidateManifests = [
      { scope: 'backend', path: normalizePath(beRoot, 'package.json') },
      { scope: 'backend', path: normalizePath(beRoot, 'requirements.txt') },
      { scope: 'backend', path: normalizePath(beRoot, 'pyproject.toml') },
      { scope: 'backend', path: normalizePath(beRoot, 'Pipfile') },
      { scope: 'backend', path: normalizePath(beRoot, 'go.mod') },
      { scope: 'backend', path: normalizePath(beRoot, 'Gemfile') },
      { scope: 'backend', path: normalizePath(beRoot, 'composer.json') },
      { scope: 'backend', path: normalizePath(beRoot, 'Cargo.toml') },
      { scope: 'backend', path: normalizePath(beRoot, 'pom.xml') },
      { scope: 'backend', path: normalizePath(beRoot, 'build.gradle') },
      { scope: 'frontend', path: normalizePath(feRoot, 'package.json') },
    ];
    if (normalizePath(beRoot, 'package.json') !== 'package.json') {
      candidateManifests.push(
        { scope: 'backend', path: 'package.json' },
        { scope: 'backend', path: 'requirements.txt' },
        { scope: 'backend', path: 'pyproject.toml' },
        { scope: 'backend', path: 'go.mod' }
      );
    }

    const seenPaths = new Set();
    const uniqueManifests = candidateManifests.filter((m) => {
      if (seenPaths.has(m.path)) return false;
      seenPaths.add(m.path);
      return true;
    });

    const manifestResults = await Promise.all(
      uniqueManifests.map(async (m) => {
        try {
          const res = await Promise.race([
            github.getFileContent(owner, repo, m.path, branch),
            new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
          ]);
          return { ...m, content: res?.content || null };
        } catch {
          return { ...m, content: null };
        }
      })
    );

    const byKey = new Map();
    const recordFinding = (rule, scope, pkg, endpoint) => {
      const key = `${rule.id}::${scope}`;
      const cur = byKey.get(key) || {
        id: rule.id,
        label: rule.label,
        category: rule.category,
        provider: rule.provider,
        scope,
        packages: new Set(),
        endpoints: new Set(),
      };
      if (pkg) cur.packages.add(pkg);
      if (endpoint) cur.endpoints.add(endpoint);
      byKey.set(key, cur);
    };

    for (const mf of manifestResults) {
      if (!mf.content) continue;
      const deps = parseDepsFromManifest(mf.path, mf.content);
      for (const dep of deps) {
        for (const rule of PACKAGE_INTEGRATION_RULES) {
          if (rule.pkgPattern.test(dep)) {
            recordFinding(rule, mf.scope, dep, null);
          }
        }
      }
    }

    // Light code scan on key service/config/util files (max 6 files, 2.5s budget) to catch
    // direct fetch/axios third-party URLs or SDK clients not explicitly installed by name.
    try {
      const sha = await Promise.race([
        github.getBranchSha(owner, repo, branch),
        new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (sha) {
        const tree = await Promise.race([
          github.getRepoTree(owner, repo, sha),
          new Promise((resolve) => setTimeout(() => resolve([]), 1800)),
        ]);
        const targetFiles = (tree || [])
          .filter((p) =>
            /(^|\/)(services|utils|config|lib|controllers|routes|helpers|clients|api|routers|handlers|middleware|db|database|mail|email|workers|tasks|core|app\/api|pages\/api)\//i.test(p) ||
            /^(app|server|index|main)\.(js|ts|mjs|py|go|rb|php|rs)$/i.test(p)
          )
          .filter((p) => /\.(js|ts|jsx|tsx|mjs|py|go|rb|php|rs|java|kt)$/i.test(p))
          .slice(0, 10);

        const codeFiles = await Promise.all(
          targetFiles.map(async (p) => {
            try {
              const res = await Promise.race([
                github.getFileContent(owner, repo, p, branch),
                new Promise((resolve) => setTimeout(() => resolve(null), 2000)),
              ]);
              return { path: p, content: res?.content || '' };
            } catch {
              return { path: p, content: '' };
            }
          })
        );

        const beClean = String(beRoot || '').replace(/^\/+|\/+$/g, '');
        const feClean = String(feRoot || '').replace(/^\/+|\/+$/g, '');

        for (const file of codeFiles) {
          if (!file.content) continue;
          const scope =
            feClean && file.path.startsWith(`${feClean}/`) && !(beClean && file.path.startsWith(`${beClean}/`))
              ? 'frontend'
              : 'backend';

          const urls = file.content.match(/https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]*)?/g) || [];
          for (const rawUrl of urls) {
            try {
              const u = new URL(rawUrl);
              const host = u.hostname.toLowerCase();
              if (
                IGNORE_LITERAL_URL_HOSTS.has(host) ||
                host.endsWith('.vercel.app') ||
                host.endsWith('.onrender.com')
              ) {
                continue;
              }
              recordFinding(
                { id: `ext:${host}`, label: host, category: 'external_api', provider: host },
                scope,
                null,
                `${u.origin}${u.pathname}`
              );
            } catch {}
          }
        }
      }
    } catch {}

    for (const val of byKey.values()) {
      findings.push({
        id: val.id,
        label: val.label,
        category: val.category,
        provider: val.provider,
        scope: val.scope,
        packages: Array.from(val.packages),
        endpoints: Array.from(val.endpoints),
      });
    }

    STATIC_SCAN_CACHE.set(projectId, {
      data: findings,
      expiresAt: Date.now() + STATIC_CACHE_TTL_MS,
    });
  } catch (err) {
    console.warn('[TopologyDiscovery] GitHub scan skipped:', err?.message);
  }

  return findings;
}

export async function enrichTopologyWithHiddenConnections(
  projectId,
  baseTopology,
  { forceRefresh = false } = {}
) {
  const nodes = Array.isArray(baseTopology?.nodes) ? [...baseTopology.nodes] : [];
  const edges = Array.isArray(baseTopology?.edges) ? [...baseTopology.edges] : [];
  const edgeIds = new Set(edges.map((e) => e.id));

  const project = await Project.findById(projectId).lean();
  if (!project) {
    return baseTopology;
  }

  const [monitors, domains, deployments, repoFindings] = await Promise.all([
    Monitor.find({ projectId }).select('name url type method status intervalSeconds lastLatencyMs').lean().catch(() => []),
    DomainSetup.find({ projectId }).select('domain targetUrl serviceType status').lean().catch(() => []),
    Deployment.find({ projectId }).sort({ createdAt: -1 }).limit(3).select('frontendUrl backendUrl status environment provider').lean().catch(() => []),
    scanGitHubIntegrations(project, forceRefresh),
  ]);

  // Identify primary Backend & Frontend nodes already in topology (or synthesize missing anchor if needed so zero-traffic / single-tier apps work)
  let primaryBackend = nodes.find((n) => n.data?.serviceType === 'service');
  let primaryFrontend = nodes.find((n) => n.data?.serviceType === 'frontend');

  const hasConfiguredFrontend =
    Boolean(project.analysis?.frontend?.detected) ||
    (project.configuration?.frontendPlatform && project.configuration.frontendPlatform !== 'none');
  const hasConfiguredBackend =
    Boolean(project.analysis?.backend?.detected) ||
    (project.configuration?.backendPlatform && project.configuration.backendPlatform !== 'none');

  if (!primaryFrontend && hasConfiguredFrontend) {
    primaryFrontend = {
      id: `${project.repoName || 'App'}-Frontend`,
      type: 'serviceNode',
      data: {
        label: `${project.repoName || 'Frontend'} (SPA)`,
        serviceType: 'frontend',
        layer: 'core',
        status: 'configured',
        discoverySources: ['env_config'],
        sdkLanguage: project.analysis?.frontend?.framework || 'web',
        errorCount: 0,
        errorRate: 0,
        avgLatency: 0,
        p50Latency: 0,
        p95Latency: 0,
        requestCount: 0,
        probeCount: 0,
        details: {},
        topOperations: [],
      },
    };
    nodes.push(primaryFrontend);
  }

  if (!primaryBackend && hasConfiguredBackend) {
    primaryBackend = {
      id: project.repoName || 'Backend',
      type: 'serviceNode',
      data: {
        label: project.repoName || 'Backend Service',
        serviceType: 'service',
        layer: 'core',
        status: 'configured',
        discoverySources: ['env_config'],
        sdkLanguage: project.analysis?.backend?.framework || 'server',
        errorCount: 0,
        errorRate: 0,
        avgLatency: 0,
        p50Latency: 0,
        p95Latency: 0,
        requestCount: 0,
        probeCount: 0,
        details: {},
        topOperations: [],
      },
    };
    nodes.push(primaryBackend);
  }

  if (primaryFrontend && primaryBackend) {
    const feToBeId = `${primaryFrontend.id}->${primaryBackend.id}`;
    if (!edgeIds.has(feToBeId)) {
      edgeIds.add(feToBeId);
      edges.push({
        id: feToBeId,
        source: primaryFrontend.id,
        target: primaryBackend.id,
        data: {
          requestCount: 0,
          errorCount: 0,
          errorRate: 0,
          avgLatency: 0,
          p95Latency: 0,
          edgeKind: 'config',
          badgeText: 'Configured API',
        },
      });
    }
  }

  // Enrich core nodes with hosting platform, repo path, framework & domains
  if (primaryBackend) {
    primaryBackend.data.details = {
      ...(primaryBackend.data.details || {}),
      platform:
        project.configuration?.backendPlatform && project.configuration.backendPlatform !== 'none'
          ? project.configuration.backendPlatform
          : primaryBackend.data.details?.platform,
      provider: project.analysis?.backend?.framework || 'Backend Service',
      liveUrls: [
        ...(primaryBackend.data.details?.liveUrls || []),
        ...deployments.map((d) => d.backendUrl).filter(Boolean),
        ...domains.filter((d) => d.serviceType === 'backend').map((d) => d.domain),
      ],
    };
  }

  if (primaryFrontend) {
    primaryFrontend.data.details = {
      ...(primaryFrontend.data.details || {}),
      platform:
        project.configuration?.frontendPlatform && project.configuration.frontendPlatform !== 'none'
          ? project.configuration.frontendPlatform
          : primaryFrontend.data.details?.platform,
      provider: project.analysis?.frontend?.framework || 'Frontend SPA',
      liveUrls: [
        ...(primaryFrontend.data.details?.liveUrls || []),
        ...deployments.map((d) => d.frontendUrl).filter(Boolean),
        ...domains.filter((d) => d.serviceType === 'frontend').map((d) => d.domain),
      ],
    };
  }

  const ensureConfigNode = ({ id, label, category, provider, scope, envKey, pkg, endpoint }) => {
    const sourceNode =
      scope === 'frontend' ? primaryFrontend || primaryBackend : primaryBackend || primaryFrontend;
    const match = findMatchingNode(nodes, { id, category, provider });

    if (match) {
      const sources = new Set(match.data.discoverySources || []);
      if (envKey) sources.add('env_config');
      if (pkg || endpoint) sources.add('repo_code');
      match.data.discoverySources = Array.from(sources);
      match.data.details = match.data.details || {};
      if (envKey) {
        match.data.details.envKeys = Array.from(new Set([...(match.data.details.envKeys || []), envKey]));
      }
      if (pkg) {
        match.data.details.packages = Array.from(new Set([...(match.data.details.packages || []), pkg]));
      }
      if (endpoint) {
        match.data.details.endpoints = Array.from(new Set([...(match.data.details.endpoints || []), endpoint]));
      }
      return match;
    }

    const newNode = {
      id,
      type: 'serviceNode',
      data: {
        label,
        serviceType: category,
        layer: category === 'database' ? 'core' : 'integration',
        status: 'configured',
        discoverySources: [
          ...(envKey ? ['env_config'] : []),
          ...(pkg || endpoint ? ['repo_code'] : []),
        ],
        sdkLanguage: pkg || 'configured',
        errorCount: 0,
        errorRate: 0,
        avgLatency: 0,
        p50Latency: 0,
        p95Latency: 0,
        requestCount: 0,
        probeCount: 0,
        details: {
          provider,
          envKeys: envKey ? [envKey] : [],
          packages: pkg ? [pkg] : [],
          endpoints: endpoint ? [endpoint] : [],
        },
        topOperations: [],
      },
    };
    nodes.push(newNode);

    if (sourceNode) {
      const eid = `${sourceNode.id}->${newNode.id}`;
      if (!edgeIds.has(eid)) {
        edgeIds.add(eid);
        const signal = envKey || pkg || 'Configured';
        edges.push({
          id: eid,
          source: sourceNode.id,
          target: newNode.id,
          data: {
            requestCount: 0,
            errorCount: 0,
            errorRate: 0,
            avgLatency: 0,
            p95Latency: 0,
            edgeKind: 'config',
            badgeText: signal,
          },
        });
      }
    }

    return newNode;
  };

  // 1. Env Variables Discovery (strictly key names)
  const envGroups = [
    { scope: 'backend', list: project.configuration?.envVariables?.backend || [] },
    { scope: 'frontend', list: project.configuration?.envVariables?.frontend || [] },
    { scope: 'backend', list: project.configuration?.envVariables?.shared || [] },
  ];

  // If a specific email provider (like RESEND_API_KEY) is present alongside generic EMAIL_FROM,
  // attach EMAIL_FROM onto that specific email provider instead of creating a duplicate node.
  const allEnvKeys = envGroups.flatMap((g) => g.list.map((e) => String(e.key || '')));
  const hasSpecificEmailKey = allEnvKeys.some((k) =>
    /RESEND|SENDGRID|MAILGUN|POSTMARK|BREVO|SMTP_|NODEMAILER/i.test(k)
  );

  for (const grp of envGroups) {
    for (const envVar of grp.list) {
      const keyName = String(envVar.key || '').trim();
      if (!keyName) continue;
      for (const rule of ENV_INTEGRATION_RULES) {
        if (rule.id === 'email:mail_config' && hasSpecificEmailKey) {
          // Attach EMAIL_FROM / MAIL_FROM to existing/matched email node later
          if (/^(EMAIL_FROM|MAIL_FROM)$/i.test(keyName)) {
            const existingEmail = nodes.find((n) => n.data?.serviceType === 'email');
            if (existingEmail) {
              existingEmail.data.details = existingEmail.data.details || {};
              existingEmail.data.details.envKeys = Array.from(
                new Set([...(existingEmail.data.details.envKeys || []), keyName])
              );
            }
          }
          continue;
        }
        if (rule.keyPattern.test(keyName)) {
          ensureConfigNode({
            id: rule.id,
            label: rule.label,
            category: rule.category,
            provider: rule.provider,
            scope: grp.scope,
            envKey: keyName,
          });
          break;
        }
      }
    }
  }

  // Ensure EMAIL_FROM attaches cleanly if a specific email node was created after it in loop
  if (hasSpecificEmailKey) {
    const emailFromKey = allEnvKeys.find((k) => /^(EMAIL_FROM|MAIL_FROM)$/i.test(k));
    const emailNode = nodes.find((n) => n.data?.serviceType === 'email');
    if (emailFromKey && emailNode) {
      emailNode.data.details = emailNode.data.details || {};
      emailNode.data.details.envKeys = Array.from(
        new Set([...(emailNode.data.details.envKeys || []), emailFromKey])
      );
    }
  }

  // 2. GitHub Repository Dependency & External URL Discovery
  for (const rf of repoFindings) {
    const firstPkg = rf.packages[0] || undefined;
    const firstEp = rf.endpoints[0] || undefined;
    const node = ensureConfigNode({
      id: rf.id,
      label: rf.label,
      category: rf.category,
      provider: rf.provider,
      scope: rf.scope,
      pkg: firstPkg,
      endpoint: firstEp,
    });
    if (rf.packages.length > 1 || rf.endpoints.length > 1) {
      node.data.details = node.data.details || {};
      node.data.details.packages = Array.from(
        new Set([...(node.data.details.packages || []), ...rf.packages])
      );
      node.data.details.endpoints = Array.from(
        new Set([...(node.data.details.endpoints || []), ...rf.endpoints])
      ).slice(0, 8);
    }
  }

  // 3. Synthetic Uptime Monitors Discovery (MongoDB Monitor collection -> unify with runtime DeployAI Monitor)
  if (monitors.length > 0) {
    const runtimeMonNode = nodes.find((n) => n.id === 'caller:deployai-monitor');
    const monNode =
      runtimeMonNode ||
      {
        id: 'platform:monitors',
        type: 'serviceNode',
        data: {
          label: 'DeployAI Uptime Monitor',
          serviceType: 'monitor',
          layer: 'monitor',
          status: monitors.some((m) => m.status === 'down') ? 'degraded' : 'configured',
          discoverySources: ['platform_monitor'],
          sdkLanguage: 'synthetic',
          errorCount: monitors.filter((m) => m.status === 'down').length,
          errorRate: 0,
          avgLatency: 0,
          p50Latency: 0,
          p95Latency: 0,
          requestCount: 0,
          probeCount: 0,
          details: {
            provider: 'DeployAI Synthetic Monitoring',
            endpoints: monitors.map((m) => `${m.name} (${m.status || 'online'}): ${m.url}`),
          },
          topOperations: monitors.map((m) => ({
            operation: `${m.method || 'GET'} ${m.url}`,
            requestCount: 1,
            avgLatency: Number(m.lastLatencyMs || 0),
            p95Latency: Number(m.lastLatencyMs || 0),
            errorCount: m.status === 'down' ? 1 : 0,
          })),
        },
      };

    if (!runtimeMonNode) {
      nodes.push(monNode);
    } else {
      monNode.data.discoverySources = Array.from(
        new Set([...(monNode.data.discoverySources || []), 'platform_monitor'])
      );
      monNode.data.details = monNode.data.details || {};
      monNode.data.details.endpoints = Array.from(
        new Set([
          ...(monNode.data.details.endpoints || []),
          ...monitors.map((m) => `${m.name} (${m.status}): ${m.url}`),
        ])
      );
    }

    for (const m of monitors) {
      const targetNode =
        m.type === 'frontend' ? primaryFrontend : primaryBackend;
      if (targetNode) {
        const eid = `${monNode.id}->${targetNode.id}`;
        if (!edgeIds.has(eid)) {
          edgeIds.add(eid);
          edges.push({
            id: eid,
            source: monNode.id,
            target: targetNode.id,
            data: {
              requestCount: 0,
              errorCount: m.status === 'down' ? 1 : 0,
              errorRate: m.status === 'down' ? 1 : 0,
              avgLatency: Number(m.lastLatencyMs || 0),
              p95Latency: Number(m.lastLatencyMs || 0),
              edgeKind: 'monitor',
              badgeText: `Monitor · ${m.status || 'online'}`,
            },
          });
        }
      }
    }
  }

  // Update edge badge for any newly merged configured edge whose node also has package + env info
  for (const e of edges) {
    if (e.data?.edgeKind === 'config') {
      const tgt = nodes.find((n) => n.id === e.target);
      if (tgt) {
        const parts = [];
        if (tgt.data.details?.envKeys?.length) parts.push(tgt.data.details.envKeys[0]);
        if (tgt.data.details?.packages?.length) parts.push(tgt.data.details.packages[0]);
        if (parts.length > 0) e.data.badgeText = parts.join(' · ');
      }
    }
  }

  const summary = {
    totalNodes: nodes.length,
    totalEdges: edges.length,
    coreCount: nodes.filter((n) => n.data?.layer === 'core').length,
    integrationCount: nodes.filter((n) => n.data?.layer === 'integration').length,
    monitorCount: nodes.filter((n) => n.data?.layer === 'monitor').length,
  };

  return {
    ...baseTopology,
    nodes,
    edges,
    summary,
    meta: {
      ...(baseTopology?.meta || {}),
      enrichedByServer: true,
      repoFullName: project.repoFullName,
      discoveryLayers: ['runtime_trace', 'env_config', 'repo_code', 'platform_monitor'],
    },
  };
}
