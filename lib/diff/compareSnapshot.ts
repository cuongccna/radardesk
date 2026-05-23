export type SnapshotComparison = {
  changed: boolean;
  diffText: string;
  changeRatio: number;
};

/**
 * Compares two normalized content strings and returns change information.
 *
 * - `changed` is false when the strings are identical.
 * - `changeRatio` is a 0–1 value representing the fraction of word tokens
 *   that are unique to each side (symmetric difference / union).
 * - `diffText` lists removed lines (prefixed with "- ") then added lines
 *   (prefixed with "+ ").
 */
export function compareSnapshot(previous: string, current: string): SnapshotComparison {
  if (previous === current) {
    return { changed: false, diffText: "", changeRatio: 0 };
  }

  const prevLines = splitLines(previous);
  const currLines = splitLines(current);

  const prevSet = new Set(prevLines);
  const currSet = new Set(currLines);

  const removed = prevLines.filter((line) => !currSet.has(line));
  const added = currLines.filter((line) => !prevSet.has(line));

  // changeRatio: fraction of total unique lines that changed
  const totalLines = Math.max(prevLines.length, currLines.length, 1);
  const changedLines = new Set([...removed, ...added]).size;
  const changeRatio = Math.min(changedLines / totalLines, 1);

  const diffParts: string[] = [
    ...removed.map((line) => `- ${line}`),
    ...added.map((line) => `+ ${line}`),
  ];

  return {
    changed: true,
    diffText: diffParts.join("\n"),
    changeRatio,
  };
}

function splitLines(content: string): string[] {
  return content
    .split(/\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}
