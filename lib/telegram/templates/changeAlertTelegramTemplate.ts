export type TelegramChangeAlertInput = {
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

export function buildChangeAlertTelegramMessage(input: TelegramChangeAlertInput) {
  return truncateTelegramMessage(
    [
      `RadarDesk Alert: ${input.monitorName} changed`,
      "",
      `Website: ${input.monitorName}`,
      `URL: ${input.url}`,
      `Change type: ${formatChangeType(input.changeType)}`,
      `Importance: ${input.importance}`,
      "",
      "Summary",
      input.summary,
      "",
      "Business impact",
      input.businessImpact,
      "",
      "Recommended action",
      input.recommendedAction,
      "",
      `Suggested owner: ${input.audience}`,
      "",
      "AI reason",
      input.reason,
      "",
      `Report: ${input.reportUrl}`,
    ].join("\n"),
  );
}

function formatChangeType(changeType: string) {
  return changeType.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function truncateTelegramMessage(value: string) {
  if (value.length <= 3900) {
    return value;
  }

  return `${value.slice(0, 3890)}\n...(truncated)`;
}
