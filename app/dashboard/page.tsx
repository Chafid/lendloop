"use client";

import { useState } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Doc, Id } from "@/convex/_generated/dataModel";

const CATEGORIES = [
  "Power Tools",
  "Hand Tools",
  "Garden & Outdoor",
  "Ladders & Painting",
  "Automotive",
  "Other",
];

const CONDITIONS = ["Like New", "Good", "Fair"];

type TabKey = "my-tools" | "incoming" | "borrowing" | "admin";

function StatusBadge({
  status,
  isOverdue,
}: {
  status: string;
  isOverdue?: boolean;
}) {
  if (isOverdue) {
    return (
      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
        OVERDUE
      </span>
    );
  }
  const styles: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-800",
    declined: "bg-slate-200 text-slate-700",
    returned: "bg-sky-100 text-sky-800",
  };
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
        styles[status] ?? "bg-slate-100 text-slate-700"
      }`}
    >
      {status}
    </span>
  );
}

function AdminModerationTab() {
  const users = useQuery(api.users.listAll);
  const adminData = useQuery(api.loans.listAllAdmin);
  const publicTools = useQuery(api.tools.listPublic);
  const toggleTrustedLender = useMutation(api.users.toggleTrustedLender);
  const removeTool = useMutation(api.tools.remove);
  const markReturned = useMutation(api.loans.markReturned);
  const triggerOverdueSweep = useMutation(api.automation.triggerOverdueSweep);
  const [sweepNotice, setSweepNotice] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Member Directory & Trusted Lender Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          Member Directory & Trusted Lender Badges
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Verify reliable neighbors so their tools display the Trusted Lender
          badge on the public board.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">Member</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Trusted Status</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users?.map((u) => (
                <tr key={u._id}>
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {u.name}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        u.role === "admin"
                          ? "bg-purple-100 text-purple-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    {u.isTrustedLender ? (
                      <span className="font-medium text-sky-700">Verified</span>
                    ) : (
                      <span className="text-slate-400">Standard</span>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        try {
                          await toggleTrustedLender({ userId: u._id });
                        } catch (e: unknown) {
                          setError(
                            e instanceof Error ? e.message : "Action failed"
                          );
                        }
                      }}
                      className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {u.isTrustedLender ? "Revoke Badge" : "Grant Trusted"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Platform-Wide Tool Moderation */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          All Listed Tools (Moderation)
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">Tool</th>
                <th className="py-2.5 pr-4">Owner</th>
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {publicTools?.map((tool) => (
                <tr key={tool._id}>
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {tool.name}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{tool.ownerName}</td>
                  <td className="py-3 pr-4 text-slate-600">{tool.category}</td>
                  <td className="py-3 pr-4">
                    {tool.isAvailable ? "Available" : "On Loan"}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        try {
                          await removeTool({ toolId: tool._id });
                        } catch (e: unknown) {
                          setError(
                            e instanceof Error ? e.message : "Delete failed"
                          );
                        }
                      }}
                      className="rounded-md bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Remove Listing
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Platform-Wide Loans & Automation Logs */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          Platform-Wide Loans & Automation Audit Log
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">Tool</th>
                <th className="py-2.5 pr-4">Lender → Borrower</th>
                <th className="py-2.5 pr-4">Dates</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Admin Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adminData?.loans.map((loan) => {
                const today = new Date().toISOString().slice(0, 10);
                const isOverdue =
                  loan.status === "approved" && loan.endDate < today;
                return (
                  <tr key={loan._id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {loan.toolName}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {loan.lenderName} → {loan.borrowerName}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {loan.startDate} to {loan.endDate}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={loan.status} isOverdue={isOverdue} />
                    </td>
                    <td className="py-3 text-right">
                      {loan.status === "approved" && (
                        <button
                          type="button"
                          onClick={async () => {
                            setError(null);
                            try {
                              await markReturned({ loanId: loan._id });
                            } catch (e: unknown) {
                              setError(
                                e instanceof Error
                                  ? e.message
                                  : "Override failed"
                              );
                            }
                          }}
                          className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Force Return
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Recent n8n Automation Logs ({adminData?.logs.length ?? 0})
            </h3>
            <button
              type="button"
              onClick={async () => {
                setError(null);
                setSweepNotice(null);
                try {
                  await triggerOverdueSweep({});
                  setSweepNotice("Overdue sweep scheduled! Check Mailpit (port 8025) and the audit log below.");
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Sweep failed");
                }
              }}
              className="rounded-md bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-800"
            >
              Run Overdue Reminder Sweep Now
            </button>
          </div>
          {sweepNotice && (
            <p className="mt-2 text-xs font-medium text-emerald-700">{sweepNotice}</p>
          )}
          {adminData?.logs.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">
              No automation callbacks recorded yet (wired in Phase 3).
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
              {adminData?.logs.map((log) => (
                <li
                  key={log._id}
                  className="rounded bg-slate-50 px-3 py-1.5 font-mono"
                >
                  [{new Date(log.createdAt).toLocaleString()}] {log.type}:{" "}
                  {log.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function DashboardContent({ me }: { me: Doc<"users"> }) {
  const [activeTab, setActiveTab] = useState<TabKey>("my-tools");

  const myTools = useQuery(api.tools.listMine);
  const incoming = useQuery(api.loans.incomingRequests);
  const borrowing = useQuery(api.loans.myBorrowing);

  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const respondToRequest = useMutation(api.loans.respondToRequest);
  const markReturned = useMutation(api.loans.markReturned);

  const [name, setName] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [description, setDescription] = useState("");
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const pendingIncomingCount =
    incoming?.filter((l) => l.status === "pending").length ?? 0;

  async function handleCreateTool(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await createTool({ name, category, condition, description });
      setName("");
      setDescription("");
      setBanner({
        type: "success",
        text: "Tool listed on the public neighborhood board!",
      });
    } catch (err: unknown) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not add tool.",
      });
    }
  }

  async function handleToggleAvailability(tool: Doc<"tools">) {
    setBanner(null);
    try {
      await updateTool({
        toolId: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        isAvailable: !tool.isAvailable,
      });
    } catch (err: unknown) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update tool.",
      });
    }
  }

  async function handleDeleteTool(toolId: Id<"tools">) {
    setBanner(null);
    try {
      await removeTool({ toolId });
      setBanner({ type: "success", text: "Tool removed." });
    } catch (err: unknown) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not delete tool.",
      });
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-bold text-slate-900"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
                LL
              </span>
              LendLoop
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-sm font-medium text-slate-600">
              Dashboard
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                me.role === "admin"
                  ? "bg-purple-100 text-purple-800"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {me.role}
            </span>
            {me.isTrustedLender && (
              <span className="hidden rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800 sm:inline-block">
                Trusted Lender
              </span>
            )}
            <Link
              href="/"
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Browse Board
            </Link>
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back, {me.name}
          </h1>
          <p className="text-sm text-slate-600">
            Manage your listed tools, respond to neighbor borrow requests, and
            track active returns.
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("my-tools")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "my-tools"
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            My Tools ({myTools?.length ?? 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("incoming")}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "incoming"
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span>Incoming Requests</span>
            {pendingIncomingCount > 0 && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">
                {pendingIncomingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("borrowing")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "borrowing"
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            My Borrowings ({borrowing?.length ?? 0})
          </button>

          {me.role === "admin" && (
            <button
              type="button"
              onClick={() => setActiveTab("admin")}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeTab === "admin"
                  ? "bg-purple-700 text-white"
                  : "bg-purple-50 text-purple-800 hover:bg-purple-100"
              }`}
            >
              Admin Moderation
            </button>
          )}
        </div>

        {banner && (
          <div
            className={`mb-6 flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="ml-4 font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: MY TOOLS */}
        {activeTab === "my-tools" && (
          <div className="grid gap-8 lg:grid-cols-3">
            <form
              onSubmit={handleCreateTool}
              className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2 className="text-lg font-semibold text-slate-900">
                List a New Tool
              </h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Tool Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Pressure Washer 1800 PSI"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600">
                      Condition
                    </label>
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                    >
                      {CONDITIONS.map((cond) => (
                        <option key={cond} value={cond}>
                          {cond}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Notes & Included Accessories
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Battery specs, blades included, or pickup notes..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Publish Tool
                </button>
              </div>
            </form>

            <div className="space-y-4 lg:col-span-2">
              {myTools === undefined ? (
                <p className="text-sm text-slate-500">Loading your tools...</p>
              ) : myTools.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  You have not listed any tools yet. Add your first tool on the
                  left.
                </div>
              ) : (
                myTools.map((tool) => (
                  <div
                    key={tool._id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-slate-900">
                          {tool.name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            tool.isAvailable
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {tool.isAvailable ? "Available" : "Unavailable / Loaned"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {tool.category} · Condition: {tool.condition}
                      </p>
                      {tool.description && (
                        <p className="mt-2 text-sm text-slate-600">
                          {tool.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(tool)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {tool.isAvailable ? "Mark Unavailable" : "Mark Available"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTool(tool._id)}
                        className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: INCOMING REQUESTS */}
        {activeTab === "incoming" && (
          <div className="space-y-4">
            {incoming === undefined ? (
              <p className="text-sm text-slate-500">Loading requests...</p>
            ) : incoming.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                No borrow requests received yet.
              </div>
            ) : (
              incoming.map((loan) => {
                const isOverdue =
                  loan.status === "approved" && loan.endDate < today;
                return (
                  <div
                    key={loan._id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-semibold text-slate-900">
                          {loan.toolName}
                        </h3>
                        <StatusBadge
                          status={loan.status}
                          isOverdue={isOverdue}
                        />
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        Requested by{" "}
                        <span className="font-medium text-slate-900">
                          {loan.borrowerName}
                        </span>{" "}
                        ({loan.borrowerEmail})
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Loan window: <strong>{loan.startDate}</strong> to{" "}
                        <strong>{loan.endDate}</strong>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {loan.status === "pending" && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              setBanner(null);
                              try {
                                await respondToRequest({
                                  loanId: loan._id,
                                  decision: "approved",
                                });
                                setBanner({
                                  type: "success",
                                  text: "Request approved and tool marked on loan.",
                                });
                              } catch (err: unknown) {
                                setBanner({
                                  type: "error",
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : "Approval failed.",
                                });
                              }
                            }}
                            className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setBanner(null);
                              try {
                                await respondToRequest({
                                  loanId: loan._id,
                                  decision: "declined",
                                });
                              } catch (err: unknown) {
                                setBanner({
                                  type: "error",
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : "Decline failed.",
                                });
                              }
                            }}
                            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Decline
                          </button>
                        </>
                      )}

                      {loan.status === "approved" && (
                        <button
                          type="button"
                          onClick={async () => {
                            setBanner(null);
                            try {
                              await markReturned({ loanId: loan._id });
                              setBanner({
                                type: "success",
                                text: "Tool marked returned and relisted as available.",
                              });
                            } catch (err: unknown) {
                              setBanner({
                                type: "error",
                                text:
                                  err instanceof Error
                                    ? err.message
                                    : "Return failed.",
                              });
                            }
                          }}
                          className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          Mark Returned
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: MY BORROWINGS */}
        {activeTab === "borrowing" && (
          <div className="space-y-4">
            {borrowing === undefined ? (
              <p className="text-sm text-slate-500">Loading your loans...</p>
            ) : borrowing.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                You haven&apos;t requested any tools yet. Browse the{" "}
                <Link href="/" className="font-semibold text-emerald-600 underline">
                  neighborhood board
                </Link>{" "}
                to borrow one.
              </div>
            ) : (
              borrowing.map((loan) => {
                const isOverdue =
                  loan.status === "approved" && loan.endDate < today;
                return (
                  <div
                    key={loan._id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-semibold text-slate-900">
                          {loan.toolName}
                        </h3>
                        <StatusBadge
                          status={loan.status}
                          isOverdue={isOverdue}
                        />
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        Owner: {loan.lenderName} ({loan.lenderEmail})
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Dates: <strong>{loan.startDate}</strong> to{" "}
                        <strong>{loan.endDate}</strong>
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 4: ADMIN MODERATION */}
        {activeTab === "admin" && me.role === "admin" && <AdminModerationTab />}
      </main>
    </div>
  );
}

export default function DashboardPage() {
  const me = useQuery(api.users.me);

  if (me === undefined) {
    return (
      <main className="flex min-h-screen items-center justify-center p-8 text-sm text-slate-500">
        Loading your neighborhood workspace...
      </main>
    );
  }

  if (me === null) {
    return (
      <main className="flex min-h-screen items-center justify-center p-8 text-sm text-slate-500">
        Syncing your neighbor profile...
      </main>
    );
  }

  return <DashboardContent me={me} />;
}
