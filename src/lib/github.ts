import { Octokit } from "@octokit/rest";

let _octokit: Octokit | null = null;

function octokit(): Octokit {
  if (!_octokit) {
    _octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
  }
  return _octokit;
}

export function parseRepoUrl(url: string): { owner: string; repo: string } {
  const cleaned = url.replace(/\.git$/, "").replace(/\/$/, "");
  const parts = cleaned.split("/");
  return { owner: parts[parts.length - 2], repo: parts[parts.length - 1] };
}

export async function getDefaultBranch(
  owner: string,
  repo: string,
): Promise<string> {
  const { data } = await octokit().repos.get({ owner, repo });
  return data.default_branch;
}

export async function getFileTree(
  owner: string,
  repo: string,
  branch: string,
): Promise<string[]> {
  const { data } = await octokit().git.getTree({
    owner,
    repo,
    tree_sha: branch,
    recursive: "1",
  });
  return data.tree
    .filter((item) => item.type === "blob")
    .map((item) => item.path!);
}

export async function getFileContent(
  owner: string,
  repo: string,
  path: string,
  ref: string,
): Promise<string | null> {
  try {
    const { data } = await octokit().repos.getContent({
      owner,
      repo,
      path,
      ref,
    });
    if ("content" in data && data.encoding === "base64") {
      return Buffer.from(data.content, "base64").toString("utf-8");
    }
    return null;
  } catch {
    return null;
  }
}

export async function createBranch(
  owner: string,
  repo: string,
  branchName: string,
  fromBranch: string,
): Promise<void> {
  const { data: ref } = await octokit().git.getRef({
    owner,
    repo,
    ref: `heads/${fromBranch}`,
  });
  try {
    await octokit().git.createRef({
      owner,
      repo,
      ref: `refs/heads/${branchName}`,
      sha: ref.object.sha,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("Reference already exists")) throw err;
  }
}

export async function commitFiles(
  owner: string,
  repo: string,
  branch: string,
  files: { path: string; content: string }[],
  message: string,
): Promise<string> {
  const ok = octokit();

  const { data: refData } = await ok.git.getRef({
    owner,
    repo,
    ref: `heads/${branch}`,
  });
  const parentSha = refData.object.sha;

  const { data: commitData } = await ok.git.getCommit({
    owner,
    repo,
    commit_sha: parentSha,
  });
  const baseTreeSha = commitData.tree.sha;

  const tree = await Promise.all(
    files.map(async (f) => {
      const { data: blob } = await ok.git.createBlob({
        owner,
        repo,
        content: Buffer.from(f.content).toString("base64"),
        encoding: "base64",
      });
      return {
        path: f.path,
        mode: "100644" as const,
        type: "blob" as const,
        sha: blob.sha,
      };
    }),
  );

  const { data: newTree } = await ok.git.createTree({
    owner,
    repo,
    base_tree: baseTreeSha,
    tree,
  });

  const { data: newCommit } = await ok.git.createCommit({
    owner,
    repo,
    message,
    tree: newTree.sha,
    parents: [parentSha],
  });

  await ok.git.updateRef({
    owner,
    repo,
    ref: `heads/${branch}`,
    sha: newCommit.sha,
  });

  return newCommit.sha;
}

export async function deleteFiles(
  owner: string,
  repo: string,
  branch: string,
  paths: string[],
  message: string,
): Promise<void> {
  const ok = octokit();
  for (const path of paths) {
    try {
      const { data } = await ok.repos.getContent({ owner, repo, path, ref: branch });
      if ("sha" in data) {
        await ok.repos.deleteFile({
          owner,
          repo,
          path,
          message,
          sha: data.sha,
          branch,
        });
      }
    } catch {
      // file doesn't exist, skip
    }
  }
}

export async function createPullRequest(
  owner: string,
  repo: string,
  head: string,
  base: string,
  title: string,
  body: string,
): Promise<string> {
  const { data } = await octokit().pulls.create({
    owner,
    repo,
    title,
    body,
    head,
    base,
  });
  return data.html_url;
}
