import type { Notification, Principal } from "@pacd/contracts";
import { Button, Dialog, IconButton, StatusBadge } from "@pacd/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BriefcaseBusiness,
  Gauge,
  Menu,
  CircleHelp,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  ShieldCheck,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";

import { addBasePath, normalizeBasePath } from "../lib/base-path";
import { getNavigation } from "../lib/navigation";
import { apiClient } from "../lib/api-client";

const logoSource = addBasePath("/logo_left.png", normalizeBasePath(import.meta.env.BASE_URL));

const icons: Record<string, ReactNode> = {
  accounts: <UsersRound aria-hidden="true" size={18} />,
  audit: <ShieldCheck aria-hidden="true" size={18} />,
  notifications: <Bell aria-hidden="true" size={18} />,
  overview: <Gauge aria-hidden="true" size={18} />,
  profile: <UserRound aria-hidden="true" size={18} />,
  submissions: <ReceiptText aria-hidden="true" size={18} />,
  work: <BriefcaseBusiness aria-hidden="true" size={18} />,
};

export function AppShell({
  activePage,
  children,
  onNavigate,
  onOpenNotification,
  onSignOut,
  principal,
}: {
  activePage: string;
  children: ReactNode;
  onNavigate: (page: string) => void;
  onOpenNotification: (notification: Notification) => void;
  onSignOut: () => void;
  principal: Principal;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCompact, setSidebarCompact] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const queryClient = useQueryClient();
  const notifications = useQuery({ queryKey: ["notifications"], queryFn: () => apiClient.notifications(), refetchInterval: false });
  const markRead = useMutation({ mutationFn: apiClient.markNotificationRead, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }) });
  const removeNotification = useMutation({ mutationFn: apiClient.deleteNotification, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }) });
  const navigation = getNavigation(principal);
  const notificationRows = notifications.data?.data ?? [];
  const unreadCount = notificationRows.filter((item) => item.readAt === null).length;

  function openNotification(item: Notification) {
    if (!item.readAt) markRead.mutate(item.id);
    setNotificationsOpen(false);
    onOpenNotification(item);
  }

  function followNavigation(event: ReactMouseEvent<HTMLAnchorElement>, pageId: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(pageId);
    setMobileOpen(false);
  }

  const sidebar = (
    <>
      <div className={`sidebar-brand-section flex h-14 items-center ${sidebarCompact ? "justify-center px-2" : "px-4 pr-14 lg:pr-4"}`}>
        <img alt="PACD" className={`brand-logo h-auto max-w-full ${sidebarCompact ? "w-10 object-cover object-left" : "w-28"}`} src={logoSource} />
      </div>
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
        {!sidebarCompact ? <p className="type-overline px-2 pb-2 text-white/55">Workspace</p> : null}
        <ul className="space-y-1">
          {navigation.map((item) => (
            <li key={item.id}>
              <a
                aria-current={activePage === item.id ? "page" : undefined}
                className={`sidebar-nav-link interactive-control type-body flex min-h-9 w-full items-center rounded-[var(--radius-control)] py-1.5 text-left font-medium ${sidebarCompact ? "justify-center px-2" : "gap-3 px-3"} ${activePage === item.id ? "sidebar-nav-link-active text-white" : "text-white/75 hover:text-white"}`}
                href={item.path}
                onClick={(event) => followNavigation(event, item.id)}
                title={sidebarCompact ? item.label : undefined}
              >
                {icons[item.id]}
                {!sidebarCompact ? <span>{item.label}</span> : <span className="sr-only">{item.label}</span>}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="hidden border-t border-white/10 p-3 lg:block"><button className={`sidebar-nav-link interactive-control flex min-h-9 w-full items-center rounded-[var(--radius-control)] text-white/70 hover:text-white ${sidebarCompact ? "justify-center" : "gap-3 px-3"}`} onClick={()=>setSidebarCompact((current)=>!current)} title={sidebarCompact?"Expand sidebar":"Collapse sidebar"} type="button">{sidebarCompact?<PanelLeftOpen aria-hidden="true" size={18}/>:<PanelLeftClose aria-hidden="true" size={18}/>} {!sidebarCompact?<span className="type-body">Collapse</span>:null}</button></div>
    </>
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)]">
      <aside className={`app-sidebar fixed inset-y-0 left-0 z-30 hidden flex-col transition-[width] duration-200 lg:flex ${sidebarCompact?"w-16":"w-56"}`}>{sidebar}</aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close navigation" className="absolute inset-0 bg-[var(--navy-950)]/50" onClick={() => setMobileOpen(false)} type="button" />
          <aside className="app-sidebar relative flex h-full w-72 flex-col shadow-xl">
            <IconButton className="absolute right-3 top-3 bg-white/80" label="Close navigation" onClick={() => setMobileOpen(false)}>
              <X aria-hidden="true" size={19} />
            </IconButton>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className={`transition-[padding] duration-200 ${sidebarCompact?"lg:pl-16":"lg:pl-56"}`}>
        <header className="app-topbar sticky top-0 z-20 flex h-14 items-center justify-between px-3 sm:px-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <IconButton className="lg:hidden" label="Open navigation" onClick={() => setMobileOpen(true)}>
              <Menu aria-hidden="true" size={19} />
            </IconButton>
            <p className="topbar-title">PACD Dashboard</p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <IconButton label="Help" onClick={() => setHelpOpen(true)}>
              <CircleHelp aria-hidden="true" size={18} />
            </IconButton>
            <div className="relative">
              <IconButton
                aria-expanded={notificationsOpen}
                aria-haspopup="menu"
                className="topbar-notification-button"
                label="Notifications"
                onClick={() => setNotificationsOpen((current) => !current)}
              >
                <Bell aria-hidden="true" size={18} />
                {unreadCount ? <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-5 text-white">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
              </IconButton>
              {notificationsOpen ? <section aria-label="Notifications" className="notification-panel absolute right-0 top-11 z-40 w-[min(24rem,calc(100vw-2rem))] overflow-hidden">
                <div className="border-b border-[var(--border)] px-4 py-3"><p className="type-section-title text-[var(--navy-900)]">Notifications</p><p className="type-caption text-[var(--muted)]">{unreadCount ? `${unreadCount} new` : "All caught up"}</p></div>
                <div className="max-h-96 overflow-y-auto">
                  {notifications.isPending ? <p className="p-4 type-body text-[var(--muted)]">Loading...</p> : notificationRows.length === 0 ? <p className="p-4 type-body text-[var(--muted)]">No notifications yet.</p> : notificationRows.map((item) => <div className={`flex gap-2 border-b border-[var(--border)] p-2 last:border-0 ${item.readAt ? "bg-white" : "bg-red-50/60"}`} key={item.id}>
                    <button className="min-w-0 flex-1 rounded-lg p-2 text-left hover:bg-[var(--canvas)]" onClick={() => openNotification(item)} role="menuitem" type="button">
                      <span className="flex items-center gap-2"><StatusBadge label={item.subjectKind} tone={item.subjectKind === "WORK" ? "info" : item.subjectKind === "CLAIM" ? "success" : "warning"}/>{item.readAt ? null : <span aria-label="New" className="size-2 rounded-full bg-red-600"/>}</span>
                      <span className="mt-2 block type-body font-medium text-[var(--ink)]">{item.type === "WORK_ASSIGNED" ? "Work assigned" : item.type === "SUBMISSION_RECEIVED" ? "New claim or request" : "Claim or request updated"}</span>
                      <span className="type-caption text-[var(--muted)]">From {item.actorName} · {new Date(item.createdAt).toLocaleString()}</span>
                    </button>
                    <button aria-label="Delete notification" className="self-start rounded-md px-2 py-1 text-[var(--muted)] hover:bg-red-50 hover:text-[var(--danger)]" onClick={() => removeNotification.mutate(item.id)} type="button">×</button>
                  </div>)}
                </div>
              </section> : null}
            </div>
            <div className="type-label hidden size-9 place-items-center rounded-full border border-white/70 bg-[var(--navy-100)] font-medium text-[var(--navy-900)] sm:grid">
              {principal.displayName.split(" ").map((part) => part[0]).join("").slice(0, 2)}
            </div>
            <Button onClick={onSignOut} variant="ghost">Sign out</Button>
          </div>
        </header>
        <main className="mx-auto max-w-[1600px] px-3 py-3 sm:px-4 lg:px-5 lg:py-4">{children}</main>
      </div>
      <Dialog onClose={() => setHelpOpen(false)} open={helpOpen} title="How to use PACD Dashboard">
        <div className="space-y-4 type-body text-[var(--ink)]">
          <p><strong>Work:</strong> Create top-level or child work, set an approximate due date, and update your assigned status from the table. A parent can finish only after every child is done.</p>
          <p><strong>Claims & Requests:</strong> Use the plus button to submit an item and attach proof when needed. Open a table row to review its details and documents.</p>
          <p><strong>Notifications:</strong> The bell shows new activity. Select a notification to open the related work, claim, or request.</p>
          {principal.role === "ADMIN" ? <p><strong>Admin tools:</strong> Team manages accounts, Overview shows team activity, and Audit contains key recorded changes. Admins may edit work they created, but only its assignee may change status.</p> : null}
          <p><strong>Profile:</strong> Update your display name and, when hosted sign-in is enabled, change your password.</p>
        </div>
      </Dialog>
    </div>
  );
}
