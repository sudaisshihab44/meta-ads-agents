import { expect, it } from "vitest";
import { signUpErrorMessage } from "./signup-error";

it("explains sign-up problems in plain words", () => {
  expect(signUpErrorMessage("weak_password")).toContain("easy to guess");
  expect(signUpErrorMessage("over_email_send_rate_limit")).toContain("Wait");
  expect(signUpErrorMessage("something_new")).toBe(signUpErrorMessage(undefined));
});
