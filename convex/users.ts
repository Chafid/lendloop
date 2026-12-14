import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { getCurrentUser, requireAdmin } from "./lib/auth";

export const upsertCurrent = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError("Unauthenticated");
    }

    const email = (identity.email ?? "").trim().toLowerCase();
    const name =
      identity.name ??
      identity.nickname ??
      (email ? email.split("@")[0] : "Neighbor");

    const existingByClerkId = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (existingByClerkId) {
      if (email && existingByClerkId.email.toLowerCase() !== email) {
        const allUsers = await ctx.db.query("users").collect();
        const emailTaken = allUsers.some(
          (u) =>
            u._id !== existingByClerkId._id &&
            u.email.toLowerCase() === email
        );
        if (emailTaken) {
          throw new ConvexError(
            "DUPLICATE_EMAIL: An account with this email address is already registered."
          );
        }
      }

      if (existingByClerkId.name !== name || existingByClerkId.email !== email) {
        await ctx.db.patch(existingByClerkId._id, { name, email });
      }
      return existingByClerkId._id;
    }

    if (email) {
      const existingByEmail = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", email))
        .first();

      const allUsers = existingByEmail
        ? [existingByEmail]
        : await ctx.db.query("users").collect();

      const duplicate = allUsers.find(
        (u) => u.email.toLowerCase() === email
      );

      if (duplicate) {
        throw new ConvexError(
          "DUPLICATE_EMAIL: An account with this email address is already registered."
        );
      }
    }

    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      email,
      name,
      role: "user",
      isTrustedLender: false,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    return await getCurrentUser(ctx);
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db.query("users").collect();
  },
});

export const toggleTrustedLender = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    await ctx.db.patch(args.userId, {
      isTrustedLender: !target.isTrustedLender,
    });
  },
});

export const promoteByEmail = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const users = await ctx.db.query("users").collect();
    const match = users.find(
      (u) => u.email.toLowerCase() === args.email.toLowerCase()
    );
    if (!match) {
      throw new ConvexError(`No user found with email ${args.email}`);
    }
    await ctx.db.patch(match._id, { role: "admin" });
    return { promoted: match.email, role: "admin" };
  },
});

export const cleanupDuplicateEmails = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    const seen = new Set<string>();
    let removed = 0;

    for (const user of users) {
      const normalized = user.email.trim().toLowerCase();
      if (!normalized) continue;
      if (seen.has(normalized)) {
        await ctx.db.delete(user._id);
        removed += 1;
      } else {
        seen.add(normalized);
      }
    }

    return { removed };
  },
});
