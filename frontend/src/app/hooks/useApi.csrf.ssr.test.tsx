/**
 * @jest-environment node
 *
 * hooks/useApi.csrf.ssr.test.tsx
 *
 * getCsrfToken on the server: no document exists, so no token is read.
 */

import { getCsrfToken } from "./useApi";

it("returns null for CSRF token in SSR context", async () => {
  expect(typeof document).toBe("undefined");
  await expect(getCsrfToken()).resolves.toBeNull();
});
