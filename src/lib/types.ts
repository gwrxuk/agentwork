export type TaskStatus =
  | "pending"
  | "planning"
  | "coding"
  | "testing"
  | "reviewing"
  | "approved"
  | "pr_created"
  | "failed";

export interface TaskRequest {
  repoUrl: string;
  taskDescription: string;
}

export interface SubTask {
  filePath: string;
  description: string;
  action: "create" | "modify" | "delete";
}

export interface Plan {
  analysis: string;
  branchName: string;
  subtasks: SubTask[];
}

export interface CodeChange {
  filePath: string;
  originalContent: string | null;
  newContent: string;
  explanation: string;
}

export interface TestResult {
  passed: boolean;
  output: string;
  failures: string[];
}

export interface ReviewResult {
  approved: boolean;
  feedback: string;
  issues: string[];
}

export interface TaskState {
  request: TaskRequest;
  status: TaskStatus;
  owner: string;
  repo: string;
  defaultBranch: string;
  repoLocalPath: string;
  branchName: string;
  plan: Plan | null;
  codeChanges: CodeChange[];
  testResult: TestResult | null;
  reviewResult: ReviewResult | null;
  iteration: number;
  prUrl: string | null;
}

export type LogFn = (message: string) => void;
