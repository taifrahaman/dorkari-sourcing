import { test, expect } from "@playwright/test";
import {
  getAdapter,
  requireAdapter,
  listAdapters,
  listAdapterIds,
} from "@/lib/adapters/registry";

test("getAdapter returns undefined for unknown brand", () => {
  expect(getAdapter("nonexistent-brand")).toBeUndefined();
});

test("requireAdapter throws for unknown brand with helpful message", () => {
  expect(() => requireAdapter("nonexistent-brand")).toThrow(
    /Unknown brand adapter/,
  );
  expect(() => requireAdapter("nonexistent-brand")).toThrow(/Known adapters/);
});

test("listAdapters returns an array", () => {
  expect(Array.isArray(listAdapters())).toBe(true);
});

test("listAdapterIds returns an array", () => {
  expect(Array.isArray(listAdapterIds())).toBe(true);
});
