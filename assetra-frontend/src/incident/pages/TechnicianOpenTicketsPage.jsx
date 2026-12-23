import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  X,
  ChevronDown,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Check,
  ArrowRight,
} from "lucide-react";
import {
  getAllTickets,
  getTechnicians,
  assignTechnician,
} from "../api/ticketApi";
import { useAuth } from "../../shared/context/AuthContext";

const PRIORITY_STYLE = {
  CRITICAL:
    "bg-red-50 text-red-600 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30",
  HIGH: "bg-orange-50 text-orange-600 border-orange-200 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30",
  MEDIUM:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  LOW: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
};

const AVATAR_TONES = [
  "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400",
  "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
];

function formatShortId(id) {
  if (!id) return "AST-0000";
  return `AST-${String(id).replace(/-/g, "").toUpperCase().slice(0, 4)}`;
}

function getInitials(name) {
  if (!name) return "T";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function getAvatarTone(key) {
  const str = String(key || "");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash + str.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[hash];
}

function formatReportedDate(date) {
  if (!date) return { dateStr: "—", timeStr: "" };
  const d = new Date(date);
  return {
    dateStr: d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    timeStr: d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

export default function TechnicianOpenTicketsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tickets, setTickets] = useState([]);
  const [techMap, setTechMap] = useState({});
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  // Claim action state
  const [claimingId, setClaimingId] = useState(null);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    let active = true;

    Promise.allSettled([getAllTickets(), getTechnicians()])
      .then(([ticketsRes, techRes]) => {
        if (!active) return;

        if (ticketsRes.status === "fulfilled") {
          const all = Array.isArray(ticketsRes.value?.data)
            ? ticketsRes.value.data
            : [];
          const activeTickets = all
            .filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS")
            .sort(
              (a, b) =>
                new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
            );
          setTickets(activeTickets);
        } else {
          setTickets([]);
        }

        if (techRes.status === "fulfilled" && Array.isArray(techRes.value)) {
          const map = {};
          techRes.value.forEach((tech) => {
            if (tech?.id) {
              map[tech.id] =
                tech.name || tech.fullName || tech.email || "Technician";
            }
          });
          setTechMap(map);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set();
    tickets.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set).sort();
  }, [tickets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (unassignedOnly && (t.assignedTo || t.status !== "OPEN")) {
        return false;
      }
      if (categoryFilter !== "ALL" && t.category !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        formatShortId(t.id).toLowerCase().includes(q) ||
        String(t.id || "").toLowerCase().includes(q) ||
        String(t.category || "").toLowerCase().includes(q) ||
        String(t.description || "").toLowerCase().includes(q) ||
        String(t.contactDetails || "").toLowerCase().includes(q) ||
        String(t.userName || "").toLowerCase().includes(q)
      );
    });
  }, [tickets, search, categoryFilter, priorityFilter, unassignedOnly]);

  const handleClaim = async (ticket) => {
    if (!user?.id) {
      setBanner({
        type: "error",
        message: "You must be signed in to claim a ticket.",
      });
      return;
    }

    setClaimingId(ticket.id);
    setBanner(null);
    try {
      const res = await assignTechnician(ticket.id, user.id);
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                ...(res?.data || {}),
                assignedTo: user.id,
                status: res?.data?.status || "IN_PROGRESS",
              }
            : t
        )
      );
      setBanner({
        type: "success",
        message: `${formatShortId(ticket.id)} claimed and moved to your active queue.`,
        ticketId: ticket.id,
      });
    } catch (err) {
      setBanner({
        type: "error",
        message:
          err?.response?.data?.message ||
          "Failed to claim ticket. Please try again.",
      });
    } finally {
      setClaimingId(null);
    }
  };

  const getAssigneeName = (assignedTo) => {
    if (!assignedTo) return null;
    if (assignedTo === user?.id) {
      return user?.name || techMap[assignedTo] || "You";
    }
    return techMap[assignedTo] || "Assigned";
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-orange-200 dark:border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
          <p className="text-xs font-medium text-gray-400 dark:text-gray-500">
            Loading open tickets…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5 animate-fade-in">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
            All Open Tickets
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Campus-wide maintenance queue. Claim unassigned tickets to move them
            into your active queue.
          </p>
        </div>
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
          Showing {filtered.length} of {tickets.length} open{" "}
          {tickets.length === 1 ? "ticket" : "tickets"}
        </p>
      </div>

      {/* ── Status Banner ── */}
      {banner && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm ${
            banner.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
              : "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400"
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 size={15} className="shrink-0" />
            ) : (
              <AlertCircle size={15} className="shrink-0" />
            )}
            <span>{banner.message}</span>
          </span>

          <div className="flex items-center gap-3 ml-auto">
            {banner.type === "success" && (
              <button
                type="button"
                onClick={() => navigate("/technician/tickets/assigned")}
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
              >
                <span>Go to Assigned to Me</span>
                <ArrowRight size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss message"
              className="opacity-70 hover:opacity-100"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ── Filter Toolbar ── */}
      <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Category Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Category
            </span>
            <div className="relative">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="appearance-none pl-3 pr-8 py-1.5 rounded-lg border border-surface-border dark:border-white/[0.08]
                           bg-white dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200
                           focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50 cursor-pointer"
              >
                <option value="ALL">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Priority Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Priority
            </span>
            <div className="relative">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter by priority"
                className="appearance-none pl-3 pr-8 py-1.5 rounded-lg border border-surface-border dark:border-white/[0.08]
                           bg-white dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200
                           focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50 cursor-pointer"
              >
                <option value="ALL">All Priorities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
            </div>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative flex-1 min-w-[200px]">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, category, or description…"
            className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-surface-border dark:border-white/[0.08]
                       bg-surface-subtle dark:bg-gray-800/60 text-xs text-gray-900 dark:text-white
                       placeholder:text-gray-400 dark:placeholder:text-gray-500
                       focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Unassigned Only Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={unassignedOnly}
          onClick={() => setUnassignedOnly((prev) => !prev)}
          className="inline-flex items-center gap-2.5 shrink-0 self-start lg:self-auto group"
        >
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors ${
              unassignedOnly
                ? "bg-orange-500 border-orange-500"
                : "bg-gray-200 border-gray-300 dark:bg-gray-700 dark:border-gray-600"
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                unassignedOnly ? "translate-x-4" : "translate-x-0.5"
              }`}
            />
          </span>
          <span className="text-xs font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">
            Unassigned Only
          </span>
        </button>
      </div>

      {/* ── Tickets Table ── */}
      <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-surface-muted dark:bg-white/[0.05] flex items-center justify-center mb-3">
              <Check size={22} className="text-gray-400 dark:text-gray-500" />
            </div>
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
              All clear!
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {tickets.length === 0
                ? "No open tickets right now."
                : "No tickets match your current filters."}
            </p>
            {tickets.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("ALL");
                  setPriorityFilter("ALL");
                  setUnassignedOnly(false);
                }}
                className="mt-4 px-3.5 py-1.5 rounded-lg border border-surface-border dark:border-white/10 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-orange-300 hover:text-orange-600 dark:hover:border-orange-500/40 dark:hover:text-orange-400 transition-colors"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[860px]">
              <thead>
                <tr className="border-b border-surface-border dark:border-white/[0.06] bg-surface-subtle/80 dark:bg-white/[0.02]">
                  <th className="py-3 pl-5 pr-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-24">
                    Ticket ID
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-44">
                    Category / Contact
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    Issue Summary
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-28">
                    Priority
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-40">
                    Assigned To
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-36">
                    Reported Date
                  </th>
                  <th className="py-3 pl-3 pr-5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 text-right w-32">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-white/[0.06]">
                {filtered.map((ticket) => {
                  const priorityBadge =
                    PRIORITY_STYLE[ticket.priority] || PRIORITY_STYLE.MEDIUM;
                  const assigneeName = getAssigneeName(ticket.assignedTo);
                  const { dateStr, timeStr } = formatReportedDate(
                    ticket.createdAt
                  );
                  const isClaiming = claimingId === ticket.id;

                  return (
                    <tr
                      key={ticket.id}
                      className="hover:bg-surface-subtle dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-4 pl-5 pr-3 align-middle">
                        <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 tabular-nums whitespace-nowrap">
                          {formatShortId(ticket.id)}
                        </span>
                      </td>

                      <td className="py-4 px-3 align-middle">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {ticket.category}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                          {ticket.contactDetails ||
                            ticket.userName ||
                            "No contact info"}
                        </p>
                      </td>

                      <td className="py-4 px-3 align-middle max-w-sm">
                        <p className="text-sm text-gray-700 dark:text-gray-300 line-clamp-2 leading-snug">
                          {ticket.description}
                        </p>
                        <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">
                          {ticket.status === "IN_PROGRESS"
                            ? "In Progress"
                            : "Open"}
                        </p>
                      </td>

                      <td className="py-4 px-3 align-middle">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold tracking-wide border uppercase ${priorityBadge}`}
                        >
                          {ticket.priority}
                        </span>
                      </td>

                      <td className="py-4 px-3 align-middle">
                        {assigneeName ? (
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${getAvatarTone(
                                ticket.assignedTo
                              )}`}
                            >
                              {getInitials(assigneeName)}
                            </span>
                            <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">
                              {assigneeName}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-surface-muted dark:bg-white/[0.06] text-gray-600 dark:text-gray-400 border border-surface-border dark:border-white/[0.08]">
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-3 align-middle">
                        <p className="text-xs font-medium text-gray-700 dark:text-gray-300 tabular-nums whitespace-nowrap">
                          {dateStr}
                        </p>
                        {timeStr && (
                          <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5 tabular-nums whitespace-nowrap">
                            {timeStr}
                          </p>
                        )}
                      </td>

                      <td className="py-4 pl-3 pr-5 align-middle text-right">
                        {!ticket.assignedTo ? (
                          <button
                            type="button"
                            disabled={isClaiming}
                            onClick={() => handleClaim(ticket)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg
                                       bg-orange-500 hover:bg-orange-600 active:bg-orange-700
                                       text-white text-xs font-semibold shadow-sm
                                       transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            {isClaiming && (
                              <Loader2 size={12} className="animate-spin" />
                            )}
                            <span>{isClaiming ? "Claiming…" : "Claim Ticket"}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/technician/tickets/${ticket.id}`)
                            }
                            className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg
                                       border border-surface-border dark:border-white/[0.12]
                                       bg-white dark:bg-gray-800 hover:border-orange-300 hover:text-orange-600
                                       dark:hover:border-orange-500/40 dark:hover:text-orange-400
                                       text-xs font-semibold text-gray-700 dark:text-gray-200
                                       transition-colors whitespace-nowrap"
                          >
                            View
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
