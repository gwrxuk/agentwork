import fs from "fs/promises";
import path from "path";
import { chatJson } from "@/lib/llm";
import { runShell } from "@/lib/git-local";
import type { TaskState, LogFn } from "@/lib/types";

const DETECT_PROMPT = `You are analyzing a code repository to determine how to run its tests.
Given config file contents, output JSON:
{
  "testCommand": "the shell command to run tests (e.g. 'pytest', 'npm test', 'go test ./...')",
  "setupCommand": "install/setup command needed first, or null",
  "explanation": "why you chose this"
}
If you cannot determine a test command, use: {"testCommand": null, "setupCommand": null, "explanation": "..."}`;

const CONFIG_FILES = [
  "package.json",
  "pyproject.toml",
  "setup.py",
  "setup.cfg",
  "requirements.txt",
  "Cargo.toml",
  "go.mod",
  "Makefile",
  "Gemfile",
  "pom.xml",
  "build.gradle",
];

async function readIfExists(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch {
    return null;
  }
}

export async function runTester(
  state: TaskState,
  log: LogFn,
): Promise<TaskState> {
  state.status = "testing";
  log("[tester] Detecting test framework...");

  const indicators: string[] = [];
  for (const name of CONFIG_FILES) {
    const content = await readIfExists(path.join(state.repoLocalPath, name));
    if (content) {
      indicators.push(`--- ${name} ---\n${content.slice(0, 2000)}`);
    }
  }

  if (indicators.length === 0) {
    log("[tester] No config files found — skipping tests");
    state.testResult = { passed: true, output: "No tests found", failures: [] };
    return state;
  }

  const detected = await chatJson<{
    testCommand: string | null;
    setupCommand: string | null;
    explanation: string;
  }>(DETECT_PROMPT, indicators.join("\n\n"));

  if (!detected.testCommand) {
    log("[tester] No test command detected — marking as passed");
    state.testResult = { passed: true, output: "No tests detected", failures: [] };
    return state;
  }

  if (detected.setupCommand) {
    log(`[tester] Running setup: ${detected.setupCommand}`);
    const setup = await runShell(state.repoLocalPath, detected.setupCommand);
    if (setup.code !== 0) {
      log(`[tester] Setup warning: ${setup.stderr.slice(0, 300)}`);
    }
  }

  log(`[tester] Running: ${detected.testCommand}`);
  const result = await runShell(state.repoLocalPath, detected.testCommand);
  const output = (result.stdout + "\n" + result.stderr).trim();
  const passed = result.code === 0;

  const failures: string[] = [];
  if (!passed) {
    for (const line of output.split("\n")) {
      const lower = line.toLowerCase();
      if (
        lower.includes("fail") ||
        lower.includes("error") ||
        lower.includes("assert")
      ) {
        const trimmed = line.trim();
        if (trimmed && !failures.includes(trimmed)) failures.push(trimmed);
      }
    }
  }

  state.testResult = {
    passed,
    output: output.slice(-3000),
    failures: failures.slice(0, 20),
  };

  log(
    `[tester] ${passed ? "PASSED" : "FAILED"} — ${failures.length} failure(s)`,
  );
  return state;
}
