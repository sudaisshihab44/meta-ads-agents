import { describe, expect, it } from "vitest";
import { otpErrorMessage } from "./otp-error";

describe("otpErrorMessage", () => {
  it("explains known reasons during local setup", () => {
    expect(otpErrorMessage("otp_disabled", true)).toContain("Users list");
  });
  it("names an unknown reason during local setup", () => {
    expect(otpErrorMessage("something_new", true)).toContain("something_new");
    expect(otpErrorMessage(undefined, true)).toContain("unknown");
  });
  it("never reveals the reason on a live site", () => {
    expect(otpErrorMessage("otp_disabled", false)).toBe(otpErrorMessage("over_request_rate_limit", false));
  });
});
