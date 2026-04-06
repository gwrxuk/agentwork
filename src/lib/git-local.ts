import { execFile, exec } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);
const execAsync = promisify(exec);

const WORKSPACE = process.env.WORKSPACE_DIR || "/workspace";

function repoDir(repoUrl: string): string {
  const name = repoUrl.replace(/\.git$/, "").replace(/\/$/, "").split("/").pop()!;
  return path.join(WORKSPACE, name);
}

export async function cloneRepo(repoUrl: string): Promise<string> {
  const dir = repoDir(repoUrl);
  const token = process.env.GITHUB_TOKEN;

  try {
    await execFileAsync("test", ["-d", `${dir}/.git`]);
    await execFileAsync("git", ["pull"], { cwd: dir });
    return dir;
  } catch {
    // not cloned yet
  }

  let cloneUrl = repoUrl;
  if (token && repoUrl.includes("github.com")) {
    const url = new URL(repoUrl);
    cloneUrl = `https://${token}@${url.host}${url.pathname}`;
  }

  await execFileAsync("git", ["clone", cloneUrl, dir]);
  return dir;
}

export async function getDefaultBranch(repoPath: string): Promise<string> {
  const { stdout } = await execFileAsync(
    "git",
    ["symbolic-ref", "refs/remotes/origin/HEAD", "--short"],
    { cwd: repoPath },
  );
  return stdout.trim().replace("origin/", "");
}

export async function checkoutBranch(
  repoPath: string,
  branch: string,
): Promise<void> {
  try {
    await execFileAsync("git", ["checkout", branch], { cwd: repoPath });
  } catch {
    await execFileAsync("git", ["checkout", "-b", branch], { cwd: repoPath });
  }
}

export async function commitAll(
  repoPath: string,
  message: string,
): Promise<void> {
  await execFileAsync("git", ["add", "-A"], { cwd: repoPath });
  try {
    await execFileAsync("git", ["commit", "-m", message], { cwd: repoPath });
  } catch {
    // nothing to commit
  }
}

export async function pushBranch(
  repoPath: string,
  branch: string,
): Promise<void> {
  await execFileAsync(
    "git",
    ["push", "--set-upstream", "origin", branch],
    { cwd: repoPath },
  );
}

export async function getFileTree(repoPath: string): Promise<string[]> {
  const { stdout } = await execFileAsync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    { cwd: repoPath },
  );
  return stdout
    .trim()
    .split("\n")
    .filter(Boolean)
    .filter((f) => !f.startsWith(".git/"));
}

export async function runShell(
  cwd: string,
  cmd: string,
  timeoutMs = 300_000,
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execAsync(cmd, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { code: 0, stdout, stderr };
  } catch (err: unknown) {
    const e = err as { code?: number; stdout?: string; stderr?: string };
    return {
      code: e.code ?? 1,
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? "",
    };
  }
}
