"use client";

import { useState } from "react";

import { humanizeDiff } from "@/lib/diff/humanizeDiff";

export function HumanReadableDiff({ diffText }: { diffText: string }) {
  const [showRawDiff, setShowRawDiff] = useState(false);
  const diff = humanizeDiff(diffText);

  return (
    <div className="mt-3 border border-zinc-200 bg-zinc-50 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-zinc-950">{diff.title}</h3>
          <p className="mt-1 text-sm leading-6 text-zinc-700">{diff.summary}</p>
        </div>
        {diff.kind === "technical_metadata" ? (
          <span className="inline-flex w-fit border border-zinc-200 bg-white px-2 py-0.5 text-xs font-semibold text-zinc-600">
            Low signal
          </span>
        ) : null}
      </div>

      {diff.changedFields.length > 0 ? (
        <div className="mt-3 overflow-hidden border border-zinc-200 bg-white">
          <div className="grid grid-cols-[minmax(120px,0.9fr)_minmax(0,1fr)] border-b border-zinc-200 bg-zinc-100 text-xs font-semibold text-zinc-600 sm:grid-cols-[minmax(160px,0.8fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="px-3 py-2">Field</div>
            <div className="px-3 py-2">Before</div>
            <div className="hidden px-3 py-2 sm:block">After</div>
          </div>
          {diff.changedFields.map((field) => (
            <div
              key={field.key}
              className="grid grid-cols-[minmax(120px,0.9fr)_minmax(0,1fr)] border-b border-zinc-100 text-xs last:border-b-0 sm:grid-cols-[minmax(160px,0.8fr)_minmax(0,1fr)_minmax(0,1fr)]"
            >
              <div className="px-3 py-2 font-medium text-zinc-800">{field.label}</div>
              <div className="break-all px-3 py-2 font-mono text-zinc-600">{field.from}</div>
              <div className="break-all px-3 py-2 font-mono text-zinc-900 sm:block">
                <span className="mr-1 text-zinc-400 sm:hidden">After:</span>
                {field.to}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {diff.kind === "content" ? (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <DiffLineList title="Removed" lines={diff.removedLines} tone="removed" />
          <DiffLineList title="Added" lines={diff.addedLines} tone="added" />
        </div>
      ) : null}

      <div className="mt-3 border-t border-zinc-200 pt-2">
        <button
          type="button"
          className="text-xs font-medium text-teal-700 hover:text-teal-900"
          onClick={() => setShowRawDiff((current) => !current)}
        >
          {showRawDiff ? "Hide raw diff" : "Show raw diff"}
        </button>
        {showRawDiff ? (
          <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-all border border-zinc-200 bg-white p-3 text-xs leading-5 text-zinc-700">
            {diff.rawDiff || "(no diff text)"}
          </pre>
        ) : null}
      </div>
    </div>
  );
}

function DiffLineList({
  title,
  lines,
  tone,
}: {
  title: string;
  lines: string[];
  tone: "added" | "removed";
}) {
  const toneClass =
    tone === "added"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : "border-rose-200 bg-rose-50 text-rose-900";

  return (
    <div className={`border p-3 ${toneClass}`}>
      <div className="text-xs font-semibold uppercase tracking-normal">{title}</div>
      {lines.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-2">
          {lines.slice(0, 5).map((line, index) => (
            <li key={`${title}-${index}`} className="break-words text-sm leading-6">
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm opacity-75">None</p>
      )}
      {lines.length > 5 ? (
        <p className="mt-2 text-xs opacity-75">{lines.length - 5} more line(s) in raw diff.</p>
      ) : null}
    </div>
  );
}
