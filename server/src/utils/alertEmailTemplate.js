const DEFAULT_FRONTEND_URL = (
  process.env.FRONTEND_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://deployraai.vercel.app"
).replace(/\/+$/, "");

const DEPLOYRA_EMAIL_LOGO_URL =
  process.env.DEPLOYRA_EMAIL_LOGO_URL ||
  "https://res.cloudinary.com/djhuduvrr/image/upload/v1787775599/deployraai_logo_lgkg7l.png";

const DEPLOYRA_EMAIL_ICON_URL =
  process.env.DEPLOYRA_EMAIL_ICON_URL ||
  `${DEFAULT_FRONTEND_URL}/images/deployra-icon.png`;

export const escapeEmailHtml = (val) =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function formatUtcTimestamp(input) {
  if (!input) return "N/A";
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

function formatDuration(startedAt, resolvedAt) {
  if (!startedAt || !resolvedAt) return null;
  const startMs = new Date(startedAt).getTime();
  const endMs = new Date(resolvedAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return null;

  const totalMinutes = Math.floor((endMs - startMs) / 60000);
  const seconds = Math.floor(((endMs - startMs) % 60000) / 1000);
  if (totalMinutes === 0) {
    return `${seconds} second${seconds === 1 ? "" : "s"}`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) {
    return `${mins} minute${mins === 1 ? "" : "s"}`;
  }
  return `${hours} hour${hours === 1 ? "" : "s"} and ${mins} minute${mins === 1 ? "" : "s"}`;
}

function toShortMonitorLabel(targetName) {
  return String(targetName || "Monitor")
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
}

/**
 * Builds a responsive, small-device-compliant HTML email matching the reference DOWN/UP alert layout
 * with Deployra branding, dark hero banner, incident metadata card, and CTA buttons.
 */
export function buildMonitorAlertEmail({
  eventType = "down", // "down" | "up" | "resolved" | "repeat"
  recipientName = "",
  monitorName = "",
  checkedUrl = "",
  rootCause = "",
  startedAt = null,
  resolvedAt = null,
  location = "Deployra Monitor Engine",
  confirmedNote = "Confirmed across health checks before alerting you.",
  monitorUrl = `${DEFAULT_FRONTEND_URL}/dashboard/uptime-cron/monitoring`,
  incidentUrl = `${DEFAULT_FRONTEND_URL}/dashboard/uptime-cron/incidents`,
  maintenanceUrl = `${DEFAULT_FRONTEND_URL}/dashboard/uptime-cron/maintenance`,
  statusPagesUrl = `${DEFAULT_FRONTEND_URL}/dashboard/uptime-cron/status-pages`,
  dashboardUrl = `${DEFAULT_FRONTEND_URL}/dashboard`,
}) {
  const isUp = eventType === "up" || eventType === "resolved";
  const displayTarget = toShortMonitorLabel(monitorName || checkedUrl);
  const fullUrl = checkedUrl || (String(monitorName).startsWith("http") ? monitorName : `https://${displayTarget}`);
  const greetingName = String(recipientName || "").trim() || "there";

  const statusWord = isUp ? "up" : "down";
  const statusColor = isUp ? "#22c55e" : "#ef4444";
  const subject = isUp
    ? `Monitor is UP: ${displayTarget}`
    : `Monitor is DOWN: ${displayTarget}`;

  const startedStr = formatUtcTimestamp(startedAt || new Date());
  const resolvedStr = isUp ? formatUtcTimestamp(resolvedAt || new Date()) : null;
  const durationStr = isUp ? formatDuration(startedAt, resolvedAt || new Date()) : null;
  const cleanCause = String(rootCause || (isUp ? "Service recovered and responding 2xx/3xx" : "Endpoint unreachable or returned error")).trim();

  const detailRow = (label, valueHtml, isLast = false) => `
    <tr>
      <td style="padding:12px 0;${isLast ? "" : "border-bottom:1px solid #e5e7eb;"}">
        <div style="font-size:12px;line-height:16px;color:#6b7280;margin:0 0 4px 0;">${escapeEmailHtml(label)}</div>
        <div style="font-size:14px;line-height:20px;font-weight:700;color:#111827;word-break:break-word;overflow-wrap:anywhere;">${valueHtml}</div>
      </td>
    </tr>
  `;

  const badgeHtml = isUp
    ? ""
    : `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:14px 0;">
        <tr>
          <td style="border:1px solid #c7d2fe;background-color:#f8fafc;border-radius:6px;padding:10px 14px;font-size:13px;line-height:19px;color:#1e293b;">
            <span style="color:#4f46e5;font-weight:700;margin-right:6px;">&#10003;</span>${escapeEmailHtml(confirmedNote)}
          </td>
        </tr>
      </table>
    `;

  const promoTitle = isUp ? "Planned work coming up?" : "Keep users updated with a status page";
  const promoDesc = isUp
    ? "Schedule a maintenance window so Deployra does not alert you or your team during planned deployments or upgrades."
    : "Publish real-time uptime metrics and incident updates cleanly with a public or team Deployra Status Page.";
  const promoLinkText = isUp ? "Manage maintenance windows &rarr;" : "Open status pages &rarr;";
  const promoHref = isUp ? maintenanceUrl : statusPagesUrl;

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeEmailHtml(subject)}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; outline: none; text-decoration: none; }
    @media only screen and (max-width: 480px) {
      .email-shell { padding: 8px !important; }
      .hero-pad { padding: 20px 16px 24px 16px !important; }
      .card-pad { padding: 18px 14px !important; }
      .inner-pad { padding: 14px 12px !important; }
      .hero-title { font-size: 20px !important; line-height: 27px !important; }
      .header-link { font-size: 12px !important; }
      .cta-cell { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 10px !important; }
      .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f3f4f6;">
    <tr>
      <td align="center" class="email-shell" style="padding:20px 12px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">

          <!-- Dark Hero Banner -->
          <tr>
            <td class="hero-pad" style="background-color:#0f172a;padding:28px 28px 34px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:26px;">
                <tr>
                  <td align="left" valign="middle" style="padding-right:8px;">
                    <a href="${escapeEmailHtml(dashboardUrl)}" target="_blank" style="text-decoration:none;color:#ffffff;display:inline-block;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td valign="middle" style="padding-right:8px;">
                            <img src="${escapeEmailHtml(DEPLOYRA_EMAIL_ICON_URL)}" alt="" width="22" height="22" style="display:block;width:22px;height:22px;border-radius:5px;" />
                          </td>
                          <td valign="middle">
                            <img src="${escapeEmailHtml(DEPLOYRA_EMAIL_LOGO_URL)}" alt="Deployra" height="22" style="display:block;height:22px;width:auto;max-width:140px;" />
                          </td>
                        </tr>
                      </table>
                    </a>
                  </td>
                  <td align="right" valign="middle" style="white-space:nowrap;">
                    <a href="${escapeEmailHtml(monitorUrl)}" target="_blank" class="header-link" style="color:#22c55e;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap;">
                      Go to monitor &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <div class="hero-title" style="font-size:24px;line-height:33px;font-weight:700;color:#ffffff;margin:0;word-break:break-word;overflow-wrap:anywhere;">
                <a href="${escapeEmailHtml(fullUrl)}" target="_blank" style="color:#3b82f6;text-decoration:underline;word-break:break-all;">${escapeEmailHtml(displayTarget)}</a>
                <span style="color:#ffffff;"> is </span>
                <span style="color:${statusColor};">${statusWord}.</span>
              </div>
            </td>
          </tr>

          <!-- Main Body Container -->
          <tr>
            <td class="card-pad" style="padding:26px 24px 20px 24px;background-color:#ffffff;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid #e5e7eb;border-radius:8px;">
                <tr>
                  <td class="inner-pad" style="padding:22px 20px;">
                    <p style="margin:0 0 12px 0;font-size:14px;line-height:21px;color:#111827;">
                      Hello ${escapeEmailHtml(greetingName)},
                    </p>
                    <p style="margin:0 0 12px 0;font-size:14px;line-height:22px;color:#374151;">
                      ${
                        isUp
                          ? "The latest incident has been resolved and your monitor is back <strong>up</strong>. Good job!"
                          : "We detected an incident on your monitor. Your service is currently <strong>down</strong>."
                      }
                    </p>
                    ${badgeHtml}
                    ${
                      isUp
                        ? ""
                        : `<p style="margin:0 0 16px 0;font-size:14px;line-height:21px;color:#374151;">We will alert you automatically when it is back up again.</p>`
                    }

                    <!-- Metadata Details Card -->
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f9fafb;border:1px solid #f1f5f9;border-radius:8px;margin-top:8px;">
                      <tr>
                        <td class="inner-pad" style="padding:14px 18px 18px 18px;">
                          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                            ${detailRow(
                              "Monitor name",
                              `<a href="${escapeEmailHtml(monitorUrl)}" target="_blank" style="color:#2563eb;text-decoration:underline;word-break:break-all;">${escapeEmailHtml(displayTarget)}</a>`
                            )}
                            ${detailRow(
                              "Checked URL",
                              `<a href="${escapeEmailHtml(fullUrl)}" target="_blank" style="color:#111827;text-decoration:none;word-break:break-all;">${escapeEmailHtml(fullUrl)}</a>`
                            )}
                            ${detailRow("Root cause", escapeEmailHtml(cleanCause))}
                            ${detailRow("Incident started at", escapeEmailHtml(startedStr), !isUp && !location)}
                            ${isUp && resolvedStr ? detailRow("Resolved at", escapeEmailHtml(resolvedStr)) : ""}
                            ${isUp && durationStr ? detailRow("Duration", escapeEmailHtml(durationStr)) : ""}
                            ${location ? detailRow("Location", escapeEmailHtml(location), true) : ""}
                          </table>

                          <!-- CTA Buttons -->
                          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;">
                            <tr>
                              <td class="cta-cell" style="padding-right:10px;vertical-align:middle;">
                                <a href="${escapeEmailHtml(incidentUrl)}" target="_blank" class="cta-btn" style="display:inline-block;background-color:#22c55e;color:#ffffff;font-size:13px;font-weight:700;line-height:18px;text-decoration:none;padding:11px 20px;border-radius:9999px;border:1.5px solid #22c55e;">
                                  View incident details
                                </a>
                              </td>
                              <td class="cta-cell" style="vertical-align:middle;">
                                <a href="${escapeEmailHtml(monitorUrl)}" target="_blank" class="cta-btn" style="display:inline-block;background-color:#ffffff;color:#16a34a;font-size:13px;font-weight:700;line-height:18px;text-decoration:none;padding:11px 20px;border-radius:9999px;border:1.5px solid #22c55e;">
                                  View monitor
                                </a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Secondary Dark Card -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:18px;background-color:#0f172a;border-radius:8px;">
                <tr>
                  <td style="padding:22px 22px;">
                    <div style="font-size:16px;line-height:22px;font-weight:700;color:#ffffff;margin:0 0 8px 0;">
                      ${escapeEmailHtml(promoTitle)}
                    </div>
                    <p style="margin:0 0 12px 0;font-size:13px;line-height:20px;color:#cbd5e1;">
                      ${escapeEmailHtml(promoDesc)}
                    </p>
                    <a href="${escapeEmailHtml(promoHref)}" target="_blank" style="color:#22c55e;font-size:13px;font-weight:600;text-decoration:underline;">
                      ${promoLinkText}
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Footer -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:20px;border-top:1px solid #e5e7eb;">
                <tr>
                  <td align="center" style="padding:18px 8px 6px 8px;font-size:12px;line-height:18px;color:#6b7280;">
                    This email was sent by
                    <a href="${escapeEmailHtml(dashboardUrl)}" target="_blank" style="color:#16a34a;text-decoration:underline;font-weight:600;">Deployra</a>.
                    <br />
                    You can manage your alert preferences in the
                    <a href="${escapeEmailHtml(dashboardUrl)}" target="_blank" style="color:#16a34a;text-decoration:underline;">dashboard</a>.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}
