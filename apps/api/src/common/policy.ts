import type { Principal } from "@pacd/contracts";

export function canReadOwnedOrAdmin(actor: Principal, ownerSub: string): boolean {
  return actor.id === ownerSub || actor.role === "ADMIN";
}

export function canAssignWork(actor: Principal, assigneeSub: string): boolean {
  return actor.id === assigneeSub || actor.role === "ADMIN";
}

export function canDecideSubmission(actor: Principal, ownerSub: string): boolean {
  return actor.role === "ADMIN" && actor.id !== ownerSub;
}
