import { describe, expect, it } from "vitest";

import {
  parseLoginCredentials,
  isTokenResponse,
  isAuthenticatedUser,
  isTrustedOrigin,
} from "../../src/lib/auth-validation";

describe("login validation", () => {
  it("normalizes the email", () => {
    expect(
      parseLoginCredentials({
        email: " Analyst@Example.com ",
        password: "Password123!",
      }),
    ).toEqual({
      email: "analyst@example.com",
      password: "Password123!",
    });
  });

  it("preserves password whitespace", () => {
    expect(
      parseLoginCredentials({
        email: "analyst@example.com",
        password: " password ",
      })?.password,
    ).toBe(" password ");
  });

  it.each([
    null,
    {},
    [],
    { email: "invalid", password: "password" },
    { email: "user@example.com", password: "" },
    { email: "user@example.com", password: 123 },
    {
      email: "user@example.com",
      password: "a".repeat(1025),
    },
  ])("rejects invalid credentials %#", (input) => {
    expect(parseLoginCredentials(input)).toBeNull();
  });
});

describe("token validation", () => {
  it("accepts a bearer token response", () => {
    expect(
      isTokenResponse({
        access_token: "sample-token",
        token_type: "bearer",
      }),
    ).toBe(true);
  });

  it.each([
    null,
    {},
    { access_token: "", token_type: "bearer" },
    { access_token: "token", token_type: "invalid" },
    {
      access_token: "a".repeat(3501),
      token_type: "bearer",
    },
  ])("rejects invalid token responses %#", (input) => {
    expect(isTokenResponse(input)).toBe(false);
  });
});

describe("authenticated profile validation", () => {
  const user = {
    id: "test-user",
    email: "analyst@example.com",
    is_active: true,
    role: "analyst",
  };

  it.each(["admin", "analyst", "viewer"])(
    "accepts valid role %s",
    (role) => {
      expect(
        isAuthenticatedUser({ ...user, role }),
      ).toBe(true);
    },
  );

  it("rejects inactive accounts", () => {
    expect(
      isAuthenticatedUser({
        ...user,
        is_active: false,
      }),
    ).toBe(false);
  });

  it("rejects unknown roles", () => {
    expect(
      isAuthenticatedUser({
        ...user,
        role: "superuser",
      }),
    ).toBe(false);
  });

  it("rejects missing user identity", () => {
    expect(
      isAuthenticatedUser({
        ...user,
        id: "",
      }),
    ).toBe(false);
  });
});

describe("request origin validation", () => {
  const origin = "http://localhost:3000";

  it("accepts the configured origin", () => {
    expect(isTrustedOrigin(origin, origin)).toBe(true);
  });

  it("rejects a cross-origin request", () => {
    expect(
      isTrustedOrigin("https://example.com", origin),
    ).toBe(false);
  });

  it("rejects missing origin", () => {
    expect(isTrustedOrigin(null, origin)).toBe(false);
  });

  it("rejects a different port", () => {
    expect(
      isTrustedOrigin("http://localhost:3001", origin),
    ).toBe(false);
  });
});
