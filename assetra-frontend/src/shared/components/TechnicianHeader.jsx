import {
  Sun,
  Moon,
  Bell,
  Search,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  User,
  Inbox,
  ClipboardList,
  CheckCircle,
  BookOpen,
  LayoutDashboard,
  LogOut,
  Loader2,
  CornerDownLeft,
} from "lucide-react";
import { useTheme } from "../../shared/context/ThemeContext";
import { useAuth } from "../../shared/context/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  getUserDisplayName,
  getUserAvatar,
  getUserEmail,
} from "../../shared/utils/userHelpers";
import { getAllTickets } from "../../incident/api/ticketApi";
import axios from "axios";

const QUICK_PAGES = [
  {
    label: "My Dashboard",
    section: "Overview",
    href: "/technician/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Assigned to Me",
    section: "Tickets",
    href: "/technician/tickets/assigned",
    icon: Inbox,
  },
  {
    label: "All Open Tickets",
    section: "Tickets",
    href: "/technician/tickets/open",
    icon: ClipboardList,
  },
  {
    label: "Resolved Tickets",
    section: "Tickets",
    href: "/technician/tickets/resolved",
    icon: CheckCircle,
  },
  {
    label: "View Resources",
    section: "Resources",
    href: "/technician/resources",
    icon: BookOpen,
  },
  {
    label: "Notifications",
    section: "Technician Portal",
    href: "/technician/notifications",
    icon: Bell,
  },
  {
    label: "My Profile",
    section: "Account",
    href: "/technician/account/profile",
    icon: User,
  },
];

const PRIORITY_BADGE = {
  CRITICAL:
    "bg-red-50 text-red-600 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30",
  HIGH: "bg-orange-50 text-orange-600 border-orange-200 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30",
  MEDIUM:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  LOW: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
};

function getPageMeta(pathname) {
  if (pathname === "/technician/dashboard") {
    return { section: "Technician Portal", title: "My Dashboard" };
  }
  if (pathname === "/technician/tickets/assigned") {
    return { section: "Tickets", title: "Assigned to Me" };
  }
  if (pathname === "/technician/tickets/open") {
    return { section: "Tickets", title: "All Open Tickets" };
  }
  if (pathname === "/technician/tickets/resolved") {
    return { section: "Tickets", title: "Resolved Tickets" };
  }
  if (pathname.startsWith("/technician/tickets/")) {
    return { section: "Tickets", title: "Ticket Details" };
  }
  if (pathname.startsWith("/technician/resources")) {
    return { section: "Resources", title: "View Resources" };
  }
  if (pathname.startsWith("/technician/notifications")) {
    return { section: "Technician Portal", title: "Notifications" };
  }
  if (pathname.startsWith("/technician/account/profile")) {
    return { section: "Account", title: "My Profile" };
  }
  return { section: "Technician Portal", title: "Workspace" };
}

function formatShortId(id) {
  if (!id) return "TKT";
  return `AST-${String(id).replace(/-/g, "").toUpperCase().slice(0, 4)}`;
}

