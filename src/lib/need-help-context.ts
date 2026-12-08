"use client";

export interface VassgoHelpContextState {
  /** Override sub-state for multi-step routes (/login, /signup, /app/landlord/listings/new) */
  screen?:
    | "home"
    | "login"
    | "create_account"
    | "otp"
    | "listing_step"
    | "listing_hidden";
  /** Human-readable source label saved on callback requests, e.g. "3/6 · Rent" or "Create account" */
  askedFrom?: string;
  /** Optional draft listing summary (e.g. "Draft · 2 BHK Flat · Vaishali Nagar") */
  draftListingSummary?: string;
}

const EVENT_NAME = "vassgo-need-help-context";

export function publishNeedHelpContext(state: VassgoHelpContextState | null): void {
  if (typeof window === "undefined") return;
  (window as unknown as Record<string, unknown>).__vassgoNeedHelpContext = state;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: state }));
}

export function subscribeNeedHelpContext(
  cb: (state: VassgoHelpContextState | null) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const existing = (window as unknown as Record<string, unknown>)
    .__vassgoNeedHelpContext as VassgoHelpContextState | null | undefined;
  if (existing !== undefined) {
    cb(existing);
  }
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<VassgoHelpContextState | null>;
    cb(custom.detail ?? null);
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}
