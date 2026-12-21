import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Ticket, ClipboardList, CheckCircle,
  Layers, LogOut, ChevronDown, ChevronRight, Home,
  BookOpen, Inbox, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import logo from "../../assets/assetra_logo.png";

// Notifications removed — technician does not receive notifications
const MENU = [
  { label: "My Dashboard", icon: LayoutDashboard, href: "/technician/dashboard" },
  {
    label: "Tickets", icon: Ticket,
    children: [
      { label: "Assigned to Me",   icon: Inbox,         href: "/technician/tickets/assigned" },
      { label: "All Open Tickets", icon: ClipboardList, href: "/technician/tickets/open" },
      { label: "Resolved Tickets", icon: CheckCircle,   href: "/technician/tickets/resolved" },
    ],
  },
  {
    label: "Resources", icon: Layers,
    children: [
      { label: "View Resources", icon: BookOpen, href: "/technician/resources" },
    ],
  },
];

function NavItem({ item, collapsed }) {
  return (
    <NavLink to={item.href} end={item.href === "/"}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        `group flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150
        ${isActive && item.href !== "/"
          ? "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/10"
          : "text-gray-600 dark:text-gray-400 hover:bg-surface-muted dark:hover:bg-white/[0.06] hover:text-gray-900 dark:hover:text-gray-200"
        }`}>
      <item.icon size={15} className="shrink-0"/>
      {!collapsed && <span className="truncate flex-1">{item.label}</span>}
    </NavLink>
  );
}

function NavGroup({ group, collapsed }) {
  const [open, setOpen] = useState(true);
  const { pathname } = useLocation();
  const isGroupActive = group.children?.some((child) => pathname.startsWith(child.href));

  return (
    <div>
      <button onClick={() => !collapsed && setOpen((p) => !p)}
        title={collapsed ? group.label : undefined}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-all duration-150
          ${isGroupActive
            ? "text-orange-600 dark:text-orange-400"
            : "text-gray-500 dark:text-gray-400 hover:bg-surface-muted dark:hover:bg-white/[0.06] hover:text-gray-700 dark:hover:text-gray-200"
          }`}>
        <group.icon size={15}
          className={`shrink-0 ${isGroupActive ? "text-orange-500 dark:text-orange-400" : "text-gray-400 dark:text-gray-500"}`}/>
        {!collapsed && (
          <>
            <span className="flex-1 text-left">{group.label}</span>
            {open
              ? <ChevronDown  size={13} className="text-gray-400"/>
              : <ChevronRight size={13} className="text-gray-400"/>
            }
          </>
        )}
      </button>
      {open && !collapsed && (
        <div className="mt-0.5 ml-4 pl-3 border-l border-gray-200 dark:border-white/[0.08] space-y-0.5">
          {group.children.map((child) => <NavItem key={child.href} item={child} collapsed={collapsed}/>)}
        </div>
      )}
    </div>
  );
}

export default function TechnicianSidebar({ open, collapsed, onCollapsedChange }) {
  const { logout } = useAuth();
  const navigate   = useNavigate();

  const handleLogout = () => { logout(); navigate("/"); };

  return (
    <aside className={`fixed top-0 left-0 z-30 h-screen bg-white dark:bg-gray-900
        border-r border-surface-border dark:border-white/[0.06] flex flex-col
        transition-all duration-300 ease-in-out
        ${collapsed ? "w-16" : "w-64"}
        ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}>

      <div className={`flex items-center px-3 py-4 border-b border-surface-border dark:border-white/[0.06]
        ${collapsed ? "flex-col gap-3 justify-center" : "justify-between gap-3"}`}>
        <img src={logo} alt="Assetra" className="h-9 w-9 object-contain shrink-0 rounded-xl"/>
        {!collapsed && (
          <div className="flex-1 overflow-hidden">
            <p className="text-gray-900 dark:text-white font-semibold text-base leading-tight truncate">Assetra</p>
            <p className="text-orange-500 dark:text-orange-400 text-[11px] font-medium tracking-wide uppercase truncate">Technician Portal</p>
          </div>
        )}
        <button onClick={() => onCollapsedChange((p) => !p)}
          className="p-1.5 rounded-lg hover:bg-surface-muted dark:hover:bg-white/[0.08] transition-colors shrink-0">
          {collapsed
            ? <PanelLeftOpen  size={16} className="text-gray-400"/>
            : <PanelLeftClose size={16} className="text-gray-400"/>
          }
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5
        [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {MENU.map((item) =>
          item.children
            ? <NavGroup key={item.label} group={item} collapsed={collapsed}/>
            : <NavItem  key={item.href}  item={item}  collapsed={collapsed}/>
        )}
      </nav>

      <div className="px-2 py-3 border-t border-surface-border dark:border-white/[0.06] space-y-0.5">
        <NavLink to="/" end
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium
                     text-gray-600 dark:text-gray-400
                     hover:bg-surface-muted dark:hover:bg-white/[0.06] transition-all duration-150">
          <Home size={15} className="shrink-0"/>
          {!collapsed && <span className="truncate flex-1">Go to Home</span>}
        </NavLink>
        <button onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium
                     text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all duration-150">
          <LogOut size={15} className="shrink-0"/>
          {!collapsed && <span className="truncate flex-1 text-left">Logout</span>}
        </button>
      </div>

      {!collapsed && (
        <div className="px-5 py-3 border-t border-gray-100 dark:border-white/[0.04]">
          <p className="text-[11px] text-gray-400 dark:text-gray-500">v1.0.0 · IT3030 PAF 2026</p>
        </div>
      )}
    </aside>
  );
}