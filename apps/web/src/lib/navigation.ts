import type { Principal, Role } from "@pacd/contracts";

export interface NavigationItem { id: string; label: string; path: string; roles: ReadonlyArray<Role>; }

const navigation: ReadonlyArray<NavigationItem> = [
  { id: "overview", label: "Overview", path: "/dashboard", roles: ["ADMIN"] },
  { id: "work", label: "My Work", path: "/work", roles: ["USER", "ADMIN"] },
  { id: "submissions", label: "Claims & Requests", path: "/submissions", roles: ["USER", "ADMIN"] },
  { id: "accounts", label: "Team", path: "/accounts", roles: ["ADMIN"] },
  { id: "audit", label: "Audit", path: "/audit", roles: ["ADMIN"] },
  { id: "profile", label: "Profile", path: "/profile", roles: ["USER", "ADMIN"] },
];

export function getNavigation(principal: Principal): ReadonlyArray<NavigationItem> {
  return navigation.filter((item) => item.roles.includes(principal.role)).map((item) =>
    item.id === "work" && principal.role === "ADMIN" ? { ...item, label: "Work & Reports" } : item);
}

export function getNavigationPath(id: string, principal: Principal): string | null {
  return getNavigation(principal).find((item) => item.id === id)?.path ?? null;
}

export type RouteResolution =
  | { kind: "allowed"; pageId: string }
  | { kind: "forbidden" }
  | { kind: "not-found" }
  | { kind: "redirect"; path: string };

function normalizePath(pathname: string): string {
  if (pathname === "/") return pathname;
  return pathname.replace(/\/+$/, "") || "/";
}

export function resolveRoute(pathname: string, principal: Principal): RouteResolution {
  const path = normalizePath(pathname);
  if (path === "/" || path === "/login") return { kind: "redirect", path: principal.role === "ADMIN" ? "/dashboard" : "/work" };
  const matching = navigation.filter((item) => item.path === path);
  if (matching.length === 0) return { kind: "not-found" };
  const route = matching.find((item) => item.roles.includes(principal.role));
  return route ? { kind: "allowed", pageId: route.id } : { kind: "forbidden" };
}
