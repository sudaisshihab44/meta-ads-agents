import { describe, expect, it } from "vitest";
import { passwordErrorMessage } from "./password-error";

describe("passwordErrorMessage", () => {
  it("does not say whether the email or the password was wrong", () => {
    expect(passwordErrorMessage("invalid_credentials")).toContain("email and password do not match");
  });
  it("has a safe message for anything else", () => {
    expect(passwordErrorMessage(undefined)).toContain("Could not sign you in");
  });
});
