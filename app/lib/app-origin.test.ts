import { afterEach, expect, it, vi } from "vitest";
import { appOrigin } from "./app-origin";

afterEach(() => vi.unstubAllEnvs());
it("prefers a set address, then Render's, then the request", () => {
  vi.stubEnv("APP_URL", ""); vi.stubEnv("RENDER_EXTERNAL_URL", "");
  expect(appOrigin("http://localhost:3000/x")).toBe("http://localhost:3000");
  vi.stubEnv("RENDER_EXTERNAL_URL", "https://control.onrender.com");
  expect(appOrigin("http://localhost:10000")).toBe("https://control.onrender.com");
  vi.stubEnv("APP_URL", "https://my.example/");
  expect(appOrigin("http://localhost:10000")).toBe("https://my.example");
});
