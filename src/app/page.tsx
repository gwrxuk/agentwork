"use client";

import { useState, useRef, useCallback, FormEvent } from "react";

type Stage = "planning" | "coding" | "testing" | "reviewing";

const STAGES: { key: Stage; label: string }[] = [
  { key: "planning", label: "Planner" },
  { key: "coding", label: "Coder" },
  { key: "testing", label: "Tester" },
  { key: "reviewing", label: "Reviewer" },
];

interface LogEntry {
  message: string;
  style: "normal" | "highlight" | "error" | "success";
}

export default function Home() {
  const [repoUrl, setRepoUrl] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeStage, setActiveStage] = useState<Stage | null>(null);
  const [iteration, setIteration] = useState(0);
  const [result, setResult] = useState<{
    status: string;
    prUrl?: string;
  } | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  const classify = (msg: string): LogEntry["style"] => {
    if (msg.includes("===")) return "highlight";
    const lower = msg.toLowerCase();
    if (lower.includes("fail") || lower.includes("error") || lower.includes("fatal"))
      return "error";
    if (lower.includes("approved") || lower.includes("passed") || lower.includes("pr created"))
      return "success";
    return "normal";
  };

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setRunning(true);
      setLogs([]);
      setActiveStage(null);
      setIteration(0);
      setResult(null);

      try {
        const res = await fetch("/api/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ repoUrl, taskDescription: taskDesc }),
        });

        const reader = res.body?.getReader();
        if (!reader) return;

        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const json = line.slice(6).trim();
            if (!json) continue;

            try {
              const data = JSON.parse(json);

              if (data.type === "log") {
                const msg: string = data.message;
                setLogs((prev) => [...prev, { message: msg, style: classify(msg) }]);

                if (msg.includes("[planner]")) setActiveStage("planning");
                else if (msg.includes("[coder]")) setActiveStage("coding");
                else if (msg.includes("[tester]")) setActiveStage("testing");
                else if (msg.includes("[reviewer]")) setActiveStage("reviewing");

                const iterMatch = msg.match(/Iteration (\d+)/);
                if (iterMatch) setIteration(parseInt(iterMatch[1]));

                setTimeout(() => logsEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
              }

              if (data.type === "done" || data.type === "error") {
                setResult({
                  status: data.status ?? "failed",
                  prUrl: data.prUrl ?? undefined,
                });
              }
            } catch {
              // ignore malformed JSON lines
            }
          }
        }
      } catch (err) {
        setResult({ status: "failed" });
        setLogs((prev) => [
          ...prev,
          { message: `Connection error: ${err}`, style: "error" },
        ]);
      } finally {
        setRunning(false);
      }
    },
    [repoUrl, taskDesc],
  );

  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-3xl font-bold tracking-tight">AgentWork</h1>
      <p className="mt-1 mb-8 text-sm text-gray-500">
        Multi-agent coding pipeline — Planner, Coder, Tester, Reviewer
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="repo" className="mb-1.5 block text-sm font-semibold">
            Git Repository URL
          </label>
          <input
            id="repo"
            type="url"
            required
            placeholder="https://github.com/owner/repo"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-gray-200 outline-none transition focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="task" className="mb-1.5 block text-sm font-semibold">
            Task Description
          </label>
          <textarea
            id="task"
            required
            rows={4}
            placeholder="Describe what the agents should accomplish..."
            value={taskDesc}
            onChange={(e) => setTaskDesc(e.target.value)}
            className="w-full resize-y rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-gray-200 outline-none transition focus:border-blue-500"
          />
        </div>

        <button
          type="submit"
          disabled={running}
          className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? "Running..." : "Run Agents"}
        </button>
      </form>

      {/* Pipeline stages */}
      {(running || result) && (
        <div className="mt-8 flex flex-wrap items-center gap-2">
          {STAGES.map((s) => {
            let cls = "border-border text-gray-500";
            if (activeStage === s.key && running)
              cls = "border-blue-500 text-blue-400 bg-blue-500/10";
            else if (result?.status === "pr_created")
              cls = "border-green-500 text-green-400 bg-green-500/10";
            else if (result?.status === "failed" && activeStage === s.key)
              cls = "border-red-500 text-red-400 bg-red-500/10";
            return (
              <span
                key={s.key}
                className={`rounded-full border px-3.5 py-1 text-xs font-semibold transition-all ${cls}`}
              >
                {s.label}
              </span>
            );
          })}
          {iteration > 0 && (
            <span className="rounded-full bg-yellow-500/15 px-2.5 py-1 text-xs font-semibold text-yellow-400">
              Iteration {iteration}
            </span>
          )}
        </div>
      )}

      {/* Logs */}
      {logs.length > 0 && (
        <div className="mt-4 max-h-[420px] overflow-y-auto rounded-lg border border-border bg-surface p-4 font-mono text-[13px] leading-7">
          {logs.map((entry, i) => (
            <div
              key={i}
              className={
                entry.style === "highlight"
                  ? "text-blue-400"
                  : entry.style === "error"
                    ? "text-red-400"
                    : entry.style === "success"
                      ? "text-green-400"
                      : "text-gray-400"
              }
            >
              {entry.message}
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>
      )}

      {/* Result */}
      {result && (
        <div
          className={`mt-4 rounded-lg border p-4 ${
            result.status === "pr_created"
              ? "border-green-500 bg-green-500/10"
              : "border-red-500 bg-red-500/10"
          }`}
        >
          {result.status === "pr_created" && result.prUrl ? (
            <p>
              PR created:{" "}
              <a
                href={result.prUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-400 hover:underline"
              >
                {result.prUrl}
              </a>
            </p>
          ) : (
            <p className="text-red-400">Task failed — check logs above</p>
          )}
        </div>
      )}
    </main>
  );
}
