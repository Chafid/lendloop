import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "check-overdue-loans",
  { hourUTC: 1, minuteUTC: 0 },
  internal.automation.checkOverdueLoans
);

export default crons;
