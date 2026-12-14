"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth, UserButton } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const CATEGORIES = [
  "All",
  "Power Tools",
  "Hand Tools",
  "Garden & Outdoor",
  "Ladders & Painting",
  "Automotive",
  "Other",
];

export default function HomePage() {
  const { isLoaded, isSignedIn } = useAuth();
  const tools = useQuery(api.tools.listPublic);
  const me = useQuery(api.users.me);
  const requestBorrow = useMutation(api.loans.requestBorrow);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [availableOnly, setAvailableOnly] = useState(false);

  const [borrowingToolId, setBorrowingToolId] = useState<Id<"tools"> | null>(
    null
  );
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const filteredTools = useMemo(() => {
    if (!tools) return [];
    return tools.filter((tool) => {
      if (selectedCategory !== "All" && tool.category !== selectedCategory) {
        return false;
      }
      if (availableOnly && !tool.isAvailable) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          tool.name.toLowerCase().includes(q) ||
          tool.description.toLowerCase().includes(q) ||
          tool.ownerName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tools, selectedCategory, availableOnly, search]);

  async function handleBorrowSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!borrowingToolId) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      await requestBorrow({
        toolId: borrowingToolId,
        startDate,
        endDate,
      });
      setFeedback({
        type: "success",
        text: "Borrow request sent! Track approval status in your Dashboard.",
      });
      setBorrowingToolId(null);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Could not submit borrow request.";
      setFeedback({ type: "error", text: message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 font-bold text-white">
              LL
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                LendLoop
              </span>
              <span className="ml-2 hidden rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 sm:inline-block">
                Neighborhood Tool Board
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-3">
            {isLoaded && !isSignedIn && (
              <>
                <Link
                  href="/sign-in"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  href="/sign-up"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                >
                  Join Neighborhood
                </Link>
              </>
            )}

            {isLoaded && isSignedIn && (
              <>
                <Link
                  href="/dashboard"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
                >
                  My Dashboard
                </Link>
                <UserButton />
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Borrow what you need. Lend what sits in your garage.
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
            Browse tools shared by verified neighbors, request pickup dates in
            seconds, and coordinate returns without buying single-use gear.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search drills, ladders, trimmers, or neighbor names..."
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:max-w-md"
            />
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Available now only
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  selectedCategory === category
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </section>

        {feedback && (
          <div
            className={`mb-6 flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-4 font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {tools === undefined ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white p-6"
              />
            ))}
          </div>
        ) : filteredTools.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-base font-medium text-slate-800">
              No tools match your current filter.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Clear your search filter or list a tool from your dashboard.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTools.map((tool) => {
              const isOwnTool = me?._id === tool.ownerId;
              const isSelectedForBorrow = borrowingToolId === tool._id;

              return (
                <article
                  key={tool._id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {tool.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          tool.isAvailable
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {tool.isAvailable ? "Available" : "On Loan"}
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-semibold text-slate-900">
                      {tool.name}
                    </h2>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      Condition: {tool.condition}
                    </p>
                    <p className="mt-3 line-clamp-3 text-sm text-slate-600">
                      {tool.description || "No additional notes provided."}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-medium text-slate-800">
                        {tool.ownerName}
                      </span>
                      {tool.ownerIsTrustedLender && (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
                          Trusted Lender
                        </span>
                      )}
                    </div>

                    {isSelectedForBorrow ? (
                      <form
                        onSubmit={handleBorrowSubmit}
                        className="mt-3 space-y-2.5 rounded-lg bg-slate-50 p-3"
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-xs font-medium text-slate-700">
                            Start
                            <input
                              type="date"
                              required
                              value={startDate}
                              onChange={(e) => setStartDate(e.target.value)}
                              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                            />
                          </label>
                          <label className="block text-xs font-medium text-slate-700">
                            Return By
                            <input
                              type="date"
                              required
                              value={endDate}
                              onChange={(e) => setEndDate(e.target.value)}
                              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                            />
                          </label>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={submitting}
                            className="flex-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {submitting ? "Sending..." : "Confirm Request"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setBorrowingToolId(null)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="mt-3">
                        {!isSignedIn ? (
                          <Link
                            href="/sign-in"
                            className="block w-full rounded-lg border border-slate-300 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Sign in to borrow
                          </Link>
                        ) : isOwnTool ? (
                          <span className="block w-full rounded-lg bg-slate-100 py-2 text-center text-xs font-medium text-slate-500">
                            Listed by you
                          </span>
                        ) : tool.isAvailable ? (
                          <button
                            type="button"
                            onClick={() => {
                              setFeedback(null);
                              setBorrowingToolId(tool._id);
                            }}
                            className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Request to Borrow
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="w-full cursor-not-allowed rounded-lg bg-slate-100 py-2 text-xs font-medium text-slate-400"
                          >
                            Currently Borrowed
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
