import { ConvexError } from "convex/values";
import { internalMutation } from "./_generated/server";

export const seedDemoData = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existingTools = await ctx.db.query("tools").take(1);
    if (existingTools.length > 0) {
      return { status: "skipped", reason: "Tools already exist in database." };
    }

    const users = await ctx.db.query("users").collect();
    const adminUser = users.find((u) => u.role === "admin") ?? users[0];

    if (!adminUser) {
      throw new ConvexError(
        "No user found. Sign in to the app once before running seedDemoData."
      );
    }

    let neighborUser = users.find((u) => u._id !== adminUser._id);
    if (!neighborUser) {
      const neighborId = await ctx.db.insert("users", {
        clerkId: "seed_neighbor_clerk_id",
        email: "neighbor+clerk_test@example.com",
        name: "Budi Santoso (Neighbor)",
        role: "user",
        isTrustedLender: true,
      });
      neighborUser = (await ctx.db.get(neighborId))!;
    }

    const drillId = await ctx.db.insert("tools", {
      ownerId: adminUser._id,
      name: "Bosch 18V Cordless Impact Drill",
      category: "Power Tools",
      condition: "Like New",
      description:
        "Includes two 2.0Ah lithium batteries, fast charger, and masonry/wood bit set.",
      isAvailable: true,
    });

    const mowerId = await ctx.db.insert("tools", {
      ownerId: neighborUser._id,
      name: "Electric Hedge Trimmer (60cm Blade)",
      category: "Garden & Outdoor",
      condition: "Good",
      description:
        "Lightweight corded hedge trimmer with 15m outdoor extension reel included.",
      isAvailable: true,
    });

    const ladderId = await ctx.db.insert("tools", {
      ownerId: neighborUser._id,
      name: "Aluminum Telescopic Extension Ladder (3.8m)",
      category: "Ladders & Painting",
      condition: "Like New",
      description:
        "Compact folding telescopic ladder rated up to 150kg. Fits in a hatchback trunk.",
      isAvailable: false,
    });

    await ctx.db.insert("tools", {
      ownerId: adminUser._id,
      name: "Socket & Torque Wrench Set (46-Piece)",
      category: "Automotive",
      condition: "Good",
      description:
        "Metric 1/4-inch and 1/2-inch drive sockets with click-type torque wrench.",
      isAvailable: true,
    });

    await ctx.db.insert("tools", {
      ownerId: neighborUser._id,
      name: "Stud Finder & Laser Level Kit",
      category: "Hand Tools",
      condition: "Like New",
      description:
        "Self-leveling cross-line green laser with magnetic wall mount and stud detector.",
      isAvailable: true,
    });

    // Pending borrow request from neighbor on admin's drill
    await ctx.db.insert("loans", {
      toolId: drillId,
      lenderId: adminUser._id,
      borrowerId: neighborUser._id,
      startDate: "2026-12-12",
      endDate: "2026-12-15",
      status: "pending",
    });

    // Overdue approved loan (admin borrowing neighbor's ladder) for Phase 3 cron testing
    await ctx.db.insert("loans", {
      toolId: ladderId,
      lenderId: neighborUser._id,
      borrowerId: adminUser._id,
      startDate: "2026-11-28",
      endDate: "2026-12-03",
      status: "approved",
    });

    return {
      status: "seeded",
      toolsCreated: 5,
      loansCreated: 2,
      secondaryNeighbor: neighborUser.email,
      sampleAvailableToolId: mowerId,
    };
  },
});
