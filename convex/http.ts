import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";

const http = httpRouter();

http.route({
  path: "/webhooks/n8n-callback",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const expectedSecret = process.env.N8N_WEBHOOK_SECRET;
    const providedSecret = request.headers.get("x-webhook-secret");

    if (!expectedSecret || providedSecret !== expectedSecret) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    let body: {
      loanId?: string;
      idempotencyKey?: string;
      type?: string;
      message?: string;
    };

    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (!body.loanId || !body.idempotencyKey || !body.type || !body.message) {
      return new Response(
        JSON.stringify({
          error: "Missing required fields: loanId, idempotencyKey, type, message",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const result = await ctx.runMutation(internal.automation.recordCallback, {
      loanId: body.loanId as Id<"loans">,
      idempotencyKey: body.idempotencyKey,
      type: body.type,
      message: body.message,
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
