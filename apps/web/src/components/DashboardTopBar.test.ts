import { describe, expect, it } from "vitest";
import { isStoreAdminPath } from "./DashboardTopBar";

describe("isStoreAdminPath (the store admin's sidebar replaces the platform bar)", () => {
  it.each(["/dashboard/stores/abc", "/dashboard/stores/abc/", "/dashboard/stores/abc/orders", "/dashboard/stores/abc/orders/1/invoice", "/dashboard/stores/newer"])("%s is a store admin page", (p) => {
    expect(isStoreAdminPath(p)).toBe(true);
  });
  it.each(["/dashboard", "/dashboard/account", "/dashboard/stores/new", "/dashboard/stores/new/", "/dashboard/stores", "/platform"])("%s keeps the platform bar", (p) => {
    expect(isStoreAdminPath(p)).toBe(false);
  });
});
