import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireOwnerOrAdmin, requireUser } from "./lib/auth";

export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").collect();
    return await Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          ...tool,
          ownerName: owner?.name ?? "Neighbor",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
        };
      })
    );
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = args.name.trim();
    const description = args.description.trim();

    if (!name) {
      throw new ConvexError("Tool name is required.");
    }

    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      isAvailable: true,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
    isAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    await requireOwnerOrAdmin(ctx, tool.ownerId);

    if (args.isAvailable && !tool.isAvailable) {
      const toolLoans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
        .collect();
      if (toolLoans.some((loan) => loan.status === "approved")) {
        throw new ConvexError(
          "Cannot mark this tool available while an approved loan is active. Mark the loan returned first."
        );
      }
    }

    const name = args.name.trim();
    if (!name) {
      throw new ConvexError("Tool name is required.");
    }

    await ctx.db.patch(args.toolId, {
      name,
      category: args.category,
      condition: args.condition,
      description: args.description.trim(),
      isAvailable: args.isAvailable,
    });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    await requireOwnerOrAdmin(ctx, tool.ownerId);

    const toolLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();

    if (toolLoans.some((loan) => loan.status === "approved")) {
      throw new ConvexError(
        "Cannot delete a tool that is currently out on an approved loan."
      );
    }

    for (const loan of toolLoans) {
      if (loan.status === "pending") {
        await ctx.db.patch(loan._id, { status: "declined" });
      }
    }

    await ctx.db.delete(args.toolId);
  },
});
