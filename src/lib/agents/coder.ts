import fs from "fs/promises";
import path from "path";
import { chat } from "@/lib/llm";
import type { CodeChange, TaskState, LogFn } from "@/lib/types";

const SYSTEM = `You are the Coder Agent in a multi-agent coding system.
Your job is to implement a specific code change described in a subtask.

Rules:
- Output ONLY the complete file content — no markdown fences, no explanations.
- If the file already exists, output the full updated file (not a diff).
- If creating a new file, output the full file.
- Write clean, production-quality code.
- Preserve existing style, indentation, and conventions.`;

function stripFences(text: string): string {
  const lines = text.trim().split("\n");
  if (lines[0]?.startsWith("```")) lines.shift();
  if (lines[lines.length - 1]?.trim() === "```") lines.pop();
  return lines.join("\n") + "\n";
}

async function readFile(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch {
    return null;
  }
}

export async function runCoder(
  state: TaskState,
  log: LogFn,
): Promise<TaskState> {
  state.status = "coding";
  const plan = state.plan;
  if (!plan) {
    log("[coder] ERROR: no plan available");
    return state;
  }

  state.codeChanges = [];

  for (let i = 0; i < plan.subtasks.length; i++) {
    const subtask = plan.subtasks[i];
    const absPath = path.join(state.repoLocalPath, subtask.filePath);
    log(`[coder] Subtask ${i + 1}/${plan.subtasks.length}: ${subtask.filePath}`);

    if (subtask.action === "delete") {
      try {
        await fs.unlink(absPath);
      } catch {
        // file may not exist
      }
      state.codeChanges.push({
        filePath: subtask.filePath,
        originalContent: null,
        newContent: "",
        explanation: `Delete ${subtask.filePath}`,
      });
      continue;
    }

    const original = await readFile(absPath);

    const parts = [
      `## Task\n${state.request.taskDescription}`,
      `\n## Subtask\nFile: ${subtask.filePath}\nAction: ${subtask.action}\nDescription: ${subtask.description}`,
    ];
    if (original) {
      parts.push(`\n## Current file content\n${original}`);
    }

    const raw = await chat(SYSTEM, parts.join("\n"));
    const newContent = stripFences(raw);

    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, newContent);

    state.codeChanges.push({
      filePath: subtask.filePath,
      originalContent: original,
      newContent,
      explanation: subtask.description,
    });
  }

  log(`[coder] Done: ${state.codeChanges.length} file(s) changed`);
  return state;
}
