import { chat } from "@/lib/llm";
import { getFileContent } from "@/lib/github";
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
    log(`[coder] Subtask ${i + 1}/${plan.subtasks.length}: ${subtask.filePath}`);

    if (subtask.action === "delete") {
      state.codeChanges.push({
        filePath: subtask.filePath,
        originalContent: null,
        newContent: "",
        explanation: `Delete ${subtask.filePath}`,
      });
      continue;
    }

    const original = await getFileContent(
      state.owner,
      state.repo,
      subtask.filePath,
      state.defaultBranch,
    );

    const parts = [
      `## Task\n${state.request.taskDescription}`,
      `\n## Subtask\nFile: ${subtask.filePath}\nAction: ${subtask.action}\nDescription: ${subtask.description}`,
    ];
    if (original) {
      parts.push(`\n## Current file content\n${original}`);
    }

    const raw = await chat(SYSTEM, parts.join("\n"));
    const newContent = stripFences(raw);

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
