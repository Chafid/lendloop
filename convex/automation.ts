import { ConvexError, v } from "convex/values";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { requireAdmin } from "./lib/auth";

interface NotificationPayload {
  loanId: Id<"loans">;
  status: string;
  startDate: string;
  endDate: string;
  toolName: string;
  lenderName: string;
  lenderEmail: string;
  borrowerName: string;
  borrowerEmail: string;
}

export const getLoanNotificationPayload = internalQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args): Promise<NotificationPayload | null> => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) return null;

    const [tool, lender, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.lenderId),
      ctx.db.get(loan.borrowerId),
    ]);

    if (!tool || !lender || !borrower) return null;

    return {
      loanId: loan._id,
      status: loan.status,
      startDate: loan.startDate,
      endDate: loan.endDate,
      toolName: tool.name,
      lenderName: lender.name,
      lenderEmail: lender.email,
      borrowerName: borrower.name,
      borrowerEmail: borrower.email,
    };
  },
});

export const getOverdueLoanIds = internalQuery({
  args: { today: v.string(), cutoffMs: v.number() },
  handler: async (ctx, args): Promise<Id<"loans">[]> => {
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    return approvedLoans
      .filter((loan) => {
        const isPastDue = loan.endDate < args.today;
        const notRemindedRecently =
          loan.lastReminderAt === undefined ||
          loan.lastReminderAt < args.cutoffMs;
        return isPastDue && notRemindedRecently;
      })
      .map((loan) => loan._id);
  },
});

export const recordCallback = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    type: v.string(),
    message: v.string(),
  },
  handler: async (
    ctx,
    args
  ): Promise<{ status: "recorded" | "duplicate_ignored" }> => {
    const existing = await ctx.db
      .query("automationLogs")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return { status: "duplicate_ignored" };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Referenced loan does not exist.");
    }

    await ctx.db.insert("automationLogs", {
      loanId: args.loanId,
      idempotencyKey: args.idempotencyKey,
      type: args.type,
      message: args.message,
      createdAt: Date.now(),
    });

    if (args.type === "overdue_reminder") {
      await ctx.db.patch(args.loanId, { lastReminderAt: Date.now() });
    }

    return { status: "recorded" };
  },
});

async function postToN8n(body: Record<string, unknown>): Promise<void> {
  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  const secret = process.env.N8N_WEBHOOK_SECRET;

  if (!webhookUrl || !secret) {
    console.warn(
      "Skipping n8n webhook: N8N_WEBHOOK_URL or N8N_WEBHOOK_SECRET not configured."
    );
    return;
  }

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": secret,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `n8n webhook failed (${response.status}): ${errorText.slice(0, 200)}`
    );
  }
}

export const notifyBorrowRequest = internalAction({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args): Promise<void> => {
    const payload = await ctx.runQuery(
      internal.automation.getLoanNotificationPayload,
      { loanId: args.loanId }
    );
    if (!payload) return;

    await postToN8n({
      event: "borrow_request",
      idempotencyKey: `borrow-request:${payload.loanId}`,
      loanId: payload.loanId,
      recipientEmail: payload.lenderEmail,
      recipientName: payload.lenderName,
      subject: `[LendLoop] Borrow request for ${payload.toolName}`,
      text: `Hi ${payload.lenderName},\n\n${payload.borrowerName} (${payload.borrowerEmail}) requested to borrow your "${payload.toolName}" from ${payload.startDate} to ${payload.endDate}.\n\nReview and approve or decline in your LendLoop Dashboard: http://localhost:3000/dashboard`,
    });
  },
});

export const checkOverdueLoans = internalAction({
  args: {},
  handler: async (ctx): Promise<{ processed: number }> => {
    const today = new Date().toISOString().slice(0, 10);
    const twentyFourHoursAgo = Date.now() - 24 * 60 * 60 * 1000;

    const overdueIds = await ctx.runQuery(
      internal.automation.getOverdueLoanIds,
      {
        today,
        cutoffMs: twentyFourHoursAgo,
      }
    );

    let processed = 0;
    for (const loanId of overdueIds) {
      const payload = await ctx.runQuery(
        internal.automation.getLoanNotificationPayload,
        { loanId }
      );
      if (!payload) continue;

      await postToN8n({
        event: "overdue_reminder",
        idempotencyKey: `overdue:${payload.loanId}:${today}`,
        loanId: payload.loanId,
        recipientEmail: payload.borrowerEmail,
        recipientName: payload.borrowerName,
        subject: `[LendLoop] Overdue tool return reminder: ${payload.toolName}`,
        text: `Hi ${payload.borrowerName},\n\nYour loan of "${payload.toolName}" from ${payload.lenderName} (${payload.lenderEmail}) was due back on ${payload.endDate}.\n\nPlease coordinate returning the tool as soon as possible.`,
      });
      processed += 1;
    }

    return { processed };
  },
});

export const triggerOverdueSweep = mutation({
  args: {},
  handler: async (ctx): Promise<{ scheduled: boolean }> => {
    await requireAdmin(ctx);
    await ctx.scheduler.runAfter(0, internal.automation.checkOverdueLoans, {});
    return { scheduled: true };
  },
});
