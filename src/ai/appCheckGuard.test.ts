import { describe, expect, it } from "vitest";
import { appCheckInitGuard } from "./appCheckGuard.ts";
import { appCheckDebugEnabled, DEFAULT_RECAPTCHA_SITE_KEY, readAppCheck } from "./policy.ts";

describe("App Check init guard", () => {
  it("initializes the Enterprise key before any model call would", () => {
    const guard = appCheckInitGuard(readAppCheck({}));
    expect(guard).toMatchObject({
      initialize: true,
      siteKey: DEFAULT_RECAPTCHA_SITE_KEY,
      provider: "ReCaptchaEnterpriseProvider",
      isTokenAutoRefreshEnabled: true,
      useLimitedUseAppCheckTokens: false,
    });
    expect(guard.siteKey).toBe("6Lf7MzouAAAAALVBobqoffyfa-wqPjeYXCmpNU9W");
  });

  it("lets VITE_RECAPTCHA_SITE_KEY override the baked-in key and ignores a placeholder", () => {
    expect(readAppCheck({ VITE_RECAPTCHA_SITE_KEY: "override-key" }).siteKey).toBe("override-key");
    expect(readAppCheck({ VITE_RECAPTCHA_SITE_KEY: "your-site-key" }).siteKey).toBe(DEFAULT_RECAPTCHA_SITE_KEY);
  });

  it("turns on the localhost debug exchange only for VITE_APPCHECK_DEBUG=true and never stores a token", () => {
    expect(appCheckDebugEnabled({})).toBe(false);
    expect(appCheckDebugEnabled({ VITE_APPCHECK_DEBUG: "false" })).toBe(false);
    expect(appCheckDebugEnabled({ VITE_APPCHECK_DEBUG: "true" })).toBe(true);
    expect(readAppCheck({ VITE_APPCHECK_DEBUG: "true", VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: "secret-token" }).debugToken).toBeNull();
  });
});
