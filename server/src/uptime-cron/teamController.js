import crypto from "crypto";
import { Resend } from "resend";
import { uptimeDb } from "./db.js";
import User from "../models/User.js";
import { buildMonitorAlertEmail } from "../utils/alertEmailTemplate.js";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM_EMAIL =
  process.env.NOTIFICATION_FROM_EMAIL ||
  process.env.ALERT_FROM_EMAIL ||
  "Deployra <onboarding@resend.dev>";
const FRONTEND_URL = (process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");

const VALID_SEAT_TYPES = new Set(["full", "notify_only"]);
const VALID_ROLES = new Set(["admin", "editor", "viewer", "notify_only"]);
const ROLE_LEVEL = { viewer: 1, editor: 2, admin: 3, owner: 4 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const escapeHtml = (val) =>
  String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

let teamSchemaPromise = null;
export async function ensureTeamSchema() {
  if (!teamSchemaPromise) {
    teamSchemaPromise = uptimeDb
      .query(`
        CREATE TABLE IF NOT EXISTS uptime_team_members (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          owner_user_id TEXT NOT NULL,
          member_user_id TEXT,
          team_name TEXT,
          name TEXT,
          email TEXT NOT NULL,
          phone TEXT,
          seat_type TEXT NOT NULL DEFAULT 'full' CHECK (seat_type IN ('full', 'notify_only')),
          role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'viewer', 'notify_only')),
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'declined', 'revoked')),
          invite_token TEXT UNIQUE,
          email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
          voice_enabled BOOLEAN NOT NULL DEFAULT FALSE,
          push_enabled BOOLEAN NOT NULL DEFAULT FALSE,
          push_webhook_url TEXT,
          delay_seconds INTEGER NOT NULL DEFAULT 0,
          repeat_interval_seconds INTEGER NOT NULL DEFAULT 0,
          invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          accepted_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (owner_user_id, email)
        );

        ALTER TABLE uptime_team_members ADD COLUMN IF NOT EXISTS team_name TEXT;
        DO $$
        BEGIN
          ALTER TABLE uptime_team_members DROP CONSTRAINT IF EXISTS uptime_team_members_status_check;
          ALTER TABLE uptime_team_members ADD CONSTRAINT uptime_team_members_status_check CHECK (status IN ('pending', 'active', 'declined', 'revoked'));
        EXCEPTION WHEN OTHERS THEN NULL;
        END $$;

        CREATE INDEX IF NOT EXISTS idx_uptime_team_members_owner ON uptime_team_members (owner_user_id);
        CREATE INDEX IF NOT EXISTS idx_uptime_team_members_member_user ON uptime_team_members (member_user_id) WHERE member_user_id IS NOT NULL;
        CREATE INDEX IF NOT EXISTS idx_uptime_team_members_token ON uptime_team_members (invite_token) WHERE invite_token IS NOT NULL;
        CREATE INDEX IF NOT EXISTS idx_uptime_team_members_active_lookup ON uptime_team_members (owner_user_id, member_user_id) WHERE seat_type = 'full' AND status = 'active';
        CREATE INDEX IF NOT EXISTS idx_uptime_team_members_lower_email ON uptime_team_members (LOWER(email)) WHERE seat_type = 'full';

        CREATE TABLE IF NOT EXISTS uptime_monitor_notifications (
          monitor_id UUID NOT NULL REFERENCES uptime_monitors(id) ON DELETE CASCADE,
          member_id UUID NOT NULL REFERENCES uptime_team_members(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (monitor_id, member_id)
        );

        CREATE INDEX IF NOT EXISTS idx_uptime_monitor_notifications_member ON uptime_monitor_notifications (member_id);

        CREATE TABLE IF NOT EXISTS uptime_incident_notifications (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          incident_id UUID NOT NULL REFERENCES uptime_incidents(id) ON DELETE CASCADE,
          member_id UUID NOT NULL REFERENCES uptime_team_members(id) ON DELETE CASCADE,
          channel TEXT NOT NULL,
          event_type TEXT NOT NULL DEFAULT 'down',
          sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_uptime_incident_notifications_lookup
          ON uptime_incident_notifications (incident_id, member_id, sent_at DESC);

        CREATE TABLE IF NOT EXISTS uptime_owner_incident_emails (
          incident_id UUID NOT NULL REFERENCES uptime_incidents(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL,
          recipient_email TEXT NOT NULL,
          sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (incident_id, event_type)
        );
      `)
      .catch((err) => {
        teamSchemaPromise = null;
        throw err;
      });
  }
  await teamSchemaPromise;
}

const owner = (req) => String(req.user.userId);

/**
 * Resolves which Uptime Cron Job workspace the caller is accessing.
 * Personal workspace when ?workspace / x-uptime-workspace is absent or equals callerUserId.
 * Shared workspace requires an active full-member invitation matching owner_user_id and member_user_id,
 * with role >= minRole ('viewer' | 'editor' | 'admin' | 'owner').
 */
export async function resolveUptimeContext(req, minRole = "viewer") {
  const callerUserId = owner(req);
  const requested = String(req.query?.workspace || req.headers?.["x-uptime-workspace"] || "").trim();

  if (!requested || requested === callerUserId) {
    return {
      targetOwnerId: callerUserId,
      callerUserId,
      role: "owner",
      isOwner: true,
      teamName: null,
    };
  }

  await ensureTeamSchema();
  const { rows } = await uptimeDb.query(
    `SELECT role, team_name
     FROM uptime_team_members
     WHERE owner_user_id = $1
       AND member_user_id = $2
       AND seat_type = 'full'
       AND status = 'active'
     LIMIT 1`,
    [requested, callerUserId]
  );

  if (rows.length === 0) {
    const err = new Error("You do not have access to this Uptime Cron Job workspace.");
    err.status = 403;
    throw err;
  }

  const memberRole = rows[0].role;
  const requiredLevel = ROLE_LEVEL[minRole] || 1;
  const actualLevel = ROLE_LEVEL[memberRole] || 0;

  if (actualLevel < requiredLevel) {
    const err = new Error(`Requires ${minRole} access in this team workspace (your current role is ${memberRole}).`);
    err.status = 403;
    throw err;
  }

  return {
    targetOwnerId: requested,
    callerUserId,
    role: memberRole,
    isOwner: false,
    teamName: rows[0].team_name || "Shared Team",
  };
}

export async function requireUptimeAccess(req, res, minRole = "viewer") {
  try {
    return await resolveUptimeContext(req, minRole);
  } catch (err) {
    res.status(err.status || 403).json({ error: err.message || "Forbidden" });
    return null;
  }
}

async function sendInviteEmail({ toEmail, inviterName, teamName, role, inviteUrl }) {
  if (!resend) {
    console.log(`[TeamInvite] Email skipped (no RESEND_API_KEY). Invite link for ${toEmail} (${teamName || "Team"}): ${inviteUrl}`);
    return false;
  }
  const teamLabel = teamName ? ` (${teamName})` : "";
  try {
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: toEmail,
      subject: `${inviterName} invited you to Deployra Uptime Monitoring${teamLabel}`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0c0d11;color:#f4f4f5;border-radius:12px;">
          <h2 style="margin:0 0 12px;font-size:20px;">You're invited to Deployra Monitoring</h2>
          <p style="color:#a1a1aa;font-size:14px;line-height:1.6;">
            <strong>${escapeHtml(inviterName)}</strong> has invited you to join team
            <strong>${escapeHtml(teamName || "Uptime Team")}</strong> with the
            <strong>${escapeHtml(role)}</strong> role.
          </p>
          <p style="margin:24px 0;">
            <a href="${escapeHtml(inviteUrl)}" style="display:inline-block;background:#ffffff;color:#000000;padding:10px 20px;border-radius:8px;font-weight:600;text-decoration:none;">
              Accept Invitation
            </a>
          </p>
          <p style="color:#71717a;font-size:12px;">You can also accept directly inside your Deployra Dashboard Notification Center, or open: ${escapeHtml(inviteUrl)}</p>
        </div>
      `,
    });
    if (error) {
      console.error("[TeamInvite] Resend rejected invite email:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[TeamInvite] Failed to send invite email:", err.message);
    return false;
  }
}

/**
 * GET /api/uptime-cron/workspaces
 * Returns active joined shared workspaces + pending/historical invitations for the logged-in user (matched by member_user_id or User.email).
 */
export async function listTeamWorkspaces(req, res) {
  try {
    await ensureTeamSchema();
    const callerId = owner(req);
    const callerUser = await User.findById(callerId).select("email name githubUsername").lean().catch(() => null);
    const callerEmail = String(callerUser?.email || "").trim().toLowerCase();

    const { rows } = await uptimeDb.query(
      `SELECT id, owner_user_id, member_user_id, team_name, name, email, seat_type, role, status, invite_token, invited_at, accepted_at
       FROM uptime_team_members
       WHERE seat_type = 'full'
         AND owner_user_id <> $1
         AND (
           member_user_id = $1
           OR ($2 <> '' AND LOWER(email) = LOWER($2))
         )
       ORDER BY invited_at DESC`,
      [callerId, callerEmail]
    );

    const ownerIds = [...new Set(rows.map((r) => r.owner_user_id).filter(Boolean))];
    const owners = ownerIds.length > 0
      ? await User.find({ _id: { $in: ownerIds } }).select("name email githubUsername avatar").lean().catch(() => [])
      : [];
    const ownerMap = new Map(owners.map((u) => [String(u._id), u]));

    const enrich = (r) => {
      const ow = ownerMap.get(String(r.owner_user_id));
      const ownerName = ow?.name || ow?.githubUsername || ow?.email || "Workspace Owner";
      return {
        id: r.id,
        owner_user_id: r.owner_user_id,
        team_name: r.team_name || `${ownerName.split(" ")[0]}'s Team`,
        role: r.role,
        status: r.status,
        email: r.email,
        invited_at: r.invited_at,
        accepted_at: r.accepted_at,
        invite_token: r.invite_token,
        owner_name: ownerName,
        owner_email: ow?.email || "",
        owner_avatar: ow?.avatar || null,
      };
    };

    const enriched = rows.map(enrich);
    const workspaces = enriched.filter((w) => w.status === "active");
    const pending_invites = enriched.filter((w) => w.status === "pending");
    const history_invites = enriched.filter((w) => w.status === "declined" || w.status === "revoked");

    // Fetch pending status page publish requests where caller is Owner or Admin
    let pending_status_page_approvals = [];
    try {
      const approvalRes = await uptimeDb.query(
        `SELECT sp.id, sp.user_id, sp.title, sp.slug, sp.publish_status, sp.requested_by_user_id, sp.requested_at,
                tm.team_name AS admin_team_name
         FROM uptime_status_pages sp
         LEFT JOIN uptime_team_members tm
           ON tm.owner_user_id = sp.user_id
          AND tm.member_user_id = $1
          AND tm.seat_type = 'full'
          AND tm.status = 'active'
          AND tm.role = 'admin'
         WHERE sp.publish_status = 'pending_approval'
           AND (sp.user_id = $1 OR tm.id IS NOT NULL)
         ORDER BY sp.requested_at DESC NULLS LAST`,
        [callerId]
      );

      if (approvalRes.rows.length > 0) {
        const userIdsToLoad = [
          ...new Set(
            approvalRes.rows
              .flatMap((r) => [r.requested_by_user_id, r.user_id])
              .filter(Boolean)
          ),
        ];
        const loadedUsers = userIdsToLoad.length > 0
          ? await User.find({ _id: { $in: userIdsToLoad } }).select("name email githubUsername").lean().catch(() => [])
          : [];
        const userMap = new Map(loadedUsers.map((u) => [String(u._id), u]));

        pending_status_page_approvals = approvalRes.rows.map((r) => {
          const reqUser = r.requested_by_user_id ? userMap.get(String(r.requested_by_user_id)) : null;
          const wsOwner = userMap.get(String(r.user_id));
          return {
            id: r.id,
            workspace_owner_id: r.user_id,
            is_personal: r.user_id === callerId,
            team_name: r.user_id === callerId ? "Personal Uptime Cron Job" : (r.admin_team_name || `${wsOwner?.name || "Team"}`),
            title: r.title,
            slug: r.slug,
            requested_at: r.requested_at,
            requester_name: reqUser?.name || reqUser?.githubUsername || reqUser?.email || "Editor",
            requester_email: reqUser?.email || "",
          };
        });
      }
    } catch {
      // Ignore if status page publish_status column hasn't been initialized yet
    }

    res.json({
      workspaces,
      pending_invites,
      history_invites,
      pending_status_page_approvals,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/uptime-cron/workspaces/invites/:memberId/respond
 * Accept or decline a pending team invitation from the Notification Center.
 */
export async function respondToWorkspaceInvite(req, res) {
  try {
    await ensureTeamSchema();
    const callerId = owner(req);
    const { memberId } = req.params;
    const action = String(req.body?.action || "").toLowerCase();
    if (action !== "accept" && action !== "decline") {
      return res.status(400).json({ error: "Invalid action. Must be 'accept' or 'decline'." });
    }

    const callerUser = await User.findById(callerId).select("email").lean().catch(() => null);
    const callerEmail = String(callerUser?.email || "").trim().toLowerCase();

    const { rows } = await uptimeDb.query(
      `SELECT * FROM uptime_team_members WHERE id = $1 AND seat_type = 'full' LIMIT 1`,
      [memberId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Invitation not found." });
    }

    const invite = rows[0];
    const matchesUser =
      invite.member_user_id === callerId ||
      (callerEmail && invite.email && invite.email.toLowerCase() === callerEmail);

    if (!matchesUser) {
      return res.status(403).json({ error: "This invitation is addressed to a different user email." });
    }
    if (invite.owner_user_id === callerId) {
      return res.status(400).json({ error: "You are already the owner of this workspace." });
    }
    if (invite.status === "revoked") {
      return res.status(400).json({ error: "This invitation has been revoked by the owner." });
    }

    const nextStatus = action === "accept" ? "active" : "declined";
    const { rows: updated } = await uptimeDb.query(
      `UPDATE uptime_team_members
       SET status = $2,
           member_user_id = $3,
           accepted_at = CASE WHEN $2 = 'active' THEN COALESCE(accepted_at, NOW()) ELSE accepted_at END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, owner_user_id, member_user_id, team_name, email, name, role, seat_type, status, accepted_at`,
      [invite.id, nextStatus, callerId]
    );

    res.json({ member: updated[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * GET /api/uptime-cron/team-members
 */
export async function listTeamMembers(req, res) {
  try {
    await ensureTeamSchema();
    const ctx = await requireUptimeAccess(req, res, "viewer");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;

    const [membersRes, joinedRes, ownerUser] = await Promise.all([
      uptimeDb.query(
        `SELECT m.*,
           COALESCE(
             (SELECT ARRAY_AGG(mn.monitor_id) FROM uptime_monitor_notifications mn WHERE mn.member_id = m.id),
             '{}'::uuid[]
           ) AS monitor_ids
         FROM uptime_team_members m
         WHERE m.owner_user_id = $1
         ORDER BY m.created_at ASC`,
        [userId]
      ),
      uptimeDb.query(
        `SELECT id, owner_user_id, team_name, name, email, seat_type, role, status, accepted_at
         FROM uptime_team_members
         WHERE member_user_id = $1 AND seat_type = 'full' AND status = 'active'
         ORDER BY accepted_at DESC NULLS LAST`,
        [ctx.callerUserId]
      ),
      User.findById(userId).select("name email avatar githubUsername").lean().catch(() => null),
    ]);

    const members = membersRes.rows.map((m) => ({
      ...m,
      invite_url: ctx.role === "owner" || ctx.role === "admin"
        ? (m.invite_token && m.status === "pending" ? `${FRONTEND_URL}/invite/${m.invite_token}` : null)
        : null,
    }));

    res.json({
      workspace_role: ctx.role,
      workspace_team_name: ctx.teamName,
      is_owner: ctx.isOwner,
      owner: {
        id: userId,
        name: ownerUser?.name || ownerUser?.githubUsername || "Workspace Owner",
        email: ownerUser?.email || "",
        avatar: ownerUser?.avatar || null,
      },
      members,
      joined_workspaces: joinedRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/uptime-cron/team-members/invite
 */
export async function inviteTeamMember(req, res) {
  try {
    await ensureTeamSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;

    const rawEmail = String(req.body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(rawEmail)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }

    const seatType = VALID_SEAT_TYPES.has(req.body.seat_type) ? req.body.seat_type : "full";
    const requestedRole = String(req.body.role || "editor").toLowerCase();
    const role = seatType === "notify_only" ? "notify_only" : (VALID_ROLES.has(requestedRole) && requestedRole !== "notify_only" ? requestedRole : "editor");

    const ownerUser = await User.findById(userId).select("name email githubUsername").lean().catch(() => null);
    const inviterName = ownerUser?.name || ownerUser?.githubUsername || ownerUser?.email || "Deployra Team";

    const rawTeamName = typeof req.body.team_name === "string" ? req.body.team_name.trim().slice(0, 60) : "";
    if (seatType === "full" && !rawTeamName) {
      return res.status(400).json({ error: "Team name is required when inviting a team member." });
    }
    const teamName = seatType === "full" ? (rawTeamName || `${inviterName.split(" ")[0]}'s Team`) : null;

    const name = typeof req.body.name === "string" && req.body.name.trim() ? req.body.name.trim() : null;
    const phone = typeof req.body.phone === "string" && req.body.phone.trim() ? req.body.phone.trim() : null;
    const pushWebhookUrl = typeof req.body.push_webhook_url === "string" && req.body.push_webhook_url.trim() ? req.body.push_webhook_url.trim() : null;

    const emailEnabled = req.body.email_enabled !== undefined ? Boolean(req.body.email_enabled) : true;
    const smsEnabled = Boolean(req.body.sms_enabled);
    const voiceEnabled = Boolean(req.body.voice_enabled);
    const pushEnabled = Boolean(req.body.push_enabled);
    const delaySeconds = Math.max(0, Math.min(86400, Number(req.body.delay_seconds) || 0));
    const repeatIntervalSeconds = Math.max(0, Math.min(86400, Number(req.body.repeat_interval_seconds) || 0));

    if ((smsEnabled || voiceEnabled) && !phone) {
      return res.status(400).json({ error: "Phone number is required when SMS or Voice alerts are enabled." });
    }

    if (ownerUser?.email && ownerUser.email.toLowerCase() === rawEmail && seatType === "full") {
      return res.status(400).json({ error: "You are already the workspace owner. Use a Notify-only seat to add alternate alert routing." });
    }

    const inviteToken = seatType === "full" ? crypto.randomBytes(24).toString("hex") : null;
    const status = seatType === "notify_only" ? "active" : "pending";

    // Auto-link member_user_id if this email is already registered (useful for notification display, status still stays pending until accepted)
    const invitedUser = seatType === "full"
      ? await User.findOne({ email: rawEmail }).select("_id").lean().catch(() => null)
      : null;

    const { rows } = await uptimeDb.query(
      `INSERT INTO uptime_team_members (
         owner_user_id, member_user_id, team_name, name, email, phone, seat_type, role, status, invite_token,
         email_enabled, sms_enabled, voice_enabled, push_enabled, push_webhook_url,
         delay_seconds, repeat_interval_seconds
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING *`,
      [
        userId,
        invitedUser?._id ? String(invitedUser._id) : null,
        teamName,
        name,
        rawEmail,
        phone,
        seatType,
        role,
        status,
        inviteToken,
        emailEnabled,
        smsEnabled,
        voiceEnabled,
        pushEnabled,
        pushWebhookUrl,
        delaySeconds,
        repeatIntervalSeconds,
      ]
    );

    const member = rows[0];
    const inviteUrl = inviteToken ? `${FRONTEND_URL}/invite/${inviteToken}` : null;
    let emailSent = false;

    if (seatType === "full" && inviteUrl) {
      emailSent = await sendInviteEmail({ toEmail: rawEmail, inviterName, teamName, role, inviteUrl });
    }

    res.status(201).json({
      member: { ...member, invite_url: inviteUrl, monitor_ids: [] },
      invite_url: inviteUrl,
      email_sent: emailSent,
    });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(400).json({ error: "This email is already on your team list." });
    }
    res.status(500).json({ error: err.message });
  }
}

/**
 * PATCH /api/uptime-cron/team-members/:memberId
 */
export async function updateTeamMember(req, res) {
  try {
    await ensureTeamSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const { memberId } = req.params;

    const existing = await uptimeDb.query(
      `SELECT * FROM uptime_team_members WHERE id = $1 AND owner_user_id = $2`,
      [memberId, userId]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: "Team member not found." });
    }

    const cur = existing.rows[0];
    const seatType = VALID_SEAT_TYPES.has(req.body.seat_type) ? req.body.seat_type : cur.seat_type;
    const requestedRole = req.body.role !== undefined ? String(req.body.role).toLowerCase() : cur.role;
    const role =
      seatType === "notify_only"
        ? "notify_only"
        : VALID_ROLES.has(requestedRole) && requestedRole !== "notify_only"
          ? requestedRole
          : "editor";

    const teamName = req.body.team_name !== undefined ? (String(req.body.team_name || "").trim().slice(0, 60) || cur.team_name) : cur.team_name;
    const name = req.body.name !== undefined ? (String(req.body.name || "").trim() || null) : cur.name;
    const phone = req.body.phone !== undefined ? (String(req.body.phone || "").trim() || null) : cur.phone;
    const pushWebhookUrl = req.body.push_webhook_url !== undefined ? (String(req.body.push_webhook_url || "").trim() || null) : cur.push_webhook_url;

    const emailEnabled = req.body.email_enabled !== undefined ? Boolean(req.body.email_enabled) : cur.email_enabled;
    const smsEnabled = req.body.sms_enabled !== undefined ? Boolean(req.body.sms_enabled) : cur.sms_enabled;
    const voiceEnabled = req.body.voice_enabled !== undefined ? Boolean(req.body.voice_enabled) : cur.voice_enabled;
    const pushEnabled = req.body.push_enabled !== undefined ? Boolean(req.body.push_enabled) : cur.push_enabled;
    const delaySeconds = req.body.delay_seconds !== undefined ? Math.max(0, Math.min(86400, Number(req.body.delay_seconds) || 0)) : cur.delay_seconds;
    const repeatIntervalSeconds = req.body.repeat_interval_seconds !== undefined ? Math.max(0, Math.min(86400, Number(req.body.repeat_interval_seconds) || 0)) : cur.repeat_interval_seconds;

    if ((smsEnabled || voiceEnabled) && !phone) {
      return res.status(400).json({ error: "Phone number is required when SMS or Voice alerts are enabled." });
    }

    const nextStatus = seatType === "notify_only" ? "active" : cur.status;

    const { rows } = await uptimeDb.query(
      `UPDATE uptime_team_members
       SET team_name = $3,
           name = $4,
           phone = $5,
           seat_type = $6,
           role = $7,
           status = $8,
           email_enabled = $9,
           sms_enabled = $10,
           voice_enabled = $11,
           push_enabled = $12,
           push_webhook_url = $13,
           delay_seconds = $14,
           repeat_interval_seconds = $15,
           updated_at = NOW()
       WHERE id = $1 AND owner_user_id = $2
       RETURNING *`,
      [
        memberId,
        userId,
        teamName,
        name,
        phone,
        seatType,
        role,
        nextStatus,
        emailEnabled,
        smsEnabled,
        voiceEnabled,
        pushEnabled,
        pushWebhookUrl,
        delaySeconds,
        repeatIntervalSeconds,
      ]
    );

    const updated = rows[0];
    res.json({
      member: {
        ...updated,
        invite_url: updated.invite_token && updated.status === "pending" ? `${FRONTEND_URL}/invite/${updated.invite_token}` : null,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/uptime-cron/team-members/:memberId/resend
 */
export async function resendTeamInvite(req, res) {
  try {
    await ensureTeamSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const { memberId } = req.params;

    const existing = await uptimeDb.query(
      `SELECT * FROM uptime_team_members WHERE id = $1 AND owner_user_id = $2`,
      [memberId, userId]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: "Team member not found." });
    }

    const member = existing.rows[0];
    if (member.seat_type !== "full" || member.status === "active") {
      return res.status(400).json({ error: "Only pending or declined full-member invitations can be resent." });
    }

    const freshToken = crypto.randomBytes(24).toString("hex");
    const { rows } = await uptimeDb.query(
      `UPDATE uptime_team_members
       SET invite_token = $3, status = 'pending', invited_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND owner_user_id = $2
       RETURNING *`,
      [memberId, userId, freshToken]
    );

    const ownerUser = await User.findById(userId).select("name email githubUsername").lean().catch(() => null);
    const inviterName = ownerUser?.name || ownerUser?.githubUsername || ownerUser?.email || "A teammate";
    const inviteUrl = `${FRONTEND_URL}/invite/${freshToken}`;
    const emailSent = await sendInviteEmail({ toEmail: member.email, inviterName, teamName: member.team_name, role: member.role, inviteUrl });

    res.json({
      member: { ...rows[0], invite_url: inviteUrl },
      invite_url: inviteUrl,
      email_sent: emailSent,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * DELETE /api/uptime-cron/team-members/:memberId
 */
export async function removeTeamMember(req, res) {
  try {
    await ensureTeamSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const { memberId } = req.params;
    const result = await uptimeDb.query(
      `DELETE FROM uptime_team_members WHERE id = $1 AND owner_user_id = $2`,
      [memberId, userId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Team member not found." });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * GET /api/uptime-cron/invites/:token (Public preview)
 */
export async function getInviteDetails(req, res) {
  try {
    await ensureTeamSchema();
    const { token } = req.params;
    const { rows } = await uptimeDb.query(
      `SELECT id, owner_user_id, team_name, name, email, seat_type, role, status, invited_at, accepted_at
       FROM uptime_team_members
       WHERE invite_token = $1
       LIMIT 1`,
      [token]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Invitation not found or expired." });
    }

    const invite = rows[0];
    const ownerUser = await User.findById(invite.owner_user_id)
      .select("name email githubUsername")
      .lean()
      .catch(() => null);

    res.json({
      invite: {
        id: invite.id,
        owner_user_id: invite.owner_user_id,
        team_name: invite.team_name,
        email: invite.email,
        name: invite.name,
        role: invite.role,
        seat_type: invite.seat_type,
        status: invite.status,
        invited_at: invite.invited_at,
        accepted_at: invite.accepted_at,
        workspace_owner: ownerUser?.name || ownerUser?.githubUsername || ownerUser?.email || "Deployra Workspace",
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/uptime-cron/invites/:token/accept
 */
export async function acceptTeamInvite(req, res) {
  try {
    await ensureTeamSchema();
    const userId = owner(req);
    const { token } = req.params;

    const { rows } = await uptimeDb.query(
      `SELECT * FROM uptime_team_members WHERE invite_token = $1 LIMIT 1`,
      [token]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Invitation not found or already used." });
    }

    const invite = rows[0];
    if (invite.status === "revoked") {
      return res.status(400).json({ error: "This invitation has been revoked." });
    }
    if (invite.owner_user_id === userId) {
      return res.status(400).json({ error: "You are already the owner of this workspace." });
    }

    const { rows: updated } = await uptimeDb.query(
      `UPDATE uptime_team_members
       SET status = 'active',
           member_user_id = $2,
           accepted_at = COALESCE(accepted_at, NOW()),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, owner_user_id, team_name, email, name, role, seat_type, status, accepted_at`,
      [invite.id, userId]
    );

    res.json({ member: updated[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function dispatchOwnerIncidentEmail({ monitor, incident, eventType, result, alreadyEmailedAddresses = new Set() }) {
  if (!resend) return false;
  const normalizedEvent = eventType === "resolved" ? "resolved" : "down";
  try {
    let ownerUserId = monitor.user_id;
    if (!ownerUserId) {
      const { rows } = await uptimeDb.query(`SELECT user_id FROM uptime_monitors WHERE id = $1`, [monitor.id]);
      ownerUserId = rows[0]?.user_id;
    }
    if (!ownerUserId) return false;

    const ownerUser = await User.findById(ownerUserId).select("name githubUsername email notificationPreferences").lean();
    const ownerEmail = ownerUser?.email ? String(ownerUser.email).trim() : "";
    if (!ownerEmail || ownerUser?.notificationPreferences?.emailEnabled === false) {
      return false;
    }
    if (alreadyEmailedAddresses.has(ownerEmail.toLowerCase())) {
      return false;
    }

    if (normalizedEvent === "resolved") {
      const { rows: downRow } = await uptimeDb.query(
        `SELECT 1 FROM uptime_owner_incident_emails WHERE incident_id = $1 AND event_type = 'down' LIMIT 1`,
        [incident.id]
      );
      if (downRow.length === 0) return false;
    }

    const { rows: alreadySent } = await uptimeDb.query(
      `SELECT 1 FROM uptime_owner_incident_emails WHERE incident_id = $1 AND event_type = $2 LIMIT 1`,
      [incident.id, normalizedEvent]
    );
    if (alreadySent.length > 0) return false;

    const targetName = monitor.url || monitor.target_host || monitor.dns_hostname || monitor.id;
    const ownerDisplayName = ownerUser?.name || ownerUser?.githubUsername || ownerEmail.split("@")[0];
    const monitorDashUrl = `${FRONTEND_URL}/dashboard/uptime-cron/monitoring/${monitor.id}`;
    const incidentDashUrl = `${FRONTEND_URL}/dashboard/uptime-cron/incidents`;

    const { subject, html } = buildMonitorAlertEmail({
      eventType: normalizedEvent,
      recipientName: ownerDisplayName,
      monitorName: targetName,
      checkedUrl: monitor.url || "",
      rootCause: result?.errorMessage || incident.first_error_message || incident.cause || normalizedEvent,
      startedAt: incident.started_at,
      resolvedAt: incident.resolved_at,
      location: monitor.location || "Deployra Monitor Engine",
      confirmedNote: "Confirmed by Deployra Uptime Monitor before alerting you.",
      monitorUrl: monitorDashUrl,
      incidentUrl: incidentDashUrl,
      maintenanceUrl: `${FRONTEND_URL}/dashboard/uptime-cron/maintenance`,
      statusPagesUrl: `${FRONTEND_URL}/dashboard/uptime-cron/status-pages`,
      dashboardUrl: `${FRONTEND_URL}/dashboard`,
    });

    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: ownerEmail,
      subject,
      html,
    });

    if (error) {
      console.error(`[OwnerAlert] Resend rejected ${normalizedEvent} email to ${ownerEmail} from ${FROM_EMAIL}:`, error);
      return false;
    }

    await uptimeDb.query(
      `INSERT INTO uptime_owner_incident_emails (incident_id, event_type, recipient_email)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [incident.id, normalizedEvent, ownerEmail]
    );
    return true;
  } catch (err) {
    console.error("[OwnerAlert] Email dispatch error:", err.message);
    return false;
  }
}

/**
 * Dispatches per-person alert notifications (honoring channel toggles, delay_seconds, and repeat_interval_seconds)
 * whenever a monitor opens/continues/resolves an incident. Best-effort, never breaks check persistence.
 */
export async function dispatchIncidentTeamAlerts({ monitor, incidentId, eventType, result }) {
  if (!incidentId || !monitor?.id) return;
  try {
    await ensureTeamSchema();

    const { rows: incRows } = await uptimeDb.query(
      `SELECT id, started_at, resolved_at, cause, first_error_message
       FROM uptime_incidents
       WHERE id = $1`,
      [incidentId]
    );
    if (incRows.length === 0) return;
    const incident = incRows[0];

    const { rows: members } = await uptimeDb.query(
      `SELECT tm.*
       FROM uptime_monitor_notifications mn
       JOIN uptime_team_members tm ON tm.id = mn.member_id
       WHERE mn.monitor_id = $1 AND tm.status = 'active'`,
      [monitor.id]
    );

    const elapsedSeconds = Math.floor((Date.now() - new Date(incident.started_at).getTime()) / 1000);
    const targetName = monitor.url || monitor.target_host || monitor.dns_hostname || monitor.id;
    const emailedAddresses = new Set();

    for (const member of members) {
      // Honor escalation delay on downtime events
      if (eventType !== "resolved" && member.delay_seconds > 0 && elapsedSeconds < member.delay_seconds) {
        continue;
      }

      // Check prior notifications for this incident + member
      const { rows: sentRows } = await uptimeDb.query(
        `SELECT event_type, sent_at
         FROM uptime_incident_notifications
         WHERE incident_id = $1 AND member_id = $2
         ORDER BY sent_at DESC
         LIMIT 1`,
        [incidentId, member.id]
      );

      if (eventType === "resolved") {
        // Send recovery notice only if member was alerted during downtime and hasn't received resolved notice
        const { rows: wasAlerted } = await uptimeDb.query(
          `SELECT 1 FROM uptime_incident_notifications
           WHERE incident_id = $1 AND member_id = $2 AND event_type <> 'resolved'
           LIMIT 1`,
          [incidentId, member.id]
        );
        if (wasAlerted.length === 0) continue;
        if (sentRows[0]?.event_type === "resolved") continue;
      } else {
        if (sentRows.length > 0) {
          if (!member.repeat_interval_seconds || member.repeat_interval_seconds <= 0) {
            continue;
          }
          const sinceLastSec = Math.floor((Date.now() - new Date(sentRows[0].sent_at).getTime()) / 1000);
          if (sinceLastSec < member.repeat_interval_seconds) {
            continue;
          }
        }
      }

      const channelsDispatched = [];

      if (member.email_enabled && member.email) {
        if (resend) {
          const memberDisplayName = member.name || String(member.email).split("@")[0];
          const monitorDashUrl = `${FRONTEND_URL}/dashboard/uptime-cron/monitoring/${monitor.id}`;
          const incidentDashUrl = `${FRONTEND_URL}/dashboard/uptime-cron/incidents`;
          const { subject, html } = buildMonitorAlertEmail({
            eventType: eventType === "resolved" ? "resolved" : "down",
            recipientName: memberDisplayName,
            monitorName: targetName,
            checkedUrl: monitor.url || "",
            rootCause: result?.errorMessage || incident.first_error_message || incident.cause || eventType,
            startedAt: incident.started_at,
            resolvedAt: incident.resolved_at,
            location: monitor.location || "Deployra Monitor Engine",
            confirmedNote: "Confirmed by Deployra Uptime Monitor before alerting your team.",
            monitorUrl: monitorDashUrl,
            incidentUrl: incidentDashUrl,
            maintenanceUrl: `${FRONTEND_URL}/dashboard/uptime-cron/maintenance`,
            statusPagesUrl: `${FRONTEND_URL}/dashboard/uptime-cron/status-pages`,
            dashboardUrl: `${FRONTEND_URL}/dashboard`,
          });
          try {
            const { error } = await resend.emails.send({
              from: FROM_EMAIL,
              to: member.email,
              subject,
              html,
            });
            if (error) {
              console.error(`[TeamAlert] Resend rejected email to ${member.email} from ${FROM_EMAIL}:`, error);
            } else {
              channelsDispatched.push("email");
              emailedAddresses.add(String(member.email).trim().toLowerCase());
            }
          } catch (e) {
            console.error("[TeamAlert] Email send failed:", e.message);
          }
        }
      }

      if (member.push_enabled && member.push_webhook_url) {
        fetch(member.push_webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: eventType,
            monitor: targetName,
            incident_id: incidentId,
            recipient: member.email,
            message: result?.errorMessage || incident.first_error_message || incident.cause,
            timestamp: new Date().toISOString(),
          }),
        }).catch((e) => console.error("[TeamAlert] Push webhook failed:", e.message));
        channelsDispatched.push("push");
      }

      if (member.sms_enabled && member.phone) {
        channelsDispatched.push("sms");
      }
      if (member.voice_enabled && member.phone) {
        channelsDispatched.push("voice");
      }

      if (channelsDispatched.length > 0) {
        for (const ch of channelsDispatched) {
          await uptimeDb.query(
            `INSERT INTO uptime_incident_notifications (incident_id, member_id, channel, event_type)
             VALUES ($1, $2, $3, $4)`,
            [incidentId, member.id, ch, eventType]
          );
        }
        await uptimeDb.query(
          `UPDATE uptime_incidents SET notifications_sent = notifications_sent + 1 WHERE id = $1`,
          [incidentId]
        );
      }
    }

    // Also notify the monitor account owner by email even if no team members were manually attached
    await dispatchOwnerIncidentEmail({
      monitor,
      incident,
      eventType,
      result,
      alreadyEmailedAddresses: emailedAddresses,
    });
  } catch (err) {
    console.error("[TeamAlert] Dispatch error:", err.message);
  }
}

let alertSweepRunning = false;
/**
 * Periodic sweep so incidents opened/resolved by external Go probing engine
 * also trigger owner & per-member email / push alerts and escalation delays.
 */
export async function dispatchPendingIncidentAlerts() {
  if (alertSweepRunning) return;
  alertSweepRunning = true;
  try {
    await ensureTeamSchema();
    // Single SQL pass: returns incidents needing team-member OR account-owner alert/recovery email
    const { rows } = await uptimeDb.query(`
      SELECT DISTINCT ON (i.id)
        i.id AS incident_id,
        i.resolved_at,
        i.first_error_message,
        i.cause,
        m.id AS monitor_id,
        m.user_id,
        m.url,
        m.target_host,
        m.dns_hostname,
        m.location
      FROM uptime_incidents i
      JOIN uptime_monitors m ON m.id = i.monitor_id
      LEFT JOIN uptime_monitor_notifications mn ON mn.monitor_id = m.id
      LEFT JOIN uptime_team_members tm ON tm.id = mn.member_id AND tm.status = 'active'
      LEFT JOIN LATERAL (
        SELECT n.id, n.event_type, n.sent_at
        FROM uptime_incident_notifications n
        WHERE n.incident_id = i.id AND n.member_id = tm.id
        ORDER BY n.sent_at DESC
        LIMIT 1
      ) last_notif ON TRUE
      LEFT JOIN uptime_owner_incident_emails oe_down
        ON oe_down.incident_id = i.id AND oe_down.event_type = 'down'
      LEFT JOIN uptime_owner_incident_emails oe_res
        ON oe_res.incident_id = i.id AND oe_res.event_type = 'resolved'
      WHERE (
        tm.id IS NOT NULL AND (
          (
            i.resolved_at IS NULL
            AND (tm.delay_seconds <= 0 OR EXTRACT(EPOCH FROM (NOW() - i.started_at)) >= tm.delay_seconds)
            AND (
              last_notif.id IS NULL
              OR (tm.repeat_interval_seconds > 0 AND EXTRACT(EPOCH FROM (NOW() - last_notif.sent_at)) >= tm.repeat_interval_seconds)
            )
          ) OR (
            i.resolved_at IS NOT NULL
            AND i.resolved_at >= NOW() - INTERVAL '10 minutes'
            AND last_notif.id IS NOT NULL
            AND last_notif.event_type <> 'resolved'
          )
        )
      ) OR (
        (i.resolved_at IS NULL AND oe_down.incident_id IS NULL)
        OR (i.resolved_at IS NOT NULL AND i.resolved_at >= NOW() - INTERVAL '10 minutes' AND oe_down.incident_id IS NOT NULL AND oe_res.incident_id IS NULL)
      )
      ORDER BY i.id, i.started_at DESC
      LIMIT 50
    `);

    for (const row of rows) {
      await dispatchIncidentTeamAlerts({
        monitor: {
          id: row.monitor_id,
          user_id: row.user_id,
          url: row.url,
          target_host: row.target_host,
          dns_hostname: row.dns_hostname,
          location: row.location,
        },
        incidentId: row.incident_id,
        eventType: row.resolved_at ? "resolved" : "down",
        result: { errorMessage: row.first_error_message || row.cause },
      });
    }
  } catch (err) {
    console.error("[TeamAlert] Periodic sweep error:", err.message);
  } finally {
    alertSweepRunning = false;
  }
}
