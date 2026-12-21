import { useEffect, useState, useMemo } from "react";
import { useAuth } from "../../shared/context/AuthContext";
import { getAllTickets, getComments } from "../api/ticketApi";
import { useNavigate } from "react-router-dom";
import {
  Ticket,
  ClipboardList,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  MapPin,
  MessageSquare,
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  Clock,
} from "lucide-react";

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

const PRIORITY_STYLE = {
  CRITICAL: {
    bar: "bg-red-500",
    text: "text-red-600 dark:text-red-400",
    badge:
      "bg-red-50 text-red-600 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30",
  },
  HIGH: {
    bar: "bg-orange-500",
    text: "text-orange-600 dark:text-orange-400",
    badge:
      "bg-orange-50 text-orange-600 border-orange-200 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30",
  },
  MEDIUM: {
    bar: "bg-amber-400",
    text: "text-amber-600 dark:text-amber-400",
    badge:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  },
  LOW: {
    bar: "bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
    badge:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  },
};

const STATUS_LABEL = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  REJECTED: "Rejected",
};

function formatShortId(id) {
  if (!id) return "TKT";
  const str = String(id).replace(/-/g, "").toUpperCase();
  return `AST-${str.slice(0, 4)}`;
}

function timeAgo(date) {
  if (!date) return "recently";
  const diff = Math.floor((Date.now() - new Date(date)) / 60000);
  if (diff < 1) return "just now";
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
}

