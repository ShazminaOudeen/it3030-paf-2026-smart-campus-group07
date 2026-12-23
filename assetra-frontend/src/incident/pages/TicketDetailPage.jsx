import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Copy,
  Check,
  Mail,
  Phone,
  Calendar,
  User,
  Pencil,
  Trash2,
  Send,
  Loader2,
  MessageSquare,
  Image as ImageIcon,
  AlertCircle,
  ChevronDown,
  FileText,
  X,
} from "lucide-react";
import { useAuth } from "../../shared/context/AuthContext";
import {
  getTicketById,
  getComments,
  addComment,
  updateComment,
  deleteComment,
  updateTicketStatus,
  getTechnicians,
} from "../api/ticketApi";

const STATUS_OPTIONS = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
const WORKFLOW_STEPS = [
  { key: "OPEN", label: "Open" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "CLOSED", label: "Closed" },
];

const STATUS_META = {
  OPEN: {
    label: "Open",
    dot: "bg-blue-400",
    badge:
      "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25",
  },
  IN_PROGRESS: {
    label: "In Progress",
    dot: "bg-[#F97316]",
    badge:
      "bg-[#F97316]/10 text-[#EA580C] dark:text-[#FB923C] border-[#F97316]/25",
  },
  RESOLVED: {
    label: "Resolved",
    dot: "bg-emerald-400",
    badge:
      "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  },
  CLOSED: {
    label: "Closed",
    dot: "bg-gray-400",
    badge:
      "bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-500/25",
  },
  REJECTED: {
    label: "Rejected",
    dot: "bg-red-400",
    badge: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25",
  },
};

const PRIORITY_META = {
  CRITICAL:
    "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25",
  HIGH: "bg-orange-500/10 text-[#EA580C] dark:text-[#FB923C] border-orange-500/25",
  MEDIUM:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
  LOW: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
};

function formatShortId(id) {
  if (!id) return "AST-0000";
  return `AST-${String(id).replace(/-/g, "").toUpperCase().slice(0, 4)}`;
}

function formatLongDate(date) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatCommentTime(date) {
  if (!date) return "";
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

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [techMap, setTechMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Comment composer & inline editing
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // Status & Resolution Notes editing
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  // Copy contact helper
  const [copiedContact, setCopiedContact] = useState(false);

  const canManage = user?.role === "TECHNICIAN" || user?.role === "ADMIN";

  useEffect(() => {
    let active = true;

    Promise.allSettled([
      getTicketById(id),
      getComments(id),
      getTechnicians(),
    ])
      .then(([tRes, cRes, techRes]) => {
        if (!active) return;

        if (tRes.status === "fulfilled" && tRes.value?.data) {
          setTicket(tRes.value.data);
          setNoteDraft(tRes.value.data.resolutionNotes || "");
        } else {
          setError("Failed to load ticket");
        }

        if (cRes.status === "fulfilled" && Array.isArray(cRes.value?.data)) {
          setComments(cRes.value.data);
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
  }, [id]);

  const assigneeName = useMemo(() => {
    if (!ticket?.assignedTo) return null;
    if (ticket.assignedTo === user?.id) {
      return user?.name || techMap[ticket.assignedTo] || "You";
    }
    return techMap[ticket.assignedTo] || "Assigned Technician";
  }, [ticket, techMap, user]);

  const attachments = useMemo(() => {
    const raw = ticket?.images || ticket?.attachments || [];
    return Array.isArray(raw) ? raw.slice(0, 3) : [];
  }, [ticket]);

  const handleStatusChange = async (nextStatus) => {
    if (!ticket || nextStatus === ticket.status) return;
    setUpdatingStatus(true);
    setError("");
    try {
      const res = await updateTicketStatus(id, {
        status: nextStatus,
        resolutionNotes: ticket.resolutionNotes || "",
      });
      setTicket((prev) => ({
        ...prev,
        ...(res?.data || {}),
        status: nextStatus,
      }));
    } catch {
      setError("Failed to update ticket status.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveNote = async () => {
    if (!ticket) return;
    setSavingNote(true);
    setError("");
    try {
      const res = await updateTicketStatus(id, {
        status: ticket.status,
        resolutionNotes: noteDraft,
      });
      setTicket((prev) => ({
        ...prev,
        ...(res?.data || {}),
        resolutionNotes: noteDraft,
      }));
      setEditingNote(false);
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2000);
    } catch {
      setError("Failed to save resolution notes.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await addComment(id, newComment.trim(), user?.id);
      setComments((prev) => [...prev, res.data]);
      setNewComment("");
    } catch {
      setError("Failed to add comment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSave = async (commentId) => {
    if (!editContent.trim()) return;
    setSavingEdit(true);
    setError("");
    try {
      const res = await updateComment(commentId, editContent.trim(), user?.id);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? res.data : c))
      );
      setEditingId(null);
      setEditContent("");
    } catch {
      setError("Failed to update comment.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (commentId) => {
    if (!confirm("Delete this comment?")) return;
    setDeletingId(commentId);
    setError("");
    try {
      await deleteComment(commentId, user?.id);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setError("Failed to delete comment.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyContact = async () => {
    if (!ticket?.contactDetails) return;
    try {
      await navigator.clipboard.writeText(ticket.contactDetails);
      setCopiedContact(true);
      setTimeout(() => setCopiedContact(false), 1600);
    } catch {
      // Clipboard API may be unavailable in some contexts
    }
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] -m-6 p-6 bg-surface-subtle dark:bg-[#0F1115] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 rounded-full border-2 border-[#F97316]/25 border-t-[#F97316] animate-spin" />
          <p className="text-xs font-medium text-gray-500 dark:text-[#9CA3AF]">
            Loading ticket details…
          </p>
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-[calc(100vh-4rem)] -m-6 p-6 bg-surface-subtle dark:bg-[#0F1115] flex flex-col items-center justify-center text-center">
        <p className="text-sm font-semibold text-gray-800 dark:text-[#F3F4F6]">
          Ticket not found.
        </p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-surface-border dark:border-[#262A34] bg-white dark:bg-[#161920] text-xs font-semibold text-gray-700 dark:text-[#F3F4F6] hover:border-[#F97316]/40 transition-colors"
        >
          <ArrowLeft size={14} />
          Back to Tickets
        </button>
      </div>
    );
  }

  const statusMeta = STATUS_META[ticket.status] || STATUS_META.OPEN;
  const priorityBadge = PRIORITY_META[ticket.priority] || PRIORITY_META.MEDIUM;
  const currentStepIndex = WORKFLOW_STEPS.findIndex(
    (s) => s.key === ticket.status
  );
  const isEmail = String(ticket.contactDetails || "").includes("@");

  return (
    <div className="min-h-[calc(100vh-4rem)] -m-6 p-6 bg-surface-subtle dark:bg-[#0F1115] transition-colors">
      <div className="max-w-[1200px] mx-auto space-y-5">
        {/* ── Breadcrumb ── */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-[#9CA3AF] hover:text-gray-900 dark:hover:text-[#F3F4F6] transition-colors group"
        >
          <ArrowLeft
            size={15}
            className="transition-transform group-hover:-translate-x-0.5"
          />
          <span>Back to Tickets</span>
        </button>

        {/* ── Error Banner ── */}
        {error && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[10px] bg-red-500/10 border border-red-500/25 text-sm text-red-600 dark:text-red-400">
            <span className="flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="opacity-75 hover:opacity-100"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* ── Main 2-Column Layout ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* ── Left Column (Main Content) ── */}
          <div className="lg:col-span-2 space-y-5">
            {/* 1. Ticket Header & Issue Card */}
            <section className="bg-white dark:bg-[#161920] border border-surface-border dark:border-[#262A34] rounded-[10px] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs font-medium text-gray-500 dark:text-[#9CA3AF] tabular-nums tracking-wide">
                  {formatShortId(ticket.id)}
                  {ticket.userName ? ` · ${ticket.userName}` : ""}
                </p>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusMeta.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                  {statusMeta.label}
                </span>
              </div>

              <h1 className="text-2xl font-bold text-gray-900 dark:text-[#F3F4F6] tracking-tight mt-2">
                {ticket.category}
              </h1>

              <p className="text-sm text-gray-700 dark:text-[#D1D5DB] leading-relaxed mt-4 whitespace-pre-wrap">
                {ticket.description}
              </p>

              {ticket.rejectionReason && (
                <div className="mt-5 p-4 rounded-[10px] bg-red-500/5 border border-red-500/20">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 mb-1">
                    Rejection Reason
                  </p>
                  <p className="text-sm text-red-700 dark:text-red-300">
                    {ticket.rejectionReason}
                  </p>
                </div>
              )}
            </section>

            {/* 2. Evidence Attachments Card */}
            <section className="bg-white dark:bg-[#161920] border border-surface-border dark:border-[#262A34] rounded-[10px] p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-[#F3F4F6] flex items-center gap-2">
                  <ImageIcon
                    size={15}
                    className="text-gray-400 dark:text-[#9CA3AF]"
                  />
                  <span>Evidence Attachments</span>
                </h2>
                <span className="text-xs font-medium text-gray-400 dark:text-[#9CA3AF] tabular-nums">
                  {attachments.length}
                </span>
              </div>

              {attachments.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {attachments.map((img, i) => {
                    const src =
                      typeof img === "string"
                        ? img
                        : img.url || img.filePath || "";
                    return (
                      <a
                        key={img.id || i}
                        href={src}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative aspect-[16/10] rounded-[10px] overflow-hidden border border-surface-border dark:border-[#262A34] bg-surface-muted dark:bg-[#0F1115]"
                      >
                        <img
                          src={src}
                          alt={`Evidence ${i + 1}`}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </a>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-3 flex items-center justify-center gap-2.5 py-6 px-4 rounded-[10px] border border-dashed border-surface-border dark:border-[#262A34] bg-surface-subtle/60 dark:bg-[#0F1115]/60 text-xs text-gray-500 dark:text-[#9CA3AF]">
                    <ImageIcon size={15} className="opacity-60 shrink-0" />
                    <span>No evidence attachments uploaded for this ticket.</span>
                  </div>
                </div>
              )}
            </section>

            {/* 3. Activity & Comments Section */}
            <section className="bg-white dark:bg-[#161920] border border-surface-border dark:border-[#262A34] rounded-[10px] p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-[#F3F4F6]">
                  Comments{" "}
                  <span className="text-gray-400 dark:text-[#9CA3AF] font-normal tabular-nums">
                    ({comments.length})
                  </span>
                </h2>
              </div>

              {/* Comments list / empty state */}
              {comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 px-4 rounded-[10px] border border-dashed border-surface-border dark:border-[#262A34] bg-surface-subtle/50 dark:bg-[#0F1115]/50 text-center">
                  <MessageSquare
                    size={18}
                    className="text-gray-400 dark:text-[#9CA3AF] opacity-70 mb-2"
                  />
                  <p className="text-xs text-gray-500 dark:text-[#9CA3AF]">
                    No comments yet — leave an update for the reporter.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-surface-border dark:divide-[#262A34]">
                  {comments.map((comment) => {
                    const isOwner = user?.id === comment.userId;
                    const authorName =
                      comment.authorName ||
                      (isOwner
                        ? user?.name || "You"
                        : techMap[comment.userId] || "Reporter");
                    const isEdited =
                      comment.updatedAt &&
                      comment.createdAt &&
                      comment.updatedAt !== comment.createdAt;

                    return (
                      <li
                        key={comment.id}
                        className="py-4 first:pt-0 last:pb-0 flex items-start gap-3"
                      >
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5 ${
                            isOwner
                              ? "bg-[#F97316]/15 text-[#EA580C] dark:text-[#FB923C]"
                              : "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                          }`}
                        >
                          {getInitials(authorName, isOwner ? "T" : "U")}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-gray-900 dark:text-[#F3F4F6]">
                                {authorName}
                              </span>
                              <span className="text-xs text-gray-400 dark:text-[#9CA3AF]">
                                {formatCommentTime(comment.createdAt)}
                                {isEdited && " · edited"}
                              </span>
                            </div>

                            {isOwner && editingId !== comment.id && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  title="Edit comment"
                                  onClick={() => {
                                    setEditingId(comment.id);
                                    setEditContent(comment.content);
                                  }}
                                  className="p-1.5 rounded-md text-gray-400 dark:text-[#9CA3AF] hover:text-gray-900 dark:hover:text-[#F3F4F6] hover:bg-surface-muted dark:hover:bg-white/[0.06] transition-colors"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  title="Delete comment"
                                  disabled={deletingId === comment.id}
                                  onClick={() => handleDelete(comment.id)}
                                  className="p-1.5 rounded-md text-gray-400 dark:text-[#9CA3AF] hover:text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-40"
                                >
                                  {deletingId === comment.id ? (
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

                          {editingId === comment.id ? (
                            <div className="mt-2.5 space-y-2">
                              <textarea
                                value={editContent}
                                onChange={(e) => setEditContent(e.target.value)}
                                rows={2}
                                className="w-full px-3 py-2 rounded-[10px] border border-surface-border dark:border-[#262A34]
                                           bg-surface-subtle dark:bg-[#0F1115] text-sm text-gray-900 dark:text-[#F3F4F6]
                                           focus:outline-none focus:border-[#F97316] focus:ring-2 focus:ring-[#F97316]/20 resize-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={savingEdit || !editContent.trim()}
                                  onClick={() => handleEditSave(comment.id)}
                                  className="px-3 py-1.5 rounded-[8px] bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                  {savingEdit ? "Saving…" : "Save"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(null);
                                    setEditContent("");
                                  }}
                                  className="px-3 py-1.5 rounded-[8px] text-xs font-medium text-gray-500 dark:text-[#9CA3AF] hover:text-gray-900 dark:hover:text-[#F3F4F6] hover:bg-surface-muted dark:hover:bg-white/[0.06] transition-colors"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-sm text-gray-700 dark:text-[#D1D5DB] mt-1 leading-relaxed break-words">
                              {comment.content}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Comment Composer */}
              <div className="pt-4 border-t border-surface-border dark:border-[#262A34] space-y-3">
                <textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      handleAddComment();
                    }
                  }}
                  placeholder="Write an update or leave a note for the reporter…"
                  rows={3}
                  className="w-full px-3.5 py-3 rounded-[10px] border border-surface-border dark:border-[#262A34]
                             bg-surface-subtle dark:bg-[#0F1115] text-sm text-gray-900 dark:text-[#F3F4F6]
                             placeholder:text-gray-400 dark:placeholder:text-[#6B7280]
                             focus:outline-none focus:border-[#F97316] focus:ring-2 focus:ring-[#F97316]/25
                             transition-all resize-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-gray-400 dark:text-[#9CA3AF] hidden sm:inline">
                    Ctrl + Enter to post
                  </span>
                  <button
                    type="button"
                    onClick={handleAddComment}
                    disabled={submitting || !newComment.trim()}
                    className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px]
                               bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold
                               transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Send size={14} />
                    )}
                    <span>{submitting ? "Posting…" : "Post Comment"}</span>
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* ── Right Column (Sticky Sidebar) ── */}
          <aside className="lg:col-span-1 lg:sticky lg:top-6 space-y-5">
            {/* Status, Workflow & Metadata Card */}
            <div className="bg-white dark:bg-[#161920] border border-surface-border dark:border-[#262A34] rounded-[10px] divide-y divide-surface-border dark:divide-[#262A34]">
              {/* 1. Status & Workflow */}
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#9CA3AF]">
                    Status &amp; Workflow
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badge}`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`}
                    />
                    {statusMeta.label}
                  </span>
                </div>

                {canManage && (
                  <div className="relative">
                    <select
                      value={ticket.status}
                      disabled={updatingStatus}
                      onChange={(e) => handleStatusChange(e.target.value)}
                      aria-label="Update ticket status"
                      className="w-full appearance-none pl-3 pr-9 py-2 rounded-[10px] border border-surface-border dark:border-[#262A34]
                                 bg-surface-subtle dark:bg-[#0F1115] text-sm font-medium text-gray-900 dark:text-[#F3F4F6]
                                 focus:outline-none focus:border-[#F97316] focus:ring-2 focus:ring-[#F97316]/25
                                 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option
                          key={opt}
                          value={opt}
                          className="bg-white dark:bg-[#161920] text-gray-900 dark:text-[#F3F4F6]"
                        >
                          {STATUS_META[opt]?.label || opt}
                        </option>
                      ))}
                    </select>
                    {updatingStatus ? (
                      <Loader2
                        size={14}
                        className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#F97316] pointer-events-none"
                      />
                    ) : (
                      <ChevronDown
                        size={14}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#9CA3AF] pointer-events-none"
                      />
                    )}
                  </div>
                )}

                {/* Visual Workflow Stepper */}
                {ticket.status === "REJECTED" ? (
                  <p className="text-xs text-red-500 dark:text-red-400">
                    This ticket was rejected and removed from the active queue.
                  </p>
                ) : (
                  <div className="pt-1">
                    <div className="flex items-center">
                      {WORKFLOW_STEPS.map((step, idx) => {
                        const completed =
                          currentStepIndex > idx ||
                          (ticket.status === "CLOSED" && idx === 3);
                        const active = currentStepIndex === idx;
                        return (
                          <div
                            key={step.key}
                            className="flex items-center flex-1 last:flex-none"
                          >
                            <div
                              title={step.label}
                              className={`w-5 h-5 rounded-full flex items-center justify-center border text-[10px] font-bold shrink-0 transition-colors ${
                                completed
                                  ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-500"
                                  : active
                                  ? "bg-[#F97316] border-[#F97316] text-white"
                                  : "bg-surface-muted dark:bg-[#0F1115] border-surface-border dark:border-[#262A34] text-gray-400 dark:text-[#6B7280]"
                              }`}
                            >
                              {completed ? <Check size={11} /> : idx + 1}
                            </div>
                            {idx < WORKFLOW_STEPS.length - 1 && (
                              <div
                                className={`h-px flex-1 mx-1.5 transition-colors ${
                                  currentStepIndex > idx
                                    ? "bg-emerald-500/50"
                                    : "bg-surface-border dark:bg-[#262A34]"
                                }`}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      {WORKFLOW_STEPS.map((step, idx) => (
                        <span
                          key={step.key}
                          className={`text-[10px] font-medium ${
                            currentStepIndex === idx
                              ? "text-[#F97316]"
                              : currentStepIndex > idx
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-gray-400 dark:text-[#6B7280]"
                          }`}
                        >
                          {step.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Metadata List */}
              <div className="p-5 space-y-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#9CA3AF]">
                  Details
                </h2>

                <dl className="space-y-3.5 text-sm">
                  {/* Priority */}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-xs text-gray-500 dark:text-[#9CA3AF]">
                      Priority
                    </dt>
                    <dd>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide border ${priorityBadge}`}
                      >
                        {ticket.priority}
                      </span>
                    </dd>
                  </div>

                  {/* Reporter Contact */}
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs text-gray-500 dark:text-[#9CA3AF] pt-0.5 shrink-0">
                      Reporter Contact
                    </dt>
                    <dd className="flex items-center gap-1.5 min-w-0 justify-end">
                      {ticket.contactDetails ? (
                        <>
                          {isEmail ? (
                            <Mail
                              size={13}
                              className="text-gray-400 dark:text-[#9CA3AF] shrink-0"
                            />
                          ) : (
                            <Phone
                              size={13}
                              className="text-gray-400 dark:text-[#9CA3AF] shrink-0"
                            />
                          )}
                          <span className="text-xs font-medium text-gray-900 dark:text-[#F3F4F6] truncate">
                            {ticket.contactDetails}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyContact}
                            title="Copy contact"
                            aria-label="Copy reporter contact"
                            className="p-1 rounded text-gray-400 dark:text-[#9CA3AF] hover:text-gray-900 dark:hover:text-[#F3F4F6] hover:bg-surface-muted dark:hover:bg-white/[0.06] transition-colors shrink-0"
                          >
                            {copiedContact ? (
                              <Check size={12} className="text-emerald-500" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-gray-400 dark:text-[#6B7280]">
                          —
                        </span>
                      )}
                    </dd>
                  </div>

                  {/* Created Date */}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-xs text-gray-500 dark:text-[#9CA3AF]">
                      Created Date
                    </dt>
                    <dd className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-900 dark:text-[#F3F4F6]">
                      <Calendar
                        size={13}
                        className="text-gray-400 dark:text-[#9CA3AF]"
                      />
                      <span>{formatLongDate(ticket.createdAt)}</span>
                    </dd>
                  </div>

                  {/* Assigned Technician */}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-xs text-gray-500 dark:text-[#9CA3AF]">
                      Assigned To
                    </dt>
                    <dd>
                      {assigneeName ? (
                        <span className="inline-flex items-center gap-2 text-xs font-medium text-gray-900 dark:text-[#F3F4F6]">
                          <span className="w-5 h-5 rounded-full bg-[#F97316]/15 text-[#EA580C] dark:text-[#FB923C] flex items-center justify-center text-[10px] font-bold">
                            {getInitials(assigneeName, "T")}
                          </span>
                          <span>{assigneeName}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-gray-400 dark:text-[#9CA3AF]">
                          <User size={12} />
                          Unassigned
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* 3. Resolution Notes Card (Emerald Tint) */}
            <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-[10px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <FileText size={13} />
                  <span>Resolution Notes</span>
                </h2>

                <div className="flex items-center gap-2">
                  {noteSaved && !editingNote && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <Check size={11} />
                      Saved
                    </span>
                  )}
                  {canManage && !editingNote && (
                    <button
                      type="button"
                      onClick={() => {
                        setNoteDraft(ticket.resolutionNotes || "");
                        setEditingNote(true);
                      }}
                      title="Edit resolution notes"
                      aria-label="Edit resolution notes"
                      className="p-1 rounded-md text-emerald-600/80 dark:text-emerald-400/80 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors"
                    >
                      <Pencil size={13} />
                    </button>
                  )}
                </div>
              </div>

              {editingNote ? (
                <div className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Add resolution notes for this ticket…"
                    className="w-full px-3 py-2 rounded-[10px] border border-emerald-500/30 bg-white dark:bg-[#0F1115]
                               text-sm text-gray-900 dark:text-[#F3F4F6] placeholder:text-gray-400 dark:placeholder:text-[#6B7280]
                               focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20 resize-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNote(false);
                        setNoteDraft(ticket.resolutionNotes || "");
                      }}
                      className="px-3 py-1.5 rounded-[8px] text-xs font-medium text-gray-500 dark:text-[#9CA3AF] hover:bg-white/60 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingNote}
                      onClick={handleSaveNote}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {savingNote && (
                        <Loader2 size={12} className="animate-spin" />
                      )}
                      Save Note
                    </button>
                  </div>
                </div>
              ) : ticket.resolutionNotes ? (
                <p className="text-sm text-emerald-700 dark:text-emerald-400 leading-relaxed whitespace-pre-wrap">
                  {ticket.resolutionNotes}
                </p>
              ) : (
                <p className="text-xs italic text-emerald-700/60 dark:text-emerald-400/60">
                  No resolution notes added yet.
                </p>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
