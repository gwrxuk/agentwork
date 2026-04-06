import { NextRequest } from "next/server";
import { runTask } from "@/lib/orchestrator";
import type { TaskRequest } from "@/lib/types";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const body = (await req.json()) as TaskRequest;

  if (!body.repoUrl || !body.taskDescription) {
    return Response.json(
      { error: "repoUrl and taskDescription are required" },
      { status: 400 },
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const log = (message: string) => {
        const payload = JSON.stringify({ type: "log", message }) + "\n";
        controller.enqueue(encoder.encode(`data: ${payload}\n`));
      };

      try {
        const result = await runTask(body, log);

        const done = JSON.stringify({
          type: "done",
          status: result.status,
          prUrl: result.prUrl,
        });
        controller.enqueue(encoder.encode(`data: ${done}\n\n`));
      } catch (err) {
        const errMsg = JSON.stringify({
          type: "error",
          message: err instanceof Error ? err.message : "Unknown error",
        });
        controller.enqueue(encoder.encode(`data: ${errMsg}\n\n`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
