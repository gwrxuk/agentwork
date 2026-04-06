# AgentWork

Multi-agent coding pipeline that takes a Git repo URL and a task description, then autonomously plans, codes, tests, reviews, and creates a PR — deployable to **Vercel**.

## Architecture

```
User → [Next.js UI] → Streaming API Route (/api/run)
                              │
                              ├─→ Planner Agent   (read repo via GitHub API, create plan)
                              ├─→ Coder Agent     (generate code changes via LLM)
                              ├─→ Tester Agent    (LLM-based static analysis)
                              └─→ Reviewer Agent  (approve or reject vs task)
                                     │
                              ┌──────┘
                              │ if rejected/failed → loop back to Planner
                              │ if approved → commit via GitHub API → create PR
```

**Feedback loop**: if the tester finds issues or the reviewer rejects, the planner re-analyzes with failure context and tries again (up to `MAX_RETRIES`).

**No local filesystem needed** — all git operations go through the GitHub REST API (Octokit), so it runs perfectly on Vercel serverless.

## Quick Start

### Local Development

```bash
cp .env.example .env.local
# Edit .env.local — set OPENAI_API_KEY and GITHUB_TOKEN

npm install
npm run dev
# Open http://localhost:3000
```

### Deploy to Vercel

1. Push this repo to GitHub
2. Import in [vercel.com/new](https://vercel.com/new)
3. Add environment variables: `OPENAI_API_KEY`, `GITHUB_TOKEN`
4. Deploy

> **Note**: The streaming API route uses `maxDuration = 300` (5 min). This requires a Vercel Pro plan. On the Hobby plan, the function timeout is 60s which may not be enough for complex tasks.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `OPENAI_API_KEY` | Yes | — | OpenAI API key |
| `GITHUB_TOKEN` | Yes | — | GitHub PAT with `repo` scope |
| `LLM_MODEL` | No | `gpt-4o` | OpenAI model for all agents |
| `MAX_RETRIES` | No | `3` | Max plan→code→test→review iterations |

## How It Works

1. **Planner** reads the repo file tree via GitHub API and asks the LLM to produce a structured plan with per-file subtasks.
2. **Coder** fetches each file's content via GitHub API, sends it + the subtask to the LLM, and gets back complete new file content.
3. **Tester** performs LLM-based static analysis (syntax, logic, imports, edge cases) since there's no shell on Vercel. It also reads existing test files for context.
4. **Reviewer** examines all changes against the original task. If rejected, feedback loops to the Planner.
5. On approval, the orchestrator creates a branch, commits files via the GitHub API, and opens a PR.

## Tech Stack

- **Next.js 15** (App Router)
- **TypeScript**
- **Tailwind CSS**
- **OpenAI SDK** (GPT-4o)
- **Octokit** (GitHub REST API)
- **SSE streaming** for real-time logs
