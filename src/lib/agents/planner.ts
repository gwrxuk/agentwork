import { chatJson } from "@/lib/llm";
import { getFileTree } from "@/lib/github";
import type { Plan, SubTask, TaskState, LogFn } from "@/lib/types";

const SYSTEM = `You are the Planner Agent in a multi-agent coding system.
Your job is to analyze a code repository and create an actionable plan.

Given the repository file tree and a task description (and optionally feedback from
a previous failed attempt), output JSON:

{
  "analysis": "high-level analysis of the repo and what needs to change",
  "branchName": "short-kebab-case-branch-name",
  "subtasks": [
    {
      "filePath": "relative/path/to/file",
      "description": "what to do with this file — be very specific",
      "action": "create | modify | delete"
    }
  ]
}

Be precise. Each subtask targets exactly one file. Include enough detail for a
coding agent to implement the change without further clarification.`;

export async function runPlanner(
  state: TaskState,
  log: LogFn,
): Promise<TaskState> {
  state.status = "planning";
  log("[planner] Fetching repository file tree...");

  const tree = await getFileTree(state.owner, state.repo, state.defaultBranch);
  const treeStr = tree.join("\n");

  let feedback = "";
  if (state.testResult && !state.testResult.passed) {
    feedback += `\n\n--- PREVIOUS TEST ISSUES ---\n${state.testResult.analysis}\nIssues: ${state.testResult.issues.join(", ")}`;
  }
  if (state.reviewResult && !state.reviewResult.approved) {
    feedback += `\n\n--- PREVIOUS REVIEW FEEDBACK ---\n${state.reviewResult.feedback}\nIssues: ${state.reviewResult.issues.join(", ")}`;
  }

  const userPrompt = `## Repository file tree\n\`\`\`\n${treeStr}\n\`\`\`\n\n## Task\n${state.request.taskDescription}${feedback}`;

  log("[planner] Analyzing repository and creating plan...");
  const data = await chatJson<{
    analysis: string;
    branchName: string;
    subtasks: SubTask[];
  }>(SYSTEM, userPrompt);

  const plan: Plan = {
    analysis: data.analysis ?? "",
    branchName: data.branchName ?? "agentwork/auto",
    subtasks: data.subtasks ?? [],
  };
  state.plan = plan;
  state.branchName = plan.branchName;
  log(`[planner] Plan created: ${plan.subtasks.length} subtask(s), branch=${plan.branchName}`);
  return state;
}
