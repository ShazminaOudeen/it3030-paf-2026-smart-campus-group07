import { useEffect, useState, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Search,
  X,
  ExternalLink,
  Clock,
  Phone,
  User,
  Send,
  Pencil,
  Trash2,
  Check,
  Loader2,
  ChevronDown,
  AlertCircle,
  MessageSquare,
} from "lucide-react";
import {
  getAllTickets,
  updateTicketStatus,
  getComments,
  addComment,
  updateComment,
  deleteComment,
} from "../api/ticketApi";
import { useAuth } from "../../shared/context/AuthContext";

const STATUS_OPTIONS = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
const FILTER_TABS = ["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

const PRIORITY_STYLE = {
  CRITICAL:
    "bg-red-50 text-red-600 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30",
  HIGH: "bg-orange-50 text-orange-600 border-orange-200 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30",
  MEDIUM:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  LOW: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
};

const STATUS_SELECT_STYLE = {
  OPEN: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30",
  IN_PROGRESS:
    "bg-surface-muted text-gray-800 border-surface-border dark:bg-white/[0.08] dark:text-gray-200 dark:border-white/[0.12]",
  RESOLVED:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  CLOSED:
    "bg-gray-100 text-gray-600 border-gray-200 dark:bg-white/[0.06] dark:text-gray-400 dark:border-white/[0.1]",
};

function formatShortId(id) {
  if (!id) return "AST-0000";
  return `AST-${String(id).replace(/-/g, "").toUpperCase().slice(0, 4)}`;
}

function timeAgo(date) {
  if (!date) return "—";
  const diff = Math.floor((Date.now() - new Date(date)) / 60000);
  if (diff < 1) return "just now";
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
}

function formatDateTime(date) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitials(name, fallback = "U") {
  if (!name) return fallback;
  const parts = String(name).trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

export default function TechnicianAssignedPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState({});
  const [updatingKey, setUpdatingKey] = useState(null);
  const [savedNoteId, setSavedNoteId] = useState(null);
  const [actionError, setActionError] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");

  // Slide-over drawer state
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [comments, setComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState(null);

  useEffect(() => {
    if (!user?.id) return;
    getAllTickets()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        const mine = list.filter((t) => t.assignedTo === user.id);
        setTickets(mine);
        const initialNotes = {};
        mine.forEach((t) => {
          initialNotes[t.id] = t.resolutionNotes || "";
        });
        setNotes(initialNotes);
      })
      .catch(() => setTickets([]))
      .finally(() => setLoading(false));
  }, [user?.id]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  const closeDrawer = useCallback(() => {
    setSelectedTicketId(null);
    setComments([]);
    setCommentError("");
    setNewComment("");
    setEditingCommentId(null);
    setEditContent("");
    setActionError("");
  }, []);

  // Close drawer with Escape
  useEffect(() => {
    if (!selectedTicketId) return;
    const handleKey = (e) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectedTicketId, closeDrawer]);

  const openDrawer = (ticket) => {
    setSelectedTicketId(ticket.id);
    setActionError("");
    setCommentError("");
    setNewComment("");
    setEditingCommentId(null);
    setEditContent("");
    setNotes((prev) => ({
      ...prev,
      [ticket.id]:
        prev[ticket.id] !== undefined
          ? prev[ticket.id]
          : ticket.resolutionNotes || "",
    }));

    setLoadingComments(true);
    getComments(ticket.id)
      .then((res) => {
        setComments(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        setComments([]);
        setCommentError("Could not load comments.");
      })
      .finally(() => setLoadingComments(false));
  };

  const handleStatusUpdate = async (ticketId, status) => {
    const ticket = tickets.find((t) => t.id === ticketId);
    const resolutionNotes =
      notes[ticketId] !== undefined
        ? notes[ticketId]
        : ticket?.resolutionNotes || "";

    setUpdatingKey(`${ticketId}-${status}`);
    setActionError("");
    try {
      const res = await updateTicketStatus(ticketId, {
        status,
        resolutionNotes,
      });
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                ...(res?.data || {}),
                status,
                resolutionNotes,
              }
            : t
        )
      );
    } catch {
      setActionError("Failed to update ticket status. Please try again.");
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleSaveNote = async (ticket) => {
    const resolutionNotes = notes[ticket.id] || "";
    setUpdatingKey(`${ticket.id}-note`);
    setActionError("");
    try {
      const res = await updateTicketStatus(ticket.id, {
        status: ticket.status,
        resolutionNotes,
      });
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                ...(res?.data || {}),
                resolutionNotes,
              }
            : t
        )
      );
      setSavedNoteId(ticket.id);
      setTimeout(() => {
        setSavedNoteId((curr) => (curr === ticket.id ? null : curr));
      }, 2000);
    } catch {
      setActionError("Failed to save resolution note. Please try again.");
    } finally {
      setUpdatingKey(null);
    }
  };

  const handlePostComment = async () => {
    if (!selectedTicket || !newComment.trim()) return;
    setPostingComment(true);
    setCommentError("");
    try {
      const res = await addComment(
        selectedTicket.id,
        newComment.trim(),
        user.id
      );
      setComments((prev) => [...prev, res.data]);
      setNewComment("");
    } catch {
      setCommentError("Failed to post comment.");
    } finally {
      setPostingComment(false);
    }
  };

  const handleSaveEdit = async (commentId) => {
    if (!editContent.trim()) return;
    setSavingEdit(true);
    setCommentError("");
    try {
      const res = await updateComment(commentId, editContent.trim(), user.id);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? res.data : c))
      );
      setEditingCommentId(null);
      setEditContent("");
    } catch {
      setCommentError("Failed to update comment.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    setDeletingCommentId(commentId);
    setCommentError("");
    try {
      await deleteComment(commentId, user.id);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setCommentError("Failed to delete comment.");
    } finally {
      setDeletingCommentId(null);
    }
  };

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter)
        return false;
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
  }, [tickets, search, statusFilter, priorityFilter]);

  if (loading || !user) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-orange-200 dark:border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
          <p className="text-xs font-medium text-gray-400 dark:text-gray-500">
            Loading assigned tickets…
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
            Assigned to Me
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Manage active tickets in your queue. Click any row to open Ticket
            Details &amp; Resolution.
          </p>
        </div>
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
          Showing {filteredTickets.length} of {tickets.length}{" "}
          {tickets.length === 1 ? "ticket" : "tickets"}
        </p>
      </div>

      {/* ── Error Banner ── */}
      {actionError && !selectedTicket && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-sm text-red-600 dark:text-red-400">
          <span className="flex items-center gap-2">
            <AlertCircle size={15} />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError("")}
            className="text-red-500 hover:text-red-700 dark:hover:text-red-300"
            aria-label="Dismiss error"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── Search & Filter Toolbar ── */}
      <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center gap-3">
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
            placeholder="Search ticket ID, category, description, or contact…"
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

        {/* Status Tabs + Priority Select */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-subtle dark:bg-gray-800/60 border border-surface-border dark:border-white/[0.06] overflow-x-auto">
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

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 hidden sm:inline">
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
      </div>

      {/* ── Tickets Table ── */}
      <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
        {filteredTickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-surface-muted dark:bg-white/[0.05] flex items-center justify-center mb-3">
              <Check
                size={22}
                className="text-gray-400 dark:text-gray-500"
              />
            </div>
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
              {tickets.length === 0
                ? "No tickets assigned to you yet"
                : "No tickets match your filters"}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {tickets.length === 0
                ? "When an admin assigns a ticket to you, it will appear here."
                : "Try clearing your search or changing the status/priority filters."}
            </p>
            {tickets.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                  setPriorityFilter("ALL");
                }}
                className="mt-4 px-3.5 py-1.5 rounded-lg border border-surface-border dark:border-white/10 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-orange-300 hover:text-orange-600 dark:hover:border-orange-500/40 dark:hover:text-orange-400 transition-colors"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-surface-border dark:border-white/[0.06] bg-surface-subtle/80 dark:bg-white/[0.02]">
                  <th className="py-3 pl-5 pr-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-24">
                    Ticket ID
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    Issue / Contact
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-36">
                    Category
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-28">
                    Priority
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-40">
                    Status
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 w-36">
                    Updated
                  </th>
                  <th className="py-3 pl-3 pr-5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 text-right w-36">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-white/[0.06]">
                {filteredTickets.map((ticket) => {
                  const isSelected = selectedTicketId === ticket.id;
                  const priorityBadge =
                    PRIORITY_STYLE[ticket.priority] || PRIORITY_STYLE.MEDIUM;
                  const statusStyle =
                    STATUS_SELECT_STYLE[ticket.status] ||
                    STATUS_SELECT_STYLE.OPEN;
                  const isUpdatingStatus = STATUS_OPTIONS.some(
                    (s) => updatingKey === `${ticket.id}-${s}`
                  );

                  return (
                    <tr
                      key={ticket.id}
                      onClick={() => openDrawer(ticket)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-orange-50/60 dark:bg-orange-500/[0.08]"
                          : "hover:bg-surface-subtle dark:hover:bg-white/[0.03]"
                      }`}
                    >
                      <td className="py-4 pl-5 pr-3 align-middle">
                        <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 tabular-nums whitespace-nowrap">
                          {formatShortId(ticket.id)}
                        </span>
                      </td>

                      <td className="py-4 px-3 align-middle max-w-xs">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white line-clamp-1">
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

                      <td className="py-4 px-3 align-middle">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold tracking-wide border uppercase ${priorityBadge}`}
                        >
                          {ticket.priority}
                        </span>
                      </td>

                      <td
                        className="py-4 px-3 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="relative inline-flex items-center">
                          <select
                            value={ticket.status}
                            disabled={isUpdatingStatus}
                            onChange={(e) =>
                              handleStatusUpdate(ticket.id, e.target.value)
                            }
                            aria-label={`Change status for ${formatShortId(
                              ticket.id
                            )}`}
                            className={`appearance-none pl-2.5 pr-7 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60 ${statusStyle}`}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option
                                key={opt}
                                value={opt}
                                className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                              >
                                {opt}
                              </option>
                            ))}
                          </select>
                          {isUpdatingStatus ? (
                            <Loader2
                              size={12}
                              className="absolute right-2 pointer-events-none animate-spin text-current"
                            />
                          ) : (
                            <ChevronDown
                              size={12}
                              className="absolute right-2 pointer-events-none opacity-70"
                            />
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-3 align-middle">
                        <p className="text-xs font-medium text-gray-700 dark:text-gray-300 tabular-nums">
                          {timeAgo(
                            ticket.resolvedAt ||
                              ticket.assignedAt ||
                              ticket.createdAt
                          )}
                        </p>
                        <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5 tabular-nums">
                          {formatDateTime(ticket.createdAt)}
                        </p>
                      </td>

                      <td className="py-4 pl-3 pr-5 align-middle text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDrawer(ticket);
                          }}
                          className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg
                                     bg-orange-500 hover:bg-orange-600 active:bg-orange-700
                                     text-white text-xs font-semibold shadow-sm
                                     transition-colors whitespace-nowrap"
                        >
                          Open / Resolve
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

      {/* ── Slide-Over Ticket Details & Resolution Drawer ── */}
      {selectedTicket &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
            onClick={closeDrawer}
            role="dialog"
            aria-modal="true"
            aria-label={`Ticket ${formatShortId(selectedTicket.id)} details`}
          >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-full bg-white dark:bg-gray-900 border-l border-surface-border dark:border-white/[0.08]
                       shadow-2xl flex flex-col animate-slide-in-right"
          >
            {/* Drawer Header */}
            <div className="px-5 py-3.5 border-b border-surface-border dark:border-white/[0.08] bg-white dark:bg-gray-900 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="text-sm font-bold text-gray-900 dark:text-white tabular-nums">
                  {formatShortId(selectedTicket.id)}
                </span>

                <div className="relative inline-flex items-center">
                  <select
                    value={selectedTicket.status}
                    disabled={STATUS_OPTIONS.some(
                      (s) => updatingKey === `${selectedTicket.id}-${s}`
                    )}
                    onChange={(e) =>
                      handleStatusUpdate(selectedTicket.id, e.target.value)
                    }
                    aria-label="Ticket status"
                    className={`appearance-none pl-2.5 pr-6 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-500/30 ${
                      STATUS_SELECT_STYLE[selectedTicket.status] ||
                      STATUS_SELECT_STYLE.OPEN
                    }`}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option
                        key={opt}
                        value={opt}
                        className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                      >
                        {opt}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={11}
                    className="absolute right-1.5 pointer-events-none opacity-70"
                  />
                </div>

                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold tracking-wide border uppercase ${
                    PRIORITY_STYLE[selectedTicket.priority] ||
                    PRIORITY_STYLE.MEDIUM
                  }`}
                >
                  {selectedTicket.priority}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/technician/tickets/${selectedTicket.id}`)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-surface-border dark:border-white/[0.12]
                             bg-surface-subtle dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200
                             hover:border-orange-300 hover:text-orange-600 dark:hover:border-orange-500/40 dark:hover:text-orange-400 transition-colors"
                >
                  <span>Expand</span>
                  <ExternalLink size={12} />
                </button>
                <button
                  type="button"
                  onClick={closeDrawer}
                  title="Close (Esc)"
                  aria-label="Close ticket drawer"
                  className="p-1.5 rounded-lg border border-surface-border dark:border-white/[0.12]
                             bg-surface-subtle dark:bg-gray-800 text-gray-700 dark:text-gray-200
                             hover:bg-red-50 hover:text-red-600 hover:border-red-200
                             dark:hover:bg-red-500/15 dark:hover:text-red-400 dark:hover:border-red-500/30
                             transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Drawer Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {/* Ticket Error */}
              {actionError && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Title & Meta */}
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white leading-snug">
                  {selectedTicket.category}
                </h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs text-gray-500 dark:text-gray-400">
                  {selectedTicket.userName && (
                    <span className="inline-flex items-center gap-1">
                      <User size={12} className="text-gray-400" />
                      {selectedTicket.userName}
                    </span>
                  )}
                  {selectedTicket.contactDetails && (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} className="text-gray-400" />
                      {selectedTicket.contactDetails}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} className="text-gray-400" />
                    {formatDateTime(selectedTicket.createdAt)}
                  </span>
                </div>

                <p className="text-sm text-gray-700 dark:text-gray-300 mt-3 leading-relaxed whitespace-pre-wrap">
                  {selectedTicket.description}
                </p>

                {selectedTicket.rejectionReason && (
                  <div className="mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 mb-0.5">
                      Rejection Reason
                    </p>
                    <p className="text-xs text-red-700 dark:text-red-300">
                      {selectedTicket.rejectionReason}
                    </p>
                  </div>
                )}
              </div>

              {/* Resolution Notes Box */}
              <div className="bg-surface-subtle dark:bg-white/[0.03] border border-surface-border dark:border-white/[0.08] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="drawer-resolution-notes"
                    className="text-xs font-semibold text-gray-800 dark:text-gray-200"
                  >
                    Resolution Notes
                  </label>
                  {savedNoteId === selectedTicket.id && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <Check size={12} />
                      Saved
                    </span>
                  )}
                </div>

                <textarea
                  id="drawer-resolution-notes"
                  rows={3}
                  value={notes[selectedTicket.id] ?? ""}
                  onChange={(e) =>
                    setNotes((prev) => ({
                      ...prev,
                      [selectedTicket.id]: e.target.value,
                    }))
                  }
                  placeholder="Add final resolution notes before closing…"
                  className="w-full px-3 py-2.5 rounded-lg border border-surface-border dark:border-white/[0.1]
                             bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100
                             placeholder:text-gray-400 dark:placeholder:text-gray-500
                             resize-none focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50 transition-colors"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Preserved quick status buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      {
                        status: "IN_PROGRESS",
                        label: "In Progress",
                        cls: "text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100 dark:text-amber-400 dark:bg-amber-500/10 dark:border-amber-500/25 dark:hover:bg-amber-500/20",
                      },
                      {
                        status: "RESOLVED",
                        label: "Mark Resolved",
                        cls: "text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:hover:bg-emerald-500/20",
                      },
                      {
                        status: "CLOSED",
                        label: "Close Ticket",
                        cls: "text-gray-700 bg-gray-100 border-gray-200 hover:bg-gray-200 dark:text-gray-300 dark:bg-white/[0.06] dark:border-white/[0.1] dark:hover:bg-white/[0.1]",
                      },
                    ].map((btn) => {
                      const isCurrent = selectedTicket.status === btn.status;
                      const isBusy =
                        updatingKey === `${selectedTicket.id}-${btn.status}`;
                      return (
                        <button
                          key={btn.status}
                          type="button"
                          disabled={isCurrent || isBusy}
                          onClick={() =>
                            handleStatusUpdate(selectedTicket.id, btn.status)
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${btn.cls}`}
                        >
                          {isBusy && (
                            <Loader2 size={11} className="animate-spin" />
                          )}
                          {btn.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={updatingKey === `${selectedTicket.id}-note`}
                    onClick={() => handleSaveNote(selectedTicket)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-surface-border dark:border-white/[0.12]
                               bg-white dark:bg-gray-800 hover:border-orange-300 hover:text-orange-600
                               dark:hover:border-orange-500/40 dark:hover:text-orange-400
                               text-xs font-semibold text-gray-800 dark:text-gray-100 shadow-sm transition-colors disabled:opacity-50"
                  >
                    {updatingKey === `${selectedTicket.id}-note` && (
                      <Loader2 size={12} className="animate-spin" />
                    )}
                    Save Note
                  </button>
                </div>
              </div>

              {/* Activity & Comments */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    Activity &amp; Comments
                  </h3>
                  <span className="text-xs text-gray-400 dark:text-gray-500 tabular-nums">
                    {comments.length}
                  </span>
                </div>

                {commentError && (
                  <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3 py-2">
                    {commentError}
                  </p>
                )}

                {loadingComments ? (
                  <div className="flex items-center gap-2 py-6 justify-center text-xs text-gray-400">
                    <Loader2
                      size={15}
                      className="text-orange-500 animate-spin"
                    />
                    <span>Loading comments…</span>
                  </div>
                ) : comments.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center rounded-xl border border-dashed border-surface-border dark:border-white/[0.1]">
                    <MessageSquare
                      size={18}
                      className="text-gray-300 dark:text-gray-600 mb-2"
                    />
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      No comments yet. Post an update below.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3.5">
                    {comments.map((c) => {
                      const isOwn =
                        c.userId === user.id || c.authorId === user.id;
                      const authorLabel =
                        c.authorName ||
                        (isOwn ? user.name || "You" : "Reporter");
                      const isEdited =
                        c.updatedAt && c.createdAt && c.updatedAt !== c.createdAt;
                      const isEditing = editingCommentId === c.id;

                      return (
                        <li key={c.id} className="flex items-start gap-3">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                              isOwn
                                ? "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400"
                                : "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400"
                            }`}
                          >
                            {getInitials(authorLabel, isOwn ? "T" : "U")}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                <span className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                                  {authorLabel}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase tracking-wide ${
                                    isOwn
                                      ? "text-orange-600 dark:text-orange-400"
                                      : "text-blue-600 dark:text-blue-400"
                                  }`}
                                >
                                  {isOwn ? "TECHNICIAN" : "USER"}
                                </span>
                                <span className="text-[11px] text-gray-400 dark:text-gray-500">
                                  {timeAgo(c.createdAt)}
                                  {isEdited && " · edited"}
                                </span>
                              </div>

                              {isOwn && !isEditing && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    title="Edit comment"
                                    onClick={() => {
                                      setEditingCommentId(c.id);
                                      setEditContent(c.content);
                                    }}
                                    className="p-1 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-surface-muted dark:hover:bg-white/[0.08] transition-colors"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete comment"
                                    disabled={deletingCommentId === c.id}
                                    onClick={() => handleDeleteComment(c.id)}
                                    className="p-1 rounded-md text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors disabled:opacity-40"
                                  >
                                    {deletingCommentId === c.id ? (
                                      <Loader2
                                        size={13}
                                        className="animate-spin"
                                      />
                                    ) : (
                                      <Trash2 size={13} />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>

                            {isEditing ? (
                              <div className="mt-2 space-y-2">
                                <textarea
                                  rows={2}
                                  value={editContent}
                                  onChange={(e) =>
                                    setEditContent(e.target.value)
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-surface-border dark:border-white/[0.12]
                                             bg-surface-subtle dark:bg-gray-800 text-sm text-gray-900 dark:text-white
                                             resize-none focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={savingEdit || !editContent.trim()}
                                    onClick={() => handleSaveEdit(c.id)}
                                    className="px-2.5 py-1 rounded-md bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold disabled:opacity-50"
                                  >
                                    {savingEdit ? "Saving…" : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(null);
                                      setEditContent("");
                                    }}
                                    className="px-2.5 py-1 rounded-md text-xs font-medium text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-surface-muted dark:hover:bg-white/[0.06]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-sm text-gray-700 dark:text-gray-300 mt-0.5 leading-relaxed break-words">
                                {c.content}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            {/* Sticky Comment Composer Footer */}
            <div className="px-5 py-3.5 border-t border-surface-border dark:border-white/[0.08] bg-white dark:bg-gray-900 shrink-0 space-y-2.5">
              <textarea
                rows={2}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    handlePostComment();
                  }
                }}
                placeholder="Write an update or reply to reporter…"
                className="w-full px-3 py-2 rounded-xl border border-surface-border dark:border-white/[0.1]
                           bg-surface-subtle dark:bg-gray-800/70 text-sm text-gray-900 dark:text-white
                           placeholder:text-gray-400 dark:placeholder:text-gray-500
                           resize-none focus:outline-none focus:border-orange-400 dark:focus:border-orange-500/50 transition-colors"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-gray-400 dark:text-gray-500 hidden sm:inline">
                  Ctrl + Enter to post
                </span>
                <button
                  type="button"
                  disabled={postingComment || !newComment.trim()}
                  onClick={handlePostComment}
                  className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl
                             bg-orange-500 hover:bg-orange-600 active:bg-orange-700
                             text-white text-xs font-semibold shadow-sm shadow-orange-500/20
                             transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {postingComment ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Send size={13} />
                  )}
                  <span>{postingComment ? "Posting…" : "Post Comment"}</span>
                </button>
              </div>
            </div>
          </aside>
        </div>,
          document.body
        )}
    </div>
  );
}
