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
