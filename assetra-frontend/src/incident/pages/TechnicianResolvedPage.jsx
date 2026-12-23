import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, Calendar, CheckCircle2 } from "lucide-react";
import { getAllTickets } from "../api/ticketApi";

const ARCHIVED_STATUSES = ["RESOLVED", "CLOSED", "REJECTED"];
const FILTER_TABS = ["ALL", "RESOLVED", "CLOSED", "REJECTED"];

const STATUS_BADGE = {
  RESOLVED:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  CLOSED:
    "bg-gray-100 text-gray-600 border-gray-200 dark:bg-white/[0.06] dark:text-gray-300 dark:border-white/[0.12]",
  REJECTED:
    "bg-red-50 text-red-600 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30",
};

function formatShortId(id) {
  if (!id) return "AST-0000";
  return `AST-${String(id).replace(/-/g, "").toUpperCase().slice(0, 4)}`;
}

function formatDate(date) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getSummaryText(ticket) {
  if (ticket.status === "REJECTED") {
    return ticket.rejectionReason || ticket.resolutionNotes || "";
  }
  return ticket.resolutionNotes || "";
}

export default function TechnicianResolvedPage() {
  const navigate = useNavigate();

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    let active = true;

    getAllTickets()
      .then((res) => {
        if (!active) return;
        const all = Array.isArray(res.data) ? res.data : [];
        const archived = all
          .filter((t) => ARCHIVED_STATUSES.includes(t.status))
          .sort(
            (a, b) =>
              new Date(b.resolvedAt || b.createdAt || 0) -
              new Date(a.resolvedAt || a.createdAt || 0)
          );
        setTickets(archived);
      })
      .catch(() => {
        if (active) setTickets([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromTime = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toTime = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return tickets.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;

      const refDate = t.resolvedAt || t.createdAt;
      if (refDate && (fromTime !== null || toTime !== null)) {
        const ts = new Date(refDate).getTime();
        if (fromTime !== null && ts < fromTime) return false;
        if (toTime !== null && ts > toTime) return false;
      }

      if (!q) return true;
      const summary = getSummaryText(t).toLowerCase();
      return (
        formatShortId(t.id).toLowerCase().includes(q) ||
        String(t.id || "").toLowerCase().includes(q) ||
        String(t.category || "").toLowerCase().includes(q) ||
        String(t.description || "").toLowerCase().includes(q) ||
        String(t.contactDetails || "").toLowerCase().includes(q) ||
        String(t.userName || "").toLowerCase().includes(q) ||
        summary.includes(q)
      );
    });
  }, [tickets, search, statusFilter, fromDate, toDate]);

  const hasFilters = Boolean(
    search.trim() || statusFilter !== "ALL" || fromDate || toDate
  );

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setFromDate("");
    setToDate("");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-orange-200 dark:border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
          <p className="text-xs font-medium text-gray-400 dark:text-gray-500">
            Loading archived tickets…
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
            Resolved Tickets
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Archive of completed, closed, and rejected campus maintenance
            tickets. Inspect resolution notes, evidence photos, and comment
            history.
          </p>
        </div>
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
          Showing {filtered.length} of {tickets.length} archived{" "}
          {tickets.length === 1 ? "ticket" : "tickets"}
        </p>
      </div>

      {/* ── Search & Filter Toolbar ── */}
      <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl p-3.5 shadow-sm flex flex-col xl:flex-row xl:items-center gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket ID, category, or summary…"
            className="w-full pl-9 pr-9 py-2 rounded-lg border border-surface-border dark:border-white/[0.08]
                       bg-surface-subtle dark:bg-gray-800/60 text-sm text-gray-900 dark:text-white
                       placeholder:text-gray-400 dark:placeholder:text-gray-500
                       focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Date Range */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative flex items-center">
            <Calendar
              size={13}
              className="absolute left-2.5 text-gray-400 pointer-events-none"
            />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="pl-8 pr-2.5 py-1.5 rounded-lg border border-surface-border dark:border-white/[0.08]
                         bg-white dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200
                         focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50
                         dark:[color-scheme:dark]"
            />
          </div>
          <span className="text-xs text-gray-400 dark:text-gray-500">to</span>
          <div className="relative flex items-center">
            <Calendar
              size={13}
              className="absolute left-2.5 text-gray-400 pointer-events-none"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="pl-8 pr-2.5 py-1.5 rounded-lg border border-surface-border dark:border-white/[0.08]
                         bg-white dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200
                         focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50
                         dark:[color-scheme:dark]"
            />
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-subtle dark:bg-gray-800/60 border border-surface-border dark:border-white/[0.06] overflow-x-auto shrink-0 self-start xl:self-auto">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? "bg-orange-50 text-orange-600 border border-orange-200/80 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 border border-transparent"
                }`}
              >
                {tab === "ALL" ? "All" : tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Archive Table ── */}
      <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 flex items-center justify-center mb-3">
              <CheckCircle2
                size={22}
                className="text-emerald-600 dark:text-emerald-400"
              />
            </div>
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
              {tickets.length === 0
                ? "Nothing archived yet"
                : "No tickets match your filters"}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {tickets.length === 0
                ? "Completed, closed, and rejected tickets will appear here."
                : "Try clearing your search, date range, or status filter."}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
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
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-56">
                    Issue / Contact
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-36">
                    Category
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    Resolution Summary
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-32">
                    Resolved Date
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-28">
                    Status
                  </th>
                  <th className="py-3 pl-3 pr-5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 text-right w-32">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-white/[0.06]">
                {filtered.map((ticket) => {
                  const statusStyle =
                    STATUS_BADGE[ticket.status] || STATUS_BADGE.CLOSED;
                  const summary = getSummaryText(ticket);

                  return (
                    <tr
                      key={ticket.id}
                      onClick={() =>
                        navigate(`/technician/tickets/${ticket.id}`)
                      }
                      className="cursor-pointer hover:bg-surface-subtle dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-4 pl-5 pr-3 align-middle">
                        <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 tabular-nums whitespace-nowrap">
                          {formatShortId(ticket.id)}
                        </span>
                      </td>

                      <td className="py-4 px-3 align-middle max-w-[230px]">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white line-clamp-2 leading-snug">
                          {ticket.description}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                          {ticket.contactDetails ||
                            ticket.userName ||
                            "No contact info"}
                        </p>
                      </td>

                      <td className="py-4 px-3 align-middle">
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                          {ticket.category}
                        </span>
                      </td>

                      <td className="py-4 px-3 align-middle max-w-sm">
                        {summary ? (
                          <p className="text-sm text-gray-700 dark:text-gray-300 line-clamp-2 leading-snug">
                            {summary}
                          </p>
                        ) : (
                          <p className="text-xs italic text-gray-400 dark:text-gray-500">
                            No notes recorded
                          </p>
                        )}
                      </td>

                      <td className="py-4 px-3 align-middle">
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-300 tabular-nums whitespace-nowrap">
                          {formatDate(ticket.resolvedAt || ticket.createdAt)}
                        </span>
                      </td>

                      <td className="py-4 px-3 align-middle">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold tracking-wide border uppercase ${statusStyle}`}
                        >
                          {ticket.status}
                        </span>
                      </td>

                      <td className="py-4 pl-3 pr-5 align-middle text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/technician/tickets/${ticket.id}`);
                          }}
                          className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg
                                     border border-surface-border dark:border-white/[0.12]
                                     bg-white dark:bg-gray-800 hover:border-orange-300 hover:text-orange-600
                                     dark:hover:border-orange-500/40 dark:hover:text-orange-400
                                     text-xs font-semibold text-gray-700 dark:text-gray-200
                                     transition-colors whitespace-nowrap"
                        >
                          View Details
                        </button>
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