export default function TechnicianDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [unassignedOpen, setUnassignedOpen] = useState([]);
  const [recentComments, setRecentComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    getAllTickets()
      .then(async (res) => {
        if (!active) return;
        const all = Array.isArray(res.data) ? res.data : [];
        const mine = all.filter((t) => t.assignedTo === user.id);
        const openUnassigned = all.filter(
          (t) => t.status === "OPEN" && !t.assignedTo
        );
        setTickets(mine);
        setUnassignedOpen(openUnassigned);

        // Fetch comments for the most recent assigned tickets (non-blocking)
        const candidates = [...mine]
          .sort(
            (a, b) =>
              new Date(b.assignedAt || b.createdAt || 0) -
              new Date(a.assignedAt || a.createdAt || 0)
          )
          .slice(0, 5);

        const commentResults = await Promise.allSettled(
          candidates.map((t) =>
            getComments(t.id).then((cRes) =>
              (Array.isArray(cRes.data) ? cRes.data : []).map((c) => ({
                ...c,
                ticketCategory: t.category,
                ticketId: t.id,
              }))
            )
          )
        );

        if (!active) return;
        const flattened = commentResults
          .filter((r) => r.status === "fulfilled")
          .flatMap((r) => r.value);
        setRecentComments(flattened);
      })
      .catch(() => {
        if (!active) return;
        setTickets([]);
        setUnassignedOpen([]);
        setRecentComments([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  const assigned = tickets.filter((t) => t.status === "IN_PROGRESS");
  const resolved = tickets.filter(
    (t) => t.status === "RESOLVED" || t.status === "CLOSED"
  );
  const open = tickets.filter((t) => t.status === "OPEN");
  const critical = tickets.filter(
    (t) =>
      t.priority === "CRITICAL" &&
      t.status !== "RESOLVED" &&
      t.status !== "CLOSED"
  );

  const urgent = [...assigned, ...open]
    .sort(
      (a, b) =>
        (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9)
    )
    .slice(0, 4);

  const completionRate =
    tickets.length > 0
      ? Math.round((resolved.length / tickets.length) * 100)
      : 0;

  const resolvedThisWeek = useMemo(() => {
    const weekAgo = time.getTime() - 7 * 24 * 60 * 60 * 1000;
    return resolved.filter((t) => {
      const ts = t.resolvedAt || t.createdAt;
      return ts && new Date(ts).getTime() >= weekAgo;
    }).length;
  }, [resolved, time]);

  const activityFeed = useMemo(() => {
    const items = [];

    recentComments.forEach((c) => {
      items.push({
        id: `comment-${c.id}`,
        type: "comment",
        ticketId: c.ticketId,
        headline: (
          <>
            <span className="font-semibold text-gray-900 dark:text-white">
              {c.authorName || (c.userId === user?.id ? "You" : "Team member")}
            </span>{" "}
            commented on{" "}
            <span className="font-semibold text-gray-900 dark:text-white">
              {formatShortId(c.ticketId)}
            </span>
          </>
        ),
        detail: c.content ? `"${c.content}"` : c.ticketCategory,
        meta: c.ticketCategory || "Ticket comment",
        timestamp: c.updatedAt || c.createdAt,
      });
    });

    tickets.forEach((t) => {
      if (t.status === "RESOLVED" || t.status === "CLOSED") {
        items.push({
          id: `resolved-${t.id}`,
          type: "resolved",
          ticketId: t.id,
          headline: (
            <>
              <span className="font-semibold text-gray-900 dark:text-white">
                {formatShortId(t.id)}
              </span>{" "}
              marked{" "}
              <span className="font-semibold text-gray-900 dark:text-white">
                {STATUS_LABEL[t.status] || t.status}
              </span>
            </>
          ),
          detail:
            t.resolutionNotes || t.description || `Completed ${t.category}`,
          meta: t.category || "Resolved ticket",
          timestamp: t.resolvedAt || t.assignedAt || t.createdAt,
        });
      } else if (t.status === "IN_PROGRESS") {
        items.push({
          id: `progress-${t.id}`,
          type: "status",
          ticketId: t.id,
          headline: (
            <>
              Status changed to{" "}
              <span className="font-semibold text-gray-900 dark:text-white">
                In Progress
              </span>{" "}
              on{" "}
              <span className="font-semibold text-gray-900 dark:text-white">
                {formatShortId(t.id)}
              </span>
            </>
          ),
          detail: t.resolutionNotes || t.description || t.category,
          meta: t.category || "Active ticket",
          timestamp: t.assignedAt || t.createdAt,
        });
      } else if (t.priority === "CRITICAL") {
        items.push({
          id: `critical-${t.id}`,
          type: "alert",
          ticketId: t.id,
          headline: (
            <>
              <span className="font-semibold text-gray-900 dark:text-white">
                Critical ticket
              </span>{" "}
              assigned ({formatShortId(t.id)})
            </>
          ),
          detail: t.description || t.category,
          meta: t.category || "Priority alert",
          timestamp: t.assignedAt || t.createdAt,
        });
      } else {
        items.push({
          id: `assigned-${t.id}`,
          type: "status",
          ticketId: t.id,
          headline: (
            <>
              <span className="font-semibold text-gray-900 dark:text-white">
                {formatShortId(t.id)}
              </span>{" "}
              assigned to your queue
            </>
          ),
          detail: t.description || t.category,
          meta: t.category || "Assigned ticket",
          timestamp: t.assignedAt || t.createdAt,
        });
      }
    });

    return items
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 4);
  }, [recentComments, tickets, user?.id]);

  const firstName = user?.name?.split(" ")[0] || "Technician";
  const formattedDate = time.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-orange-200 dark:border-orange-500/20 border-t-orange-500 animate-spin" />
          <p className="text-xs font-medium text-gray-400 dark:text-gray-500">
            Loading dashboard…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
      {/* ── Top Welcome Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Active queue overview for {formattedDate} ·{" "}
            {critical.length > 0 ? (
              <span>
                {critical.length} priority{" "}
                {critical.length === 1 ? "ticket requires" : "tickets require"}{" "}
                attention.
              </span>
            ) : (
              <span>
                {assigned.length} active{" "}
                {assigned.length === 1 ? "ticket" : "tickets"} in your queue.
              </span>
            )}
          </p>
        </div>

        <button
          onClick={() => navigate("/technician/tickets/open")}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl
                     bg-orange-500 hover:bg-orange-600 active:bg-orange-700
                     text-white text-sm font-semibold shadow-sm shadow-orange-500/20
                     transition-all duration-150 shrink-0"
        >
          <Ticket size={16} />
          <span>View Open Tickets</span>
        </button>
      </div>

      {/* ── 4 KPI Summary Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Assigned to Me */}
        <div
          onClick={() => navigate("/technician/tickets/assigned")}
          className="group bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08]
                     rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-orange-200 dark:hover:border-orange-500/30
                     transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[124px]"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Assigned to Me
            </p>
            <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 flex items-center justify-center text-orange-500 dark:text-orange-400 shrink-0">
              <ClipboardList size={16} />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-4">
            <p className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight tabular-nums">
              {tickets.length}
            </p>
            <span
              className={`text-xs font-semibold ${
                critical.length > 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {critical.length > 0
                ? `${critical.length} critical`
                : `${open.length} open`}
            </span>
          </div>
        </div>

        {/* In Progress */}
        <div
          onClick={() => navigate("/technician/tickets/assigned")}
          className="group bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08]
                     rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-orange-200 dark:hover:border-orange-500/30
                     transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[124px]"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              In Progress
            </p>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Loader2 size={16} />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-4">
            <p className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight tabular-nums">
              {assigned.length}
            </p>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              {open.length} queued
            </span>
          </div>
        </div>

        {/* Unassigned Open */}
        <div
          onClick={() => navigate("/technician/tickets/open")}
          className="group bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08]
                     rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-orange-200 dark:hover:border-orange-500/30
                     transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[124px]"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Unassigned Open
            </p>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <AlertCircle size={16} />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-4">
            <p className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight tabular-nums">
              {unassignedOpen.length}
            </p>
            <span
              className={`text-xs font-semibold ${
                unassignedOpen.length > 0
                  ? "text-orange-600 dark:text-orange-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {unassignedOpen.length > 0 ? "Needs triage" : "All triaged"}
            </span>
          </div>
        </div>

        {/* Resolved */}
        <div
          onClick={() => navigate("/technician/tickets/resolved")}
          className="group bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08]
                     rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-orange-200 dark:hover:border-orange-500/30
                     transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[124px]"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Resolved
            </p>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-4">
            <p className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight tabular-nums">
              {resolved.length}
            </p>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {resolvedThisWeek > 0
                ? `${resolvedThisWeek} this week`
                : `${completionRate}% complete`}
            </span>
          </div>
        </div>
      </div>

      {/* ── Main Two-Column Section ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: My Priority Queue */}
        <section className="lg:col-span-7 bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 flex items-start justify-between gap-4 border-b border-surface-border dark:border-white/[0.06]">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                My Priority Queue
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Top 4 assigned tickets ordered by SLA urgency
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-600 border border-orange-200/70 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20 shrink-0">
              {assigned.length + open.length} active
            </span>
          </div>

          {urgent.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 flex items-center justify-center mb-3">
                <Check size={22} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                All clear!
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                No urgent tickets right now
              </p>
            </div>
          ) : (
            <div className="divide-y divide-surface-border dark:divide-white/[0.06]">
              {urgent.map((ticket) => {
                const ps =
                  PRIORITY_STYLE[ticket.priority] || PRIORITY_STYLE.MEDIUM;
                return (
                  <div
                    key={ticket.id}
                    onClick={() => navigate("/technician/tickets/assigned")}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3
                               hover:bg-surface-subtle dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-2 mb-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold tracking-wide border uppercase ${ps.badge}`}
                        >
                          {ticket.priority}
                        </span>
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums">
                          {formatShortId(ticket.id)}
                        </span>
                        <span className="text-gray-300 dark:text-gray-600">·</span>
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                          {STATUS_LABEL[ticket.status] ||
                            ticket.status?.replace("_", " ")}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                        {ticket.category}
                      </h3>

                      <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-500 dark:text-gray-400 min-w-0">
                        {ticket.contactDetails ? (
                          <MapPin size={12} className="shrink-0 text-gray-400" />
                        ) : (
                          <FileText size={12} className="shrink-0 text-gray-400" />
                        )}
                        <span className="truncate">
                          {ticket.description ||
                            ticket.contactDetails ||
                            "No additional details"}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate("/technician/tickets/assigned");
                      }}
                      className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg
                                 border border-surface-border dark:border-white/[0.12]
                                 bg-white dark:bg-gray-800
                                 hover:border-orange-300 hover:text-orange-600 hover:bg-orange-50/50
                                 dark:hover:border-orange-500/40 dark:hover:text-orange-400 dark:hover:bg-orange-500/10
                                 text-xs font-semibold text-gray-700 dark:text-gray-200
                                 shadow-sm transition-colors shrink-0"
                    >
                      <RefreshCw size={12} />
                      <span>Update Status</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Subtle footer preserving completion rate & View all link */}
          <div className="px-6 py-3 bg-surface-subtle/70 dark:bg-white/[0.02] border-t border-surface-border dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                Completion Rate:{" "}
                <strong className="text-gray-900 dark:text-white">
                  {completionRate}%
                </strong>
              </span>
              <div className="w-24 h-1.5 rounded-full bg-gray-200 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-orange-500 transition-all duration-700"
                  style={{ width: `${completionRate}%` }}
                />
              </div>
            </div>
            <button
              onClick={() => navigate("/technician/tickets/assigned")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 transition-colors"
            >
              <span>View all</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </section>

        {/* Right: Recent Activity & Comments */}
        <section className="lg:col-span-5 bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 flex items-start justify-between gap-4 border-b border-surface-border dark:border-white/[0.06]">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Recent Activity &amp; Comments
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Latest status updates and technician notes
              </p>
            </div>
            <span
              className="w-2.5 h-2.5 rounded-full bg-orange-500 mt-1.5 shrink-0"
              aria-hidden="true"
            />
          </div>

          {activityFeed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-surface-muted dark:bg-white/[0.05] flex items-center justify-center mb-3">
                <Clock size={20} className="text-gray-400 dark:text-gray-500" />
              </div>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                No recent activity yet
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Status updates and comments on your tickets will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-surface-border dark:divide-white/[0.06]">
              {activityFeed.map((item) => {
                const iconConfig =
                  item.type === "comment"
                    ? {
                        bg: "bg-orange-50 border-orange-100 text-orange-500 dark:bg-orange-500/10 dark:border-orange-500/20 dark:text-orange-400",
                        Icon: MessageSquare,
                      }
                    : item.type === "resolved"
                    ? {
                        bg: "bg-emerald-50 border-emerald-100 text-emerald-600 dark:bg-emerald-500/10 dark:border-emerald-500/20 dark:text-emerald-400",
                        Icon: CheckCircle2,
                      }
                    : item.type === "alert"
                    ? {
                        bg: "bg-red-50 border-red-100 text-red-500 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400",
                        Icon: AlertTriangle,
                      }
                    : {
                        bg: "bg-blue-50 border-blue-100 text-blue-600 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400",
                        Icon: RefreshCw,
                      };

                const ItemIcon = iconConfig.Icon;
                return (
                  <div
                    key={item.id}
                    onClick={() => navigate(`/technician/tickets/${item.ticketId}`)}
                    className="px-6 py-4 flex items-start gap-3.5 hover:bg-surface-subtle dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${iconConfig.bg}`}
                    >
                      <ItemIcon size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-gray-700 dark:text-gray-300 leading-snug">
                        {item.headline}
                      </p>
                      {item.detail && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                          {item.detail}
                        </p>
                      )}
                      <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5">
                        {timeAgo(item.timestamp)} · {item.meta}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* ── Priority Breakdown & Quick Actions ── */}
      {tickets.length > 0 && (
        <section className="bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">
              Priority Breakdown
            </h2>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums">
              {tickets.length} total{" "}
              {tickets.length === 1 ? "ticket" : "tickets"}
            </span>
          </div>
          <div className="flex rounded-full overflow-hidden h-2.5 mb-3.5 bg-surface-muted dark:bg-white/[0.06]">
            {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((p) => {
              const count = tickets.filter((t) => t.priority === p).length;
              const pct =
                tickets.length > 0 ? (count / tickets.length) * 100 : 0;
              if (pct === 0) return null;
              return (
                <div
                  key={p}
                  className={`${PRIORITY_STYLE[p].bar} h-full transition-all duration-700`}
                  style={{ width: `${pct}%` }}
                />
              );
            })}
          </div>
          <div className="flex items-center gap-5 flex-wrap">
            {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((p) => {
              const count = tickets.filter((t) => t.priority === p).length;
              if (count === 0) return null;
              return (
                <div key={p} className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${PRIORITY_STYLE[p].bar}`}
                  />
                  <span
                    className={`text-xs font-medium ${PRIORITY_STYLE[p].text}`}
                  >
                    {p}
                  </span>
                  <span className="text-xs text-gray-400 dark:text-gray-500 tabular-nums">
                    ({count})
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
