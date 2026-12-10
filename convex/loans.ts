import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireOwnerOrAdmin, requireUser } from "./lib/auth";

export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);

    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    if (!tool.isAvailable) {
      throw new ConvexError("This tool is currently unavailable.");
    }
    if (tool.ownerId === borrower._id) {
      throw new ConvexError("You cannot request to borrow your own tool.");
    }
    if (!args.startDate || !args.endDate || args.startDate > args.endDate) {
      throw new ConvexError("End date must be on or after the start date.");
    }

    const existingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();

    const hasOpenRequest = existingLoans.some(
      (loan) =>
        loan.borrowerId === borrower._id &&
        (loan.status === "pending" || loan.status === "approved")
    );
    if (hasOpenRequest) {
      throw new ConvexError(
        "You already have a pending or active borrow request for this tool."
      );
    }

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      lenderId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
    });

    // Phase 3 hook: schedule n8n borrow-request webhook notification here
    return loanId;
  },
});

export const respondToRequest = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan request not found.");
    }
    await requireOwnerOrAdmin(ctx, loan.lenderId);

    if (loan.status !== "pending") {
      throw new ConvexError("Only pending requests can be approved or declined.");
    }

    if (args.decision === "declined") {
      await ctx.db.patch(loan._id, { status: "declined" });
      return;
    }

    const tool = await ctx.db.get(loan.toolId);
    if (!tool || !tool.isAvailable) {
      throw new ConvexError("This tool is no longer available to approve.");
    }

    await ctx.db.patch(loan._id, { status: "approved" });
    await ctx.db.patch(tool._id, { isAvailable: false });

    // Automatically decline competing pending requests for the same tool
    const competingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();

    for (const other of competingLoans) {
      if (other._id !== loan._id && other.status === "pending") {
        await ctx.db.patch(other._id, { status: "declined" });
      }
    }
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan record not found.");
    }
    await requireOwnerOrAdmin(ctx, loan.lenderId);

    if (loan.status !== "approved") {
      throw new ConvexError("Only active approved loans can be marked returned.");
    }

    await ctx.db.patch(loan._id, { status: "returned" });

    const tool = await ctx.db.get(loan.toolId);
    if (tool) {
      await ctx.db.patch(tool._id, { isAvailable: true });
    }
  },
});

export const myBorrowing = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .collect();

    return await Promise.all(
      loans.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const lender = await ctx.db.get(loan.lenderId);
        return {
          ...loan,
          toolName: tool?.name ?? "Removed Tool",
          toolCategory: tool?.category ?? "General",
          lenderName: lender?.name ?? "Neighbor",
          lenderEmail: lender?.email ?? "",
        };
      })
    );
  },
});

export const incomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
      .order("desc")
      .collect();

    return await Promise.all(
      loans.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const borrower = await ctx.db.get(loan.borrowerId);
        return {
          ...loan,
          toolName: tool?.name ?? "Removed Tool",
          borrowerName: borrower?.name ?? "Neighbor",
          borrowerEmail: borrower?.email ?? "",
        };
      })
    );
  },
});

export const listAllAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").collect();
    const logs = await ctx.db.query("automationLogs").order("desc").take(25);

    const enrichedLoans = await Promise.all(
      loans.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const lender = await ctx.db.get(loan.lenderId);
        const borrower = await ctx.db.get(loan.borrowerId);
        return {
          ...loan,
          toolName: tool?.name ?? "Removed Tool",
          lenderName: lender?.name ?? "Neighbor",
          borrowerName: borrower?.name ?? "Neighbor",
        };
      })
    );

    return { loans: enrichedLoans, logs };
  },
});
