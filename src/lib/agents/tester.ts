import { chatJson } from "@/lib/llm";
import { getFileContent } from "@/lib/github";
import type { TaskState, TestResult, LogFn } from "@/lib/types";

const SYSTEM = `You are the Tester Agent in a multi-agent coding system.
Since you run in a serverless environment, you cannot execute tests directly.
Instead, you perform thorough static analysis of the code changes.

Analyze the changes for:
1. Syntax errors or obvious bugs
2. Logic errors that would cause test failures
3. Missing imports, undefined variables, type mismatches
4. Breaking changes to existing APIs or interfaces
5. Edge cases that are not handled

If existing test files are provided, check whether the changes would break them.

Output JSON:
{
  "passed": true/false,
  "analysis": "detailed analysis of code quality and correctness",
  "issues": ["list of specific issues found, empty if passed"]
}`;

export async function runTester(
  state: TaskState,
  log: LogFn,
): Promise<TaskState> {
  state.status = "testing";
  log("[tester] Analyzing code changes...");

  const changeDescriptions = state.codeChanges.map((c) => {
    if (!c.newContent) return `### DELETE ${c.filePath}`;
    const preview = c.newContent.slice(0, 3000);
    const orig = c.originalContent
      ? `Original (${c.originalContent.length} chars):\n${c.originalContent.slice(0, 1500)}\n\n`
      : "";
    return `### ${c.filePath}\n${orig}New content:\n${preview}`;
  });

  // Try to fetch existing test files for context
  const testFileHints = state.codeChanges
    .map((c) => {
      const dir = c.filePath.split("/").slice(0, -1).join("/");
      const base = c.filePath.split("/").pop()?.replace(/\.\w+$/, "");
      return [
        `${dir}/__tests__/${base}.test.ts`,
        `${dir}/__tests__/${base}.test.js`,
        `${dir}/${base}.test.ts`,
        `${dir}/${base}.test.js`,
        `tests/${base}.test.ts`,
        `test/${base}.test.js`,
      ];
    })
    .flat();

  const testContents: string[] = [];
  for (const path of testFileHints.slice(0, 6)) {
    const content = await getFileContent(
      state.owner,
      state.repo,
      path,
      state.defaultBranch,
    );
    if (content) {
      testContents.push(`### Existing test: ${path}\n${content.slice(0, 2000)}`);
    }
  }

  const testSection = testContents.length
    ? `\n\n## Existing tests\n${testContents.join("\n\n")}`
    : "";

  const userPrompt = `## Task\n${state.request.taskDescription}\n\n## Code changes\n${changeDescriptions.join("\n\n---\n\n")}${testSection}`;

  const result = await chatJson<TestResult>(SYSTEM, userPrompt);

  state.testResult = {
    passed: result.passed ?? true,
    analysis: result.analysis ?? "",
    issues: result.issues ?? [],
  };

  log(
    `[tester] ${state.testResult.passed ? "PASSED" : "FAILED"} — ${state.testResult.issues.length} issue(s)`,
  );
  return state;
}
