import type { AppCheckConfig } from "./policy.ts";

export interface AppCheckInitGuard {
  initialize: boolean;
  siteKey: string | null;
  status: "App Check not configured" | "App Check on";
  provider: "ReCaptchaEnterpriseProvider";
  isTokenAutoRefreshEnabled: true;
  useLimitedUseAppCheckTokens: false;
}

/** Decide whether initializeAppCheck runs. Missing key does not throw. */
export function appCheckInitGuard(config: AppCheckConfig): AppCheckInitGuard {
  const base = {
    provider: "ReCaptchaEnterpriseProvider" as const,
    isTokenAutoRefreshEnabled: true as const,
    useLimitedUseAppCheckTokens: false as const,
  };
  if (!config.active || !config.siteKey) {
    return { ...base, initialize: false, siteKey: null, status: "App Check not configured" };
  }
  return { ...base, initialize: true, siteKey: config.siteKey, status: "App Check on" };
}
