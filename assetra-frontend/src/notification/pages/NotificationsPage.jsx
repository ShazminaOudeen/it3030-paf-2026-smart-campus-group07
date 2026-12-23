import { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Bell,
  Check,
  CheckCircle2,
  XCircle,
  Wrench,
  MessageSquare,
  Calendar,
  Settings,
  RefreshCw,
  Trash2,
  Lock,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../../shared/context/AuthContext";

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:8082/api";

const TYPE_CONFIG = {
  BOOKING_APPROVED: {
    label: "Booking Approved",
    Icon: CheckCircle2,
    iconBg:
      "bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/25",
    labelColor: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
    category: "BOOKING",
  },
  BOOKING_REJECTED: {
    label: "Booking Rejected",
    Icon: XCircle,
    iconBg:
      "bg-red-50 text-red-600 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/25",
    labelColor: "text-red-600 dark:text-red-400",
    dot: "bg-red-500",
    category: "BOOKING",
  },
  TICKET_UPDATED: {
    label: "Ticket Updated",
    Icon: Wrench,
    iconBg:
      "bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25",
    labelColor: "text-blue-600 dark:text-blue-400",
    dot: "bg-blue-500",
    category: "TICKET",
  },
  COMMENT_ADDED: {
    label: "New Comment",
    Icon: MessageSquare,
    iconBg:
      "bg-orange-50 text-orange-600 border-orange-200 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/25",
    labelColor: "text-orange-600 dark:text-orange-400",
    dot: "bg-orange-500",
    category: "COMMENT",
  },
};

const PREF_CATEGORIES = [
  {
    key: "TICKET",
    label: "Ticket Updates",
    desc: "New tickets, assignments, and status changes",
    Icon: Wrench,
  },
  {
    key: "COMMENT",
    label: "Comment Alerts",
    desc: "New comments added to your tickets",
    Icon: MessageSquare,
  },
  {
    key: "BOOKING",
    label: "Booking Notifications",
    desc: "Approval and rejection updates for bookings",
    Icon: Calendar,
  },
];

const getPrefKey = (userId) => `assetra-notif-prefs-${userId ?? "guest"}`;

function loadPrefs(userId) {
  try {
    const saved = localStorage.getItem(getPrefKey(userId));
    return saved
      ? { BOOKING: true, TICKET: true, COMMENT: true, ...JSON.parse(saved) }
      : { BOOKING: true, TICKET: true, COMMENT: true };
  } catch {
    return { BOOKING: true, TICKET: true, COMMENT: true };
  }
}

function emitNotificationsUpdated() {
  window.dispatchEvent(new Event("assetra-notifications-updated"));
}

function timeAgo(dateStr) {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function NotificationCard({ notif, onOpen, onMarkRead, onDelete }) {
  const cfg = TYPE_CONFIG[notif.type] ?? {
    label: notif.type || "Notification",
    Icon: Bell,
    iconBg:
      "bg-surface-muted text-gray-600 border-surface-border dark:bg-white/[0.06] dark:text-gray-300 dark:border-white/[0.1]",
    labelColor: "text-gray-600 dark:text-gray-300",
    dot: "bg-orange-500",
  };
  const TypeIcon = cfg.Icon;
  const isClickable = notif.referenceType === "TICKET" && Boolean(notif.referenceId);

  return (
    <div
      onClick={() => isClickable && onOpen(notif)}
      className={`group relative flex items-start gap-3.5 p-4 rounded-2xl border transition-colors ${
        isClickable ? "cursor-pointer" : ""
      } ${
        notif.read
          ? "bg-white dark:bg-gray-900 border-surface-border dark:border-white/[0.08] hover:border-gray-300 dark:hover:border-white/[0.14]"
          : "bg-orange-50/40 dark:bg-orange-500/[0.06] border-orange-200/80 dark:border-orange-500/25 hover:border-orange-300 dark:hover:border-orange-500/40"
      }`}
    >
      <div
        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${cfg.iconBg}`}
      >
        <TypeIcon size={16} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-0.5">
          {!notif.read && (
            <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} />
          )}
          <span className={`text-xs font-semibold ${cfg.labelColor}`}>
            {cfg.label}
          </span>
          <span className="text-[11px] text-gray-400 dark:text-gray-500">
            {timeAgo(notif.createdAt)}
          </span>
        </div>
        <p className="text-sm text-gray-800 dark:text-gray-200 leading-relaxed">
          {notif.message}
        </p>
        {isClickable && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 mt-1.5 opacity-80 group-hover:opacity-100">
            <span>View ticket</span>
            <ArrowRight size={11} />
          </span>
        )}
      </div>

      <div
        className="flex items-center gap-1 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {!notif.read && (
          <button
            type="button"
            onClick={() => onMarkRead(notif.id)}
            title="Mark as read"
            aria-label="Mark as read"
            className="p-1.5 rounded-lg text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-400 transition-colors"
          >
            <Check size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(notif.id)}
          title="Delete notification"
          aria-label="Delete notification"
          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 dark:hover:text-red-400 transition-colors"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

function PreferencesPanel({ prefs, onChange }) {
  return (
    <div className="rounded-2xl border border-surface-border dark:border-white/[0.08] bg-white dark:bg-gray-900 p-5 shadow-sm space-y-4">
      <div>
        <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <Settings size={15} className="text-orange-500" />
          Notification Preferences
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Preferences are saved per account and update your badge count
          automatically.
        </p>
      </div>
      <div className="divide-y divide-surface-border dark:divide-white/[0.06]">
        {PREF_CATEGORIES.map((cat) => {
          const CatIcon = cat.Icon;
          return (
            <div
              key={cat.key}
              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-surface-subtle dark:bg-white/[0.05] border border-surface-border dark:border-white/[0.08] flex items-center justify-center text-gray-500 dark:text-gray-400 shrink-0">
                  <CatIcon size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                    {cat.label}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    {cat.desc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(prefs[cat.key])}
                aria-label={cat.label}
                onClick={() => onChange(cat.key, !prefs[cat.key])}
                className={`relative h-6 w-11 rounded-full transition-colors duration-200 shrink-0 ${
                  prefs[cat.key]
                    ? "bg-orange-500"
                    : "bg-gray-200 dark:bg-gray-700"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    prefs[cat.key] ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  const { token, user, loading: authLoading } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("ALL");
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState(() => loadPrefs(user?.id));

  const fetchNotifications = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data } = await axios.get(`${API}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = Array.isArray(data) ? data.filter(Boolean) : [];
      setNotifications(list);
    } catch (err) {
      if (err.response?.status === 401) {
        setError("Your session expired. Please sign in again to view notifications.");
        setNotifications([]);
      } else {
        setError("Failed to load notifications. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!authLoading) {
      fetchNotifications();
    }
  }, [authLoading, fetchNotifications]);

  const handlePrefChange = (category, value) => {
    const updated = { ...prefs, [category]: value };
    setPrefs(updated);
    localStorage.setItem(getPrefKey(user?.id), JSON.stringify(updated));
    emitNotificationsUpdated();
  };

  const filtered = notifications.filter((n) => {
    if (!n) return false;
    const cfg = TYPE_CONFIG[n.type];
    const categoryEnabled = cfg ? prefs[cfg.category] !== false : true;
    const tabMatch = activeTab === "ALL" || !n.read;
    return categoryEnabled && tabMatch;
  });

  const unreadCount = notifications.filter((n) => {
    if (!n) return false;
    const cfg = TYPE_CONFIG[n.type];
    return !n.read && (cfg ? prefs[cfg.category] !== false : true);
  }).length;

  const handleMarkRead = async (id) => {
    try {
      await axios.put(
        `${API}/notifications/${id}/read`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      emitNotificationsUpdated();
    } catch {
      setError("Failed to mark notification as read.");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await axios.put(
        `${API}/notifications/read-all`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      emitNotificationsUpdated();
    } catch {
      setError("Failed to mark all notifications as read.");
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`${API}/notifications/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      emitNotificationsUpdated();
    } catch {
      setError("Failed to delete notification.");
    }
  };

  const handleOpenNotification = async (notif) => {
    if (!notif.read) {
      await handleMarkRead(notif.id);
    }
    if (notif.referenceType === "TICKET" && notif.referenceId) {
      if (pathname.startsWith("/technician")) {
        navigate(`/technician/tickets/${notif.referenceId}`);
      } else if (pathname.startsWith("/admin")) {
        navigate("/admin/maintenance");
      } else {
        navigate(`/user/maintenance/${notif.referenceId}`);
      }
    }
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
      </div>
    );
  }

  if (!token) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-center">
        <div className="w-12 h-12 rounded-2xl bg-surface-muted dark:bg-white/[0.05] flex items-center justify-center text-gray-400">
          <Lock size={22} />
        </div>
        <p className="text-gray-500 dark:text-gray-400 text-sm">
          Please log in to view notifications.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-12 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
            Notifications
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/10 border border-orange-200/70 dark:border-orange-500/20 hover:bg-orange-100 dark:hover:bg-orange-500/20 transition-colors"
            >
              Mark all read
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPrefs((p) => !p)}
            title="Notification preferences"
            aria-label="Notification preferences"
            className={`p-2 rounded-lg border transition-colors ${
              showPrefs
                ? "bg-orange-500 border-orange-500 text-white"
                : "bg-white dark:bg-gray-900 border-surface-border dark:border-white/[0.1] text-gray-500 dark:text-gray-400 hover:border-orange-300 dark:hover:border-orange-500/40"
            }`}
          >
            <Settings size={15} />
          </button>
          <button
            type="button"
            onClick={fetchNotifications}
            title="Refresh notifications"
            aria-label="Refresh notifications"
            className="p-2 rounded-lg border bg-white dark:bg-gray-900 border-surface-border dark:border-white/[0.1] text-gray-500 dark:text-gray-400 hover:border-orange-300 dark:hover:border-orange-500/40 transition-colors"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {showPrefs && (
        <PreferencesPanel prefs={prefs} onChange={handlePrefChange} />
      )}

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-muted/80 dark:bg-gray-900 border border-surface-border dark:border-white/[0.08]">
        {["ALL", "UNREAD"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTab === tab
                ? "bg-white dark:bg-gray-800 text-orange-600 dark:text-orange-400 shadow-sm border border-surface-border dark:border-white/[0.08]"
                : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 border border-transparent"
            }`}
          >
            {tab === "ALL"
              ? "All"
              : `Unread${unreadCount > 0 ? ` (${unreadCount})` : ""}`}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 rounded-2xl border border-red-200 dark:border-red-500/25 bg-red-50/50 dark:bg-red-500/5 px-6 text-center">
          <p className="text-red-600 dark:text-red-400 text-sm font-medium">
            {error}
          </p>
          <button
            type="button"
            onClick={fetchNotifications}
            className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline"
          >
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 rounded-2xl border border-surface-border dark:border-white/[0.08] bg-white dark:bg-gray-900 text-center px-6">
          <div className="w-12 h-12 rounded-2xl bg-surface-muted dark:bg-white/[0.05] flex items-center justify-center text-gray-400">
            <Bell size={22} />
          </div>
          <p className="text-gray-800 dark:text-gray-200 text-sm font-semibold">
            {activeTab === "UNREAD"
              ? "No unread notifications"
              : "No notifications yet"}
          </p>
          <p className="text-gray-500 dark:text-gray-400 text-xs max-w-xs">
            {activeTab === "UNREAD"
              ? "You're all caught up!"
              : "Alerts for new tickets, assignments, status changes, and comments will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => (
            <NotificationCard
              key={n.id}
              notif={n}
              onOpen={handleOpenNotification}
              onMarkRead={handleMarkRead}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <p className="text-center text-xs text-gray-400 dark:text-gray-500">
          Showing {filtered.length} notification
          {filtered.length !== 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}
