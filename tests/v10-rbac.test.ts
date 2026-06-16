import { describe, expect, test } from "bun:test";
import {
  roleSchema,
  sessionUserSchema,
  type SessionUser,
} from "../shared/contracts.ts";
import {
  ADMIN_ROLES,
  MENU_MANAGER_ROLES,
  ORDER_VIEWER_ROLES,
  canAccessResource,
  hasAllRoles,
  hasAnyRole,
  hasRole,
  isResourceOwner,
  normalizeRoles,
  requireAllRoles,
  requireAnyRole,
  requireCanAccessResource,
  requireRole,
} from "../shared/guards.ts";

const customer: SessionUser = {
  id: "customer-001",
  email: "customer@example.com",
  name: "Customer",
  roles: ["customer"],
};

const staff: SessionUser = {
  id: "staff-001",
  email: "staff@example.com",
  name: "Staff",
  roles: ["customer", "staff"],
};

const owner: SessionUser = {
  id: "owner-001",
  email: "owner@example.com",
  name: "Owner",
  roles: ["customer", "owner"],
};

const admin: SessionUser = {
  id: "admin-001",
  email: "admin@example.com",
  name: "Admin",
  roles: ["customer", "admin"],
};

function expectForbidden(fn: () => void): void {
  try {
    fn();
    throw new Error("Expected a forbidden Response to be thrown");
  } catch (error) {
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).status).toBe(403);
  }
}

describe("V10.3A RBAC contracts and guards", () => {
  test("role schema accepts only the five fixed roles", () => {
    expect(roleSchema.parse("customer")).toBe("customer");
    expect(roleSchema.parse("staff")).toBe("staff");
    expect(roleSchema.parse("chef")).toBe("chef");
    expect(roleSchema.parse("owner")).toBe("owner");
    expect(roleSchema.parse("admin")).toBe("admin");

    expect(() => roleSchema.parse("manager")).toThrow();
    expect(() => roleSchema.parse("superadmin")).toThrow();
  });

  test("session user schema includes at least one role", () => {
    const parsed = sessionUserSchema.parse({
      id: "user-001",
      email: "owner@example.com",
      name: "Owner",
      roles: ["customer", "owner"],
    });

    expect(parsed.roles).toEqual(["customer", "owner"]);
    expect(() =>
      sessionUserSchema.parse({
        id: "user-002",
        email: "empty@example.com",
        name: "Empty",
        roles: [],
      }),
    ).toThrow();
  });

  test("normalizeRoles keeps customer, removes invalid roles, removes duplicates, and returns stable order", () => {
    expect(normalizeRoles(["admin", "staff", "staff", "ghost"])).toEqual([
      "customer",
      "staff",
      "admin",
    ]);

    expect(normalizeRoles(undefined)).toEqual(["customer"]);
  });

  test("owner and admin can manage menu but customer cannot", () => {
    expect(hasRole(admin, "admin")).toBe(true);
    expect(hasAnyRole(owner, MENU_MANAGER_ROLES)).toBe(true);
    expect(hasAnyRole(admin, MENU_MANAGER_ROLES)).toBe(true);
    expect(hasAnyRole(customer, MENU_MANAGER_ROLES)).toBe(false);
  });

  test("admin-only and order viewer role groups match the V10 permission boundary", () => {
    expect(ADMIN_ROLES).toEqual(["admin"]);
    expect(ORDER_VIEWER_ROLES).toEqual(["staff", "chef", "owner", "admin"]);
    expect(hasAnyRole(staff, ORDER_VIEWER_ROLES)).toBe(true);
    expect(hasAnyRole(customer, ORDER_VIEWER_ROLES)).toBe(false);
  });

  test("hasAllRoles supports AND checks", () => {
    const multiRoleUser: SessionUser = {
      id: "multi-001",
      email: "multi@example.com",
      name: "Multi Role",
      roles: ["customer", "staff", "chef"],
    };

    expect(hasAllRoles(multiRoleUser, ["staff", "chef"])).toBe(true);
    expect(hasAllRoles(multiRoleUser, ["staff", "owner"])).toBe(false);
  });

  test("resource access allows owner or permitted management roles", () => {
    expect(isResourceOwner(customer, "customer-001")).toBe(true);
    expect(canAccessResource(customer, "customer-001")).toBe(true);
    expect(canAccessResource(customer, "someone-else")).toBe(false);
    expect(canAccessResource(staff, "someone-else")).toBe(true);
  });

  test("require helpers throw Response with 403 when access is denied", () => {
    expect(() => requireRole(admin, "admin")).not.toThrow();
    expect(() => requireAnyRole(owner, MENU_MANAGER_ROLES)).not.toThrow();
    expect(() => requireAllRoles(staff, ["customer", "staff"])).not.toThrow();
    expect(() => requireCanAccessResource(customer, "customer-001")).not.toThrow();

    expectForbidden(() => requireRole(customer, "admin"));
    expectForbidden(() => requireAnyRole(customer, MENU_MANAGER_ROLES));
    expectForbidden(() => requireAllRoles(staff, ["staff", "admin"]));
    expectForbidden(() => requireCanAccessResource(customer, "someone-else"));
  });
});
