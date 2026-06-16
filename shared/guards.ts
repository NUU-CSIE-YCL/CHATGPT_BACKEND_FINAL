import { roleSchema, type Role, type SessionUser } from "./contracts.ts";

export const ROLE_ORDER = [
  "customer",
  "staff",
  "chef",
  "owner",
  "admin",
] as const satisfies readonly Role[];

export const MENU_MANAGER_ROLES = [
  "owner",
  "admin",
] as const satisfies readonly Role[];
export const ORDER_VIEWER_ROLES = [
  "staff",
  "chef",
  "owner",
  "admin",
] as const satisfies readonly Role[];
export const ADMIN_ROLES = ["admin"] as const satisfies readonly Role[];

export function normalizeRoles(value: unknown): Role[] {
  const rawRoles = Array.isArray(value) ? value : [];
  const validRoleSet = new Set<Role>(["customer"]);

  for (const role of rawRoles) {
    if (roleSchema.safeParse(role).success) {
      validRoleSet.add(role as Role);
    }
  }

  return ROLE_ORDER.filter((role) => validRoleSet.has(role));
}

export function hasRole(user: SessionUser, role: Role): boolean {
  return normalizeRoles(user.roles).includes(role);
}

export function hasAnyRole(
  user: SessionUser,
  roles: readonly Role[],
): boolean {
  return roles.some((role) => hasRole(user, role));
}

export function hasAllRoles(
  user: SessionUser,
  roles: readonly Role[],
): boolean {
  return roles.every((role) => hasRole(user, role));
}

function forbiddenResponse(message: string): Response {
  return new Response(
    JSON.stringify({
      error: "Forbidden",
      message,
    }),
    {
      status: 403,
      headers: { "Content-Type": "application/json" },
    },
  );
}

export function requireRole(user: SessionUser, role: Role): void {
  if (hasRole(user, role)) return;
  throw forbiddenResponse(`Required role: ${role}`);
}

export function requireAnyRole(
  user: SessionUser,
  roles: readonly Role[],
): void {
  if (hasAnyRole(user, roles)) return;
  throw forbiddenResponse(`Required one of roles: ${roles.join(", ")}`);
}

export function requireAllRoles(
  user: SessionUser,
  roles: readonly Role[],
): void {
  if (hasAllRoles(user, roles)) return;
  throw forbiddenResponse(`Required all roles: ${roles.join(", ")}`);
}

export function isResourceOwner(
  user: SessionUser,
  resourceUserId: string,
): boolean {
  return user.id === resourceUserId;
}

export function canAccessResource(
  user: SessionUser,
  resourceUserId: string,
  managerRoles: readonly Role[] = ORDER_VIEWER_ROLES,
): boolean {
  return isResourceOwner(user, resourceUserId) || hasAnyRole(user, managerRoles);
}

export function requireCanAccessResource(
  user: SessionUser,
  resourceUserId: string,
  managerRoles: readonly Role[] = ORDER_VIEWER_ROLES,
): void {
  if (canAccessResource(user, resourceUserId, managerRoles)) return;
  throw forbiddenResponse(
    "You can only access your own resource unless you have a permitted management role.",
  );
}
