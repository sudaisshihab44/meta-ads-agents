import { describe, expect, it } from "vitest";
import { appAddress, readOnlineAddress } from "./online-address";

const site = "https://abc123.supabase.co";
const good = "postgresql://postgres.abc123:[YOUR-PASSWORD]@aws-1-ap-south-1.pooler.supabase.com:5432/postgres";

describe("the online database address", () => {
  it("fills in the password, whatever characters it has", () => {
    const { ownerUrl } = readOnlineAddress(` ${good} `, "p@ss:/?#", site);
    expect(decodeURIComponent(new URL(ownerUrl).password)).toBe("p@ss:/?#");
    const app = new URL(appAddress(ownerUrl, "secret"));
    expect([app.username, app.password, app.host]).toEqual(["control_app.abc123", "secret", "aws-1-ap-south-1.pooler.supabase.com:5432"]);
  });
  it("refuses other kinds of address, other projects and other sites", () => {
    for (const bad of [good.replace(":5432", ":6543"), "postgresql://postgres:x@db.abc123.supabase.co:5432/postgres", good.replace("supabase.com", "supabase.com.evil.test"), good.replace("postgres.abc123", "postgres.other"), ""]) {
      expect(() => readOnlineAddress(bad, "x", site)).toThrow();
    }
    expect(() => readOnlineAddress(good, "", site)).toThrow("empty");
  });
});
