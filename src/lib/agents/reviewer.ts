import { chatJson } from "@/lib/llm";
import type { TaskState, ReviewResult, LogFn } from "@/lib/types";

const SYSTEM = `You are the Reviewer Agent in a multi-agent coding system.
Your job is to review code changes and decide whether they correctly accomplish the task.

Given the original task description, the list of code changes, and the test analysis,
output JSON:
{
  "approved": true/false,
  "feedback": "overall assessment",
  "issues": ["specific issues if not approved, empty if approved"]
}

Approve only if the changes are correct, complete, and match the task description.
If there are issues, be specific so the planner can create a better plan.`;

export async function runReviewer(
  state: TaskState,
  log: LogFn,
): Promise<TaskState> {
  state.status = "reviewing";
  log("[reviewer] Reviewing changes...");

  const changeSummary = state.codeChanges.map((c) => {
    if (!c.newContent) return `- **DELETE** \`${c.filePath}\``;
    const preview = c.newContent.slice(0, 2000);
    const label = c.originalContent ? "Modified" : "New file";
    return `### ${c.filePath} (${label})\n${c.explanation}\n\`\`\`\n${preview}\n\`\`\``;
  });

  const testSection = state.testResult
    ? `Tests: ${state.testResult.passed ? "PASSED" : "FAILED"}\n${state.testResult.analysis.slice(0, 1000)}`
    : "No test analysis available";

  const userPrompt = `## Task description\n${state.request.taskDescription}\n\n## Code changes\n${changeSummary.join("\n\n---\n\n")}\n\n## Test analysis\n${testSection}`;

  const result = await chatJson<ReviewResult>(SYSTEM, userPrompt);

  state.reviewResult = {
    approved: result.approved ?? false,
    feedback: result.feedback ?? "",
    issues: result.issues ?? [],
  };

  const verdict = state.reviewResult.approved ? "APPROVED" : "REJECTED";
  log(`[reviewer] ${verdict} — ${state.reviewResult.feedback.slice(0, 200)}`);
  return state;
}
