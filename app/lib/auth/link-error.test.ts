import { describe, expect, it } from "vitest";
import { linkErrorMessage } from "./link-error";

describe("linkErrorMessage", () => {
  it("explains a link opened in the wrong browser or already used", () => {
    expect(linkErrorMessage("link_invalid")).toContain("different browser");
    expect(linkErrorMessage("missing_code")).toContain("expired");
  });
  it("shows nothing for no error or an unknown one", () => {
    expect(linkErrorMessage(null)).toBeNull();
    expect(linkErrorMessage("<b>hello</b>")).toBeNull();
  });
});