export default function TechnicianHeader({ onMenuClick }) {
  const { theme, toggleTheme } = useTheme();
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tickets, setTickets] = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsError, setTicketsError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  const displayName = getUserDisplayName(user);
  const avatarUrl = getUserAvatar(user);
  const userEmail = getUserEmail(user);
  const firstLetter = (displayName?.[0] || "T").toUpperCase();
  const pageMeta = getPageMeta(pathname);

  const isMac =
    typeof navigator !== "undefined" &&
    /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

  // Close profile dropdown on outside click
  useEffect(() => {
    if (!dropdownOpen) return;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [dropdownOpen]);

  // Fetch unread notification count for badge (respecting saved preferences)
  useEffect(() => {
    if (!token) return;
    let active = true;
    const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:8082/api";

    const typeToCategory = {
      BOOKING_APPROVED: "BOOKING",
      BOOKING_REJECTED: "BOOKING",
      TICKET_UPDATED: "TICKET",
      COMMENT_ADDED: "COMMENT",
    };

    const loadUnread = () => {
      let prefs = { BOOKING: true, TICKET: true, COMMENT: true };
      try {
        const saved = localStorage.getItem(
          `assetra-notif-prefs-${user?.id ?? "guest"}`
        );
        if (saved) prefs = { ...prefs, ...JSON.parse(saved) };
      } catch {
        // ignore storage errors
      }

      axios
        .get(`${API}/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then((res) => {
          if (!active || !Array.isArray(res.data)) return;
          const count = res.data.filter((n) => {
            const cat = typeToCategory[n.type];
            return !n.read && (cat ? prefs[cat] !== false : true);
          }).length;
          setUnreadCount(count);
        })
        .catch(() => {
          if (active) setUnreadCount(0);
        });
    };

    loadUnread();
    window.addEventListener("assetra-notifications-updated", loadUnread);
    window.addEventListener("focus", loadUnread);
    return () => {
      active = false;
      window.removeEventListener("assetra-notifications-updated", loadUnread);
      window.removeEventListener("focus", loadUnread);
    };
  }, [token, pathname, user?.id]);

  const openSearch = () => {
    setDropdownOpen(false);
    setQuery("");
    setActiveIndex(0);
    setTicketsLoading(true);
    setTicketsError(false);
    setSearchOpen(true);

    getAllTickets()
      .then((res) => {
        setTickets(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        setTickets([]);
        setTicketsError(true);
      })
      .finally(() => {
        setTicketsLoading(false);
      });
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
    setActiveIndex(0);
  };

  // Global keyboard shortcuts: Cmd/Ctrl+K to open search, Escape to close overlays
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (searchOpen) {
          closeSearch();
        } else {
          openSearch();
        }
      } else if (e.key === "Escape") {
        closeSearch();
        setDropdownOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchOpen]);

  // Focus input when the search palette opens
  useEffect(() => {
    if (!searchOpen) return;
    const focusTimer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => clearTimeout(focusTimer);
  }, [searchOpen]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QUICK_PAGES;
    return QUICK_PAGES.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.section.toLowerCase().includes(q)
    );
  }, [query]);

  const filteredTickets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? tickets.filter((t) => {
          const shortId = formatShortId(t.id).toLowerCase();
          return (
            shortId.includes(q) ||
            String(t.id || "").toLowerCase().includes(q) ||
            String(t.category || "").toLowerCase().includes(q) ||
            String(t.description || "").toLowerCase().includes(q) ||
            String(t.priority || "").toLowerCase().includes(q) ||
            String(t.status || "").toLowerCase().includes(q)
          );
        })
      : tickets.filter(
          (t) =>
            t.assignedTo === user?.id ||
            (t.status === "OPEN" && !t.assignedTo)
        );
    return list.slice(0, 6);
  }, [tickets, query, user?.id]);

  const results = useMemo(() => {
    const items = [];
    filteredPages.forEach((p) =>
      items.push({ kind: "page", key: `page-${p.href}`, data: p })
    );
    filteredTickets.forEach((t) =>
      items.push({ kind: "ticket", key: `ticket-${t.id}`, data: t })
    );
    return items;
  }, [filteredPages, filteredTickets]);

  const safeActiveIndex =
    results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  const handleSelectResult = (item) => {
    closeSearch();
    if (item.kind === "page") {
      navigate(item.data.href);
    } else {
      navigate(`/technician/tickets/${item.data.id}`);
    }
  };

  const handleSearchKeyDown = (e) => {
    if (results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = results[safeActiveIndex];
      if (target) handleSelectResult(target);
    }
  };

  const handleNavigateMenu = (href) => {
    setDropdownOpen(false);
    navigate(href);
  };

  const handleLogout = () => {
    setDropdownOpen(false);
    logout();
    navigate("/");
  };

  return (
    <>
      <header className="sticky top-0 z-10 h-16 flex items-center gap-3 sm:gap-4 px-4 sm:px-6 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md border-b border-surface-border dark:border-white/[0.06]">
        {/* Mobile sidebar trigger */}
        <button
          type="button"
          onClick={onMenuClick}
          className="lg:hidden p-2 -ml-1 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-surface-muted dark:hover:bg-white/[0.08] transition-colors shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu size={19} />
        </button>

        {/* Contextual breadcrumb title */}
        <div className="flex-1 min-w-0 flex items-center gap-2 text-sm">
          <span className="hidden sm:inline text-gray-400 dark:text-gray-500 font-medium truncate">
            {pageMeta.section}
          </span>
          <ChevronRight
            size={14}
            className="hidden sm:inline text-gray-300 dark:text-gray-600 shrink-0"
          />
          <span className="text-gray-900 dark:text-white font-semibold truncate">
            {pageMeta.title}
          </span>
        </div>

        {/* Search trigger (desktop) */}
        <button
          type="button"
          onClick={openSearch}
          className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-surface-subtle dark:bg-white/[0.04]
                     border border-surface-border dark:border-white/[0.08] w-60 text-sm text-gray-400 dark:text-gray-500
                     hover:border-orange-300 dark:hover:border-orange-500/40 hover:text-gray-600 dark:hover:text-gray-300
                     transition-colors"
          aria-label="Search tickets and pages"
        >
          <Search size={14} className="shrink-0" />
          <span className="truncate">Search tickets or pages…</span>
          <kbd className="ml-auto text-[10px] font-mono bg-white dark:bg-white/10 border border-surface-border dark:border-white/10 text-gray-500 dark:text-gray-400 rounded px-1.5 py-0.5 leading-none shrink-0">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>

        {/* Search trigger (mobile icon) */}
        <button
          type="button"
          onClick={openSearch}
          className="md:hidden p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-surface-muted dark:hover:bg-white/[0.08] transition-colors"
          aria-label="Search tickets and pages"
        >
          <Search size={18} />
        </button>

        {/* Notifications button */}
        <button
          type="button"
          onClick={() => navigate("/technician/notifications")}
          className="relative p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-surface-muted dark:hover:bg-white/[0.08] hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center leading-none ring-2 ring-white dark:ring-gray-900">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-surface-muted dark:hover:bg-white/[0.08] hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* User profile dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-expanded={dropdownOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2.5 pl-3 ml-1 border-l border-surface-border dark:border-white/[0.08] rounded-r-lg py-1 pr-1 hover:opacity-90 transition-opacity group"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-8 h-8 rounded-full object-cover ring-1 ring-surface-border dark:ring-white/10"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-orange-500 flex items-center justify-center text-white text-xs font-semibold shrink-0">
                {firstLetter}
              </div>
            )}
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-sm font-semibold text-gray-800 dark:text-white max-w-[140px] truncate">
                {displayName}
              </p>
              <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                Technician
              </p>
            </div>
            <ChevronDown
              size={14}
              className={`text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-200 transition-transform duration-200 ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <div
              role="menu"
              className="absolute right-0 top-12 w-56 bg-white dark:bg-gray-900 rounded-xl border border-surface-border dark:border-white/10 shadow-lg shadow-black/5 dark:shadow-black/30 z-50 overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-surface-border dark:border-white/[0.08]">
                <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                  {displayName}
                </p>
                {userEmail && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                    {userEmail}
                  </p>
                )}
              </div>

              <div className="py-1.5 px-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigateMenu("/technician/account/profile")}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-gray-700 dark:text-gray-200 hover:bg-surface-muted dark:hover:bg-white/[0.06] transition-colors"
                >
                  <User size={15} className="text-gray-400" />
                  <span>My Profile</span>
                </button>
              </div>

              <div className="border-t border-surface-border dark:border-white/[0.08] py-1.5 px-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                  <LogOut size={15} />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Quick Search Command Palette */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/40 backdrop-blur-[2px]"
          onClick={closeSearch}
          role="dialog"
          aria-modal="true"
          aria-label="Quick search"
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-gray-900 border border-surface-border dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Input row */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-surface-border dark:border-white/[0.08]">
              <Search size={17} className="text-gray-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search tickets by ID, category, status, or jump to a page…"
                className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveIndex(0);
                  }}
                  className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-surface-muted dark:hover:bg-white/[0.06]"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={closeSearch}
                className="text-[11px] font-medium text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 px-1.5 py-0.5 rounded border border-surface-border dark:border-white/10"
              >
                Esc
              </button>
            </div>

            {/* Results list */}
            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-2">
              {filteredPages.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    Pages
                  </p>
                  <div className="space-y-0.5">
                    {filteredPages.map((page, idx) => {
                      const PageIcon = page.icon;
                      const isSelected = safeActiveIndex === idx;
                      return (
                        <button
                          key={page.href}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            handleSelectResult({ kind: "page", data: page })
                          }
                          className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm transition-colors text-left ${
                            isSelected
                              ? "bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400"
                              : "text-gray-700 dark:text-gray-200 hover:bg-surface-muted dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          <PageIcon
                            size={15}
                            className={
                              isSelected
                                ? "text-orange-500 dark:text-orange-400"
                                : "text-gray-400"
                            }
                          />
                          <span className="font-medium flex-1 truncate">
                            {page.label}
                          </span>
                          <span className="text-xs text-gray-400 dark:text-gray-500">
                            {page.section}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between px-2.5 py-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    {query.trim() ? "Matching Tickets" : "Recent Tickets"}
                  </p>
                  {ticketsLoading && (
                    <Loader2 size={12} className="text-orange-500 animate-spin" />
                  )}
                </div>

                {ticketsError ? (
                  <p className="px-2.5 py-3 text-xs text-gray-500 dark:text-gray-400">
                    Could not load tickets right now. Check that the backend API
                    is running.
                  </p>
                ) : !ticketsLoading && filteredTickets.length === 0 ? (
                  <p className="px-2.5 py-3 text-xs text-gray-500 dark:text-gray-400">
                    {query.trim()
                      ? `No tickets match "${query.trim()}".`
                      : "No assigned or open tickets found."}
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {filteredTickets.map((ticket, i) => {
                      const resultIdx = filteredPages.length + i;
                      const isSelected = safeActiveIndex === resultIdx;
                      const badgeStyle =
                        PRIORITY_BADGE[ticket.priority] || PRIORITY_BADGE.MEDIUM;
                      return (
                        <button
                          key={ticket.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(resultIdx)}
                          onClick={() =>
                            handleSelectResult({ kind: "ticket", data: ticket })
                          }
                          className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-left transition-colors ${
                            isSelected
                              ? "bg-orange-50 dark:bg-orange-500/10"
                              : "hover:bg-surface-muted dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border uppercase shrink-0 ${badgeStyle}`}
                          >
                            {ticket.priority}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                              {ticket.category}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                              {formatShortId(ticket.id)} ·{" "}
                              {ticket.status?.replace("_", " ")}
                              {ticket.description
                                ? ` — ${ticket.description}`
                                : ""}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {filteredPages.length === 0 &&
                !ticketsLoading &&
                filteredTickets.length === 0 && (
                  <p className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                    No results found.
                  </p>
                )}
            </div>

            {/* Footer hints */}
            <div className="px-4 py-2 bg-surface-subtle dark:bg-white/[0.02] border-t border-surface-border dark:border-white/[0.06] flex items-center justify-between text-[11px] text-gray-400 dark:text-gray-500">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <kbd className="font-mono px-1 py-0.5 rounded bg-white dark:bg-white/10 border border-surface-border dark:border-white/10 text-[10px]">
                    ↑↓
                  </kbd>
                  navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <CornerDownLeft size={10} />
                  open
                </span>
              </div>
              <span>Esc to close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
