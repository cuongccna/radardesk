export type ChangeAlertInput = {
  monitorName: string;
  url: string;
  changeType: string;
  importance: string;
  summary: string;
  reason: string;
  businessImpact: string;
  recommendedAction: string;
  audience: string;
  reportUrl: string;
};

export type ChangeAlertEmail = {
  subject: string;
  html: string;
  text: string;
};

/** Formats a ChangeType enum string into a human-readable label. */
function formatChangeType(changeType: string): string {
  return changeType.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Builds a plain-text and HTML email for a change alert notification.
 * Subject: "RadarDesk Alert: {monitorName} changed"
 */
export function buildChangeAlertEmail(input: ChangeAlertInput): ChangeAlertEmail {
  const {
    monitorName,
    url,
    changeType,
    importance,
    summary,
    reason,
    businessImpact,
    recommendedAction,
    audience,
    reportUrl,
  } = input;
  const formattedType = formatChangeType(changeType);

  const subject = `RadarDesk Alert: ${monitorName} changed`;

  const text = [
    `RadarDesk Alert: ${monitorName} changed`,
    ``,
    `Website:     ${monitorName}`,
    `URL:         ${url}`,
    `Change Type: ${formattedType}`,
    `Importance:  ${importance}`,
    ``,
    `Summary`,
    `-------`,
    summary,
    ``,
    `Business Impact`,
    `---------------`,
    businessImpact,
    ``,
    `Recommended Action`,
    `------------------`,
    recommendedAction,
    ``,
    `Owner`,
    `-----`,
    audience,
    ``,
    `AI Reason`,
    `---------`,
    reason,
    ``,
    `View full report: ${reportUrl}`,
    ``,
    `---`,
    `This alert was sent by RadarDesk.`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:system-ui,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:32px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">

          <!-- Header -->
          <tr>
            <td style="background:#2563eb;padding:24px 32px;">
              <p style="margin:0;color:#fff;font-size:20px;font-weight:700;">RadarDesk Alert</p>
              <p style="margin:4px 0 0;color:#bfdbfe;font-size:14px;">A change was detected on a website you are monitoring</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px;">

              <!-- Details table -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
                <tr>
                  <td style="padding:8px 0;color:#6b7280;font-size:13px;width:120px;">Website</td>
                  <td style="padding:8px 0;font-size:14px;font-weight:600;">${monitorName}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#6b7280;font-size:13px;">URL</td>
                  <td style="padding:8px 0;font-size:14px;">
                    <a href="${url}" style="color:#2563eb;text-decoration:none;">${url}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#6b7280;font-size:13px;">Change Type</td>
                  <td style="padding:8px 0;font-size:14px;">${formattedType}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#6b7280;font-size:13px;">Importance</td>
                  <td style="padding:8px 0;">
                    <span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700;background:${importance === "CRITICAL" ? "#fee2e2" : "#fef3c7"};color:${importance === "CRITICAL" ? "#991b1b" : "#92400e"};">
                      ${importance}
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Summary -->
              <div style="background:#f3f4f6;border-radius:6px;padding:16px;margin-bottom:16px;">
                <p style="margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#6b7280;font-weight:600;">Summary</p>
                <p style="margin:0;font-size:15px;line-height:1.6;">${summary}</p>
              </div>

              <!-- AI Reason -->
              <div style="background:#eef6f5;border:1px solid #cde7e2;border-radius:6px;padding:16px;margin-bottom:16px;">
                <p style="margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#0f766e;font-weight:700;">Business Impact</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">${businessImpact}</p>
              </div>

              <!-- Recommended Action -->
              <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:6px;padding:16px;margin-bottom:16px;">
                <p style="margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#c2410c;font-weight:700;">Recommended Action</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#431407;">${recommendedAction}</p>
                <p style="margin:10px 0 0;font-size:12px;color:#9a3412;">Suggested owner: ${audience}</p>
              </div>

              <!-- AI Reason -->
              <div style="background:#f3f4f6;border-radius:6px;padding:16px;margin-bottom:24px;">
                <p style="margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#6b7280;font-weight:600;">AI Reason</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#4b5563;font-style:italic;">${reason}</p>
              </div>

              <!-- CTA -->
              <a href="${reportUrl}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:600;">
                View Full Report
              </a>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">
                This alert was sent by RadarDesk because you are monitoring
                <a href="${url}" style="color:#6b7280;">${url}</a>.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}
