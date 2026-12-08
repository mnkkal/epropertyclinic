"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  Eye,
  IdCard,
  LockKeyhole,
  MapPinHouse,
  Maximize2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";


import {
  ADDRESS_SKIP_REASON_OPTIONS,
  IDENTITY_DOCUMENT_OPTIONS,
  IDENTITY_SKIP_REASON_OPTIONS,
  OTHER_DOCUMENT_OPTION_ID,
  OTHER_SKIP_REASON_ID,
  OWNERSHIP_DOCUMENT_OPTIONS,
  VERIFICATION_FILE_ACCEPT,
  documentCardFilename,
  documentPreviewTitle,
  emptyVerification,
  findVerificationIssues,
  firstIdentityIssue,
  firstOwnershipIssue,
  firstVerificationIssue,
  isAddressSkipReason,
  isIdentityComplete,
  isIdentityDocumentComplete,
  isIdentitySkipReason,
  isOwnershipComplete,
  isOwnershipDocumentComplete,
  isVerificationComplete,
  messageForRejection,
  rejectVerificationFile,
  type VerificationIssues,
  type VerificationOption,
  type VerificationSlot,
  resolveDocumentDeletion,
  labelForIdentityOption,
  labelForOwnershipOption,
} from "@/lib/verification-documents";
import type { PropertyVerification, VerificationDocumentRef } from "@/types";

/**
 * Brown is "an action you can still take"; green is reserved for a document
 * that is actually stored; rose is reserved for anything the owner must fix.
 * Defining the three here keeps every button, badge and message in this step
 * on the same three-colour system instead of drifting apart per component.
 */
const UPLOAD_BUTTON_CLASS =
  "w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl " +
  "border-2 border-[#51A7B0] bg-white text-[#51A7B0] text-xs font-black " +
  "hover:bg-[#EAF6F7] active:bg-[#FBE2D9] transition-colors " +
  "disabled:opacity-60 disabled:cursor-not-allowed";

/** Brown mark beside a section heading. Identical for both sections. */
const SECTION_ICON_CLASS =
  "w-7 h-7 shrink-0 rounded-xl bg-[#F7E7D9] border border-[#EBD3BE] flex items-center justify-center";

/** The one accessible destructive colour, matching the rest of the site. */
const INLINE_ERROR_CLASS =
  "text-[11px] font-bold text-rose-700 flex items-start gap-1.5";

/* ═══════════════════════════════════════════════════════════════════════════
   STATE
   The wizard owns this so Step 5 survives a trip back to Pricing and forward
   again: selections, document ids and the family-member choice are all held
   above the step, exactly like the room photos in Step 3.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Step 5 is one wizard step presented as two internal screens. */
export type VerificationScreen = 1 | 2;

export interface PropertyVerificationController {
  value: PropertyVerification;
  issues: VerificationIssues;
  complete: boolean;
  firstIssue: string | null;
  /** True once the owner has touched any Step 5 control. Gates inline errors. */
  dirty: boolean;
  /** True while an upload is in flight. */
  uploading: boolean;

  /** Which of Step 5's two screens is showing. */
  screen: VerificationScreen;
  /**
   * Whether the CURRENT screen's "why?" dialog is open.
   *
   * Not a wizard step and not a screen of its own: a dialog floating over the
   * screen already showing, opened by that screen's own forward button and
   * dismissed without going anywhere.
   */
  reasonDialogOpen: boolean;
  /** True when a valid reason is recorded for the CURRENT screen. */
  reasonChosen: boolean;
  /**
   * True when the forward button would OPEN the dialog rather than move on.
   * The wizard reads it to leave the scroll position alone: the dialog covers
   * the page anyway, and scrolling underneath it only moves the page the owner
   * comes back to.
   */
  willAskReason: boolean;
  /** Dismiss the dialog: no navigation, nothing cleared. Back and Escape. */
  closeReasonDialog: () => void;
  /**
   * The dialog's own Continue. Returns true when Step 5 handled the move
   * itself (identity -> address) and false when the WIZARD must advance
   * (address -> review). Does nothing at all without a valid reason.
   */
  confirmReason: () => boolean;
  /** Label for the wizard's back button while Step 5 is showing. */
  backLabel: string;
  /** Label for the wizard's continue button while Step 5 is showing. */
  continueLabel: string;
  /** Whether the CURRENT screen's own requirements are met. */
  canContinue: boolean;
  /** The current screen's topmost outstanding requirement, if any. */
  currentIssue: string | null;
  /**
   * Back/next handled INSIDE Step 5. Each returns true when it moved between
   * the two screens, and false when the wizard itself should change step.
   */
  goBackWithinStep: () => boolean;
  goForwardWithinStep: () => boolean;

  setIdentityType: (id: string) => void;
  setIdentityOtherName: (name: string) => void;
  setOwnershipType: (id: string) => void;
  setOwnershipOtherName: (name: string) => void;
  setIdentitySkipReason: (id: string) => void;
  setIdentitySkipReasonOther: (text: string) => void;
  setAddressSkipReason: (id: string) => void;
  setAddressSkipReasonOther: (text: string) => void;
  setFamilyMemberOwned: (owned: boolean) => void;
  setDocument: (slot: VerificationSlot, doc: VerificationDocumentRef | undefined) => void;
  setUploading: (slot: VerificationSlot, busy: boolean) => void;
}

export function usePropertyVerification(options: {
  onChange?: () => void;
}): PropertyVerificationController {
  const { onChange } = options;
  const [value, setValue] = useState<PropertyVerification>(() => emptyVerification());
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState(false);
  /*
   * Which internal screen is showing. It lives beside the answers rather than
   * inside the step body, so leaving Step 5 and coming back — and moving
   * between the two screens — never unmounts the state holding the owner's
   * selections and uploaded document ids.
   */
  const [screen, setScreen] = useState<VerificationScreen>(1);
  /*
   * Which screen's "why?" dialog is open. Held here, beside `screen`, so the
   * dialog belongs to the screen rather than to a mounted subtree: leaving
   * Step 5 closes it, and coming back finds the screen as it was.
   */
  const [reasonOpen, setReasonOpen] = useState({ identity: false, address: false });

  const patch = useCallback(
    (next: Partial<PropertyVerification>) => {
      onChange?.();
      setDirty(true);
      setValue((v) => ({ ...v, ...next }));
    },
    [onChange]
  );

  const issues = findVerificationIssues(value);
  const onIdentity = screen === 1;

  /*
   * A SUCCESSFUL upload is the only thing that counts as having a document:
   * `identityDoc` / `ownershipDoc` are set from the server's response and from
   * nowhere else, so a picked file, a rejected file and an upload still in
   * flight all read as "no document" here. (The wizard separately disables
   * Continue while `uploading` is true, so an in-flight upload cannot be
   * walked past either.)
   */
  const hasDocument = onIdentity ? Boolean(value.identityDoc) : Boolean(value.ownershipDoc);
  const storedReason = onIdentity ? value.identitySkipReason : value.addressSkipReason;

  /*
   * The dialog is open only while its own flag says so. A stored reason does
   * NOT force it back open — that would make it impossible to dismiss — but it
   * is still there when the dialog is reopened. A stored document closes the
   * question entirely.
   */
  const reasonDialogOpen =
    !hasDocument && (onIdentity ? reasonOpen.identity : reasonOpen.address);

  const reasonChosen = onIdentity
    ? isIdentitySkipReason(storedReason)
    : isAddressSkipReason(storedReason);

  /*
   * The screen's own forward button is gated by the DOCUMENT rules alone: with
   * no document it opens the dialog rather than moving anywhere, so holding it
   * disabled for a missing reason would strand the owner outside the very
   * question that collects one. The reason is required inside the dialog, and
   * again by `complete` before anything is submitted.
   */
  const canContinue = onIdentity
    ? isIdentityDocumentComplete(value)
    : isOwnershipDocumentComplete(value);

  /*
   * A document and a reason are mutually exclusive, in both directions:
   *
   *  - uploading clears any reason already given, so a listing never carries
   *    a proof and an excuse for having none;
   *  - deleting leaves the screen with neither, and with the question closed,
   *    so the next "continue without" press asks again from scratch. A reason
   *    given before an upload can never quietly satisfy a later one.
   */
  const clearReasonFor = (slot: VerificationSlot) => {
    if (slot === "identity") {
      setReasonOpen((r) => ({ ...r, identity: false }));
      return { identitySkipReason: "", identitySkipReasonOther: "" };
    }
    if (slot === "ownership") {
      setReasonOpen((r) => ({ ...r, address: false }));
      return { addressSkipReason: "", addressSkipReasonOther: "" };
    }
    return {};
  };

  return {
    value,
    issues,
    complete: isVerificationComplete(value),
    firstIssue: firstVerificationIssue(value),
    dirty,
    uploading: Object.values(busy).some(Boolean),

    screen,
    reasonDialogOpen,
    reasonChosen,
    willAskReason: !hasDocument,
    backLabel: onIdentity ? "Previous Step" : "Back to Identity Verification",
    /*
     * The label states what the press will actually do. With no document and
     * the question not yet asked it opens the question; in every other state
     * it moves on, so it never promises navigation it will not perform.
     */
    continueLabel: onIdentity
      ? hasDocument
        ? "Continue"
        : "Continue without uploading ID"
      : hasDocument
      ? "Continue to review"
      : "Continue without address proof",
    canContinue,
    currentIssue: onIdentity ? firstIdentityIssue(value) : firstOwnershipIssue(value),
    goBackWithinStep: () => {
      if (onIdentity) return false;
      setScreen(1);
      return true;
    },
    goForwardWithinStep: () => {
      /*
       * With no document the press opens the dialog and goes nowhere — on
       * BOTH screens, which is why this runs before the screen check. The
       * address screen returning `true` here is what stops the wizard from
       * carrying on to review behind an unanswered question.
       */
      if (!hasDocument) {
        setReasonOpen((r) => (onIdentity ? { ...r, identity: true } : { ...r, address: true }));
        return true;
      }
      if (!onIdentity) return false;
      setScreen(2);
      return true;
    },
    closeReasonDialog: () =>
      setReasonOpen((r) => (onIdentity ? { ...r, identity: false } : { ...r, address: false })),
    confirmReason: () => {
      // Belt and braces: the dialog's Continue is disabled without a reason,
      // and this refuses to move even if it is somehow pressed anyway.
      if (!reasonChosen) return true;
      setReasonOpen((r) => (onIdentity ? { ...r, identity: false } : { ...r, address: false }));
      if (onIdentity) {
        setScreen(2);
        return true;
      }
      return false;
    },
    setIdentityType: (id) =>
      patch({
        identityDocType: id,
        // Leaving "Other" behind clears the name it required, so a stale value
        // can never be submitted alongside a different document type.
        identityDocOtherName: id === OTHER_DOCUMENT_OPTION_ID ? value.identityDocOtherName : "",
      }),
    setIdentityOtherName: (name) => patch({ identityDocOtherName: name }),
    setOwnershipType: (id) =>
      patch({
        ownershipDocType: id,
        ownershipDocOtherName: id === OTHER_DOCUMENT_OPTION_ID ? value.ownershipDocOtherName : "",
      }),
    setOwnershipOtherName: (name) => patch({ ownershipDocOtherName: name }),
    setIdentitySkipReason: (id) =>
      patch({
        identitySkipReason: id,
        // Leaving "Other" behind drops the detail it carried, so a note can
        // never be stored against a reason it was not written for.
        identitySkipReasonOther:
          id === OTHER_SKIP_REASON_ID ? value.identitySkipReasonOther : "",
      }),
    setIdentitySkipReasonOther: (text) => patch({ identitySkipReasonOther: text }),
    setAddressSkipReason: (id) =>
      patch({
        addressSkipReason: id,
        addressSkipReasonOther:
          id === OTHER_SKIP_REASON_ID ? value.addressSkipReasonOther : "",
      }),
    setAddressSkipReasonOther: (text) => patch({ addressSkipReasonOther: text }),
    // Records the answer and nothing else: neither answer asks the owner for a
    // further document.
    setFamilyMemberOwned: (owned) => patch({ familyMemberOwned: owned }),
    setDocument: (slot, doc) =>
      patch(
        slot === "identity"
          ? { identityDoc: doc, ...clearReasonFor(slot) }
          : slot === "ownership"
          ? { ownershipDoc: doc, ...clearReasonFor(slot) }
          : { authorisationDoc: doc }
      ),
    setUploading: (slot, isBusy) => setBusy((b) => ({ ...b, [slot]: isBusy })),
  };
}

/* ═══════════════════════════════════════════════════════════════════════════
   SELECTION CONTROL
   A real radio input carries the semantics (arrow keys, screen readers, form
   grouping); the circle beside it is purely visual and is centred by the same
   flexbox in both states, so the tick cannot drift by a pixel between options.
   ═══════════════════════════════════════════════════════════════════════════ */

function SelectableOption({
  name,
  option,
  selected,
  onSelect,
}: {
  name: string;
  option: VerificationOption;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    /*
     * The one selected-state definition for all three groups on Step 5 —
     * identity documents, ownership documents and the property-name answer —
     * so the brown never drifts between them. The card tints only
     * (`#FFF7F2`); it is the border, the tick circle and the label that carry
     * the brown, which keeps a chosen row readable rather than solid brown.
     */
    <label
      className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl border cursor-pointer transition-colors ${
        selected
          ? "border-[#51A7B0] bg-[#FFF7F2]"
          : "border-[#CCE2E5] bg-white hover:bg-[#EFF7F8]/70"
      }`}
    >
      <input
        type="radio"
        name={name}
        value={option.id}
        checked={selected}
        onChange={() => onSelect(option.id)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={`w-5 h-5 shrink-0 rounded-full border flex items-center justify-center leading-none transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#51A7B0] peer-focus-visible:ring-offset-2 ${
          selected ? "bg-[#51A7B0] border-[#51A7B0] text-white" : "bg-white border-[#D8C3A8]"
        }`}
      >
        {selected && <Check size={12} strokeWidth={3} className="block text-[#FFFFFF]" />}
      </span>
      <span
        className={`text-xs sm:text-[13px] font-bold ${
          selected ? "text-[#2B6E76]" : "text-[#343434]"
        }`}
      >
        {option.label}
      </span>
    </label>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   DOCUMENT PREVIEW
   The bytes are fetched with the session header and shown from an in-memory
   blob URL that is revoked when the dialog closes. No reusable link is ever
   created, nothing is written to storage, and the document id never appears
   in the address bar.
   ═══════════════════════════════════════════════════════════════════════════ */

export function DocumentPreview({
  document: doc,
  title,
  fetchDocument,
  onClose,
}: {
  document: VerificationDocumentRef;
  /**
   * The canonical type the owner selected, e.g. "Voter ID". Shown as the
   * heading so the viewer names the document the same way the row that opened
   * it does. Falls back to the stored filename — the honest answer for a
   * legacy record whose type nobody recorded — and never to a guess.
   *
   * This is a label only. The stored file keeps its own name and its own
   * path; nothing here renames or moves anything.
   */
  title?: string;
  /**
   * Performs the authorised request for the document's bytes.
   *
   * A fetcher rather than a set of headers, so each caller supplies its own
   * credential the way it already holds it — the owner's session header here,
   * the admin console's `adminFetch` on the moderation desk — and neither has
   * to reach for the other's token. This component never learns what the
   * credential is, and there is still exactly one endpoint behind it.
   */
  fetchDocument: (url: string) => Promise<Response>;
  onClose: () => void;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /*
   * Whatever the caller named this document, falling back through the same
   * chain the owner's card uses. Both callers already pass a resolved title —
   * the owner's filename, the desk's filename-or-type — so this only fires
   * for a document with no recorded name of any kind, where an empty heading
   * would be worse than a neutral word.
   */
  const heading = title || documentPreviewTitle(doc);

  /*
   * Callers rebuild this function on every render, so depending on it
   * directly would re-run the fetch below on each keystroke elsewhere in the
   * page — revoking the blob URL the open viewer is currently reading from.
   * The ref keeps the latest function available without making it a
   * dependency: this document is fetched exactly once per open.
   */
  const fetchDocumentRef = useRef(fetchDocument);
  fetchDocumentRef.current = fetchDocument;

  useEffect(() => {
    let revoked = false;
    let created: string | null = null;

    (async () => {
      try {
        const res = await fetchDocumentRef.current(`/api/verification-documents/${doc.id}`);
        if (!res.ok) throw new Error("unavailable");
        const blob = await res.blob();
        if (revoked) return;
        created = URL.createObjectURL(blob);
        setObjectUrl(created);
      } catch {
        if (!revoked) setError("This document could not be opened. Please try again.");
      }
    })();

    return () => {
      revoked = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [doc.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /*
   * Freezes the page behind the dialog, and pins the document scroll to 0
   * while it is open.
   *
   * The second part is load-bearing, not cosmetic: the browser's PDF viewer is
   * painted on its own layer, and inside a `position: fixed` overlay on a
   * SCROLLED document it paints offset by exactly the scroll distance — the
   * toolbar disappears above the box and the page lands in a corner. Step 5
   * sits well down a long form, so every preview opened from it would be
   * unreadable. Holding the body at `top: -scrollY` makes the document scroll
   * zero for as long as the dialog lives, and the exact position is restored
   * on close.
   */
  const restoreScrollRef = useRef<number | null>(null);

  useEffect(() => {
    if (restoreScrollRef.current === null) restoreScrollRef.current = window.scrollY;
    const y = restoreScrollRef.current;
    const { body } = document;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      overflow: body.style.overflow,
    };

    body.style.position = "fixed";
    body.style.top = `-${y}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.overflow = "hidden";

    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.left = previous.left;
      body.style.right = previous.right;
      body.style.overflow = previous.overflow;
      // `behavior: "instant"` is required, not cosmetic: the site sets
      // `html { scroll-behavior: smooth }`, so a plain scrollTo ANIMATES back
      // and the position is still 0 for several frames afterwards. Closing the
      // dialog must land on the exact previous offset immediately.
      window.scrollTo({ top: y, left: 0, behavior: "instant" });
    };
  }, []);

  const isPdf = doc.mimeType === "application/pdf";

  /* ── Fit-page zoom model (images) ────────────────────────────────────────
   * `scale` is a multiple of the FIT size, so scale 1 is always "the whole
   * page, contained, centred" whatever the viewport or the device pixel
   * ratio — it is computed from measured CSS pixels rather than handed to a
   * viewer as a hint it may ignore.
   */
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [scale, setScale] = useState(1);

  const MIN_SCALE = 1;
  const MAX_SCALE = 6;
  const clampScale = (v: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || isPdf) return;
    const measure = () => setViewport({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isPdf, objectUrl]);

  /* Two-finger pinch. The listener is non-passive so the gesture can be taken
   * over from the browser; one-finger panning is left to native scrolling. */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || isPdf) return;

    let startDistance = 0;
    let startScale = 1;

    const distance = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      startDistance = distance(e.touches);
      startScale = scale;
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !startDistance) return;
      e.preventDefault();
      setScale(clampScale((startScale * distance(e.touches)) / startDistance));
    };
    const onEnd = () => {
      startDistance = 0;
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [isPdf, scale]);

  /** Inner padding around the page, in CSS px. Must match `p-3` below. */
  const VIEWER_PADDING = 12;

  /**
   * The contained size at scale 1: the whole page, aspect ratio preserved.
   *
   * The padding is subtracted here rather than left to the layout — measuring
   * the scroll container's `clientWidth` (which INCLUDES padding) and sizing
   * the image to it makes the padded wrapper wider than the container, so
   * "fit page" would still open with a scrollbar and a clipped edge.
   */
  const fitted =
    natural && viewport.w > 0 && viewport.h > 0
      ? (() => {
          const availW = Math.max(1, viewport.w - VIEWER_PADDING * 2);
          const availH = Math.max(1, viewport.h - VIEWER_PADDING * 2);
          const ratio = Math.min(availW / natural.w, availH / natural.h);
          return { w: natural.w * ratio, h: natural.h * ratio };
        })()
      : null;

  const fitPage = () => {
    setScale(1);
    viewportRef.current?.scrollTo({ top: 0, left: 0 });
  };

  const zoomLabel = `${Math.round(scale * 100)}%`;

  const controlClass =
    "inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-xl border border-[#CCE2E5] " +
    "bg-white text-[11px] font-black text-[#343434] hover:bg-[#EFF7F8] transition-colors " +
    "disabled:opacity-40 disabled:hover:bg-white";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${heading}`}
      className="fixed inset-0 z-50 bg-[#262A2B]/70 flex items-center justify-center p-2 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border-2 border-[#CCE2E5] shadow-2xl w-full max-w-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#D5E7E9]">
          <p className="text-xs font-black text-[#262A2B] truncate" title={heading}>
            {heading}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-1.5 rounded-xl text-[#616D6E] hover:text-[#51A7B0] hover:bg-[#EFF7F8] transition shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/*
          Fixed height from the first paint, not derived from the state inside
          it: the browser's PDF viewer measures its box once, when the
          <object> mounts, so a container that grows from "Opening document..."
          to the document leaves the viewer laid out at the wrong size.
        */}
        <div
          ref={viewportRef}
          className="h-[68vh] bg-[#EFF7F8]/60 overflow-auto overscroll-contain"
          style={{ touchAction: "pan-x pan-y" }}
        >
          {error ? (
            <div className="h-full flex items-center justify-center p-4">
              <p className="text-xs font-bold text-rose-700 text-center">{error}</p>
            </div>
          ) : !objectUrl ? (
            <div className="h-full flex items-center justify-center p-4">
              <p className="inline-flex items-center gap-2 text-xs font-bold text-[#616D6E]">
                <RefreshCw size={14} className="animate-spin" /> Opening document...
              </p>
            </div>
          ) : isPdf ? (
            /* `<object>` with an explicit type hands the bytes straight to the
               browser's own PDF viewer. Unlike an iframe it is never a
               document navigation, so the file cannot be interpreted as HTML
               in this origin whatever it claims to be — and the only thing it
               can fall back to is our own message below. */
            <object
              /* `#view=Fit` asks for the whole page and `navpanes=0` drops the
                 thumbnail rail. Chromium honours both at 1x but IGNORES the
                 fit at 2x device-pixel ratio, which is the open blocker
                 reported alongside this change. */
              data={`${objectUrl}#view=Fit&navpanes=0`}
              type="application/pdf"
              aria-label={heading}
              className="w-full h-full bg-white"
            >
              <p className="p-4 text-xs font-bold text-rose-700">
                This browser cannot display PDFs inline. Delete it and upload a JPG or PNG
                instead.
              </p>
            </object>
          ) : (
            /* `w-max min-w-full` rather than plain `min-w-full`: a centred
               flex child wider than its scroll container cannot otherwise be
               scrolled back to its left edge. */
            <div className="w-max min-w-full min-h-full flex items-center justify-center p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={objectUrl}
                alt={heading}
                /* The fetch succeeding is not the same as the file decoding.
                   A stored document whose bytes are damaged reaches here and
                   then fails silently as the browser's broken-image glyph,
                   telling neither the owner nor the moderator anything. */
                onError={() =>
                  setError(
                    "This document could not be displayed. The file may be damaged — please delete it and upload another."
                  )
                }
                onLoad={(e) =>
                  setNatural({
                    w: e.currentTarget.naturalWidth || 1,
                    h: e.currentTarget.naturalHeight || 1,
                  })
                }
                style={
                  fitted
                    ? { width: fitted.w * scale, height: fitted.h * scale, maxWidth: "none" }
                    : { maxWidth: "100%", maxHeight: "100%" }
                }
                className="object-contain select-none rounded-xl border border-[#CCE2E5] bg-white"
                draggable={false}
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-t border-[#D5E7E9] bg-white">
          {isPdf ? (
            <p className="text-[11px] font-medium text-[#616D6E] truncate">
              Opened in your browser&rsquo;s PDF viewer
            </p>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScale((v) => clampScale(v / 1.4))}
                disabled={scale <= MIN_SCALE}
                className={controlClass}
                aria-label="Zoom out"
              >
                <ZoomOut size={14} />
                <span className="hidden sm:inline">Zoom Out</span>
              </button>
              <button
                type="button"
                onClick={fitPage}
                className={controlClass}
                aria-label="Fit page"
              >
                <Maximize2 size={14} />
                <span className="hidden sm:inline">Fit Page</span>
              </button>
              <button
                type="button"
                onClick={() => setScale((v) => clampScale(v * 1.4))}
                disabled={scale >= MAX_SCALE}
                className={controlClass}
                aria-label="Zoom in"
              >
                <ZoomIn size={14} />
                <span className="hidden sm:inline">Zoom In</span>
              </button>
              <span className="text-[11px] font-bold text-[#616D6E] tabular-nums pl-0.5">
                {zoomLabel}
              </span>
            </div>
          )}

          <button type="button" onClick={onClose} className={controlClass}>
            <X size={14} /> Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   UPLOAD SLOT
   ═══════════════════════════════════════════════════════════════════════════ */

function DocumentSlot({
  slot,
  label,
  helper,
  typeLabel,
  controller,
  authHeaders,
  error,
}: {
  slot: VerificationSlot;
  label: string;
  helper?: React.ReactNode;
  /**
   * The chosen document type, shown once the upload succeeds. Falls back to
   * the stored filename when no type was selected — never to a guess.
   */
  typeLabel?: string;
  controller: PropertyVerificationController;
  authHeaders: () => Record<string, string>;
  error?: string;
}) {
  const doc =
    slot === "identity"
      ? controller.value.identityDoc
      : slot === "ownership"
      ? controller.value.ownershipDoc
      : controller.value.authorisationDoc;

  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  /** The owner's own filename for this document, or "" when none is recorded. */
  const cardFilename = documentCardFilename(doc);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const removingRef = useRef(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    // Clearing the input first means picking the SAME file again after a
    // failure still fires `change`, so a retry never silently does nothing.
    input.value = "";
    if (!file) return;

    setFailure(null);

    const rejection = rejectVerificationFile(file);
    if (rejection) {
      setFailure(messageForRejection(rejection));
      return;
    }

    setBusy(true);
    controller.setUploading(slot, true);
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      abortController.abort();
    }, 30000);

    try {
      const body = new FormData();
      body.append("file", file);
      if (doc?.id) body.append("replaces", doc.id);

      const res = await fetch("/api/verification-documents", {
        method: "POST",
        headers: authHeaders(),
        body,
        signal: abortController.signal,
      });
      clearTimeout(timeoutId);

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success || !data.document?.id) {
        setFailure(
          typeof data?.error === "string" && data.error
            ? data.error
            : "We couldn't upload your document. Please check your connection and try again."
        );
        return;
      }

      controller.setDocument(slot, data.document as VerificationDocumentRef);
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === "AbortError") {
        setFailure("Document upload timed out after 30 seconds. Please check your connection and tap to retry.");
      } else {
        setFailure("We couldn't upload your document. Please check your connection and try again.");
      }
    } finally {
      clearTimeout(timeoutId);
      setBusy(false);
      controller.setUploading(slot, false);
    }
  };

  const handleRemove = async () => {
    // A ref, not `busy`: two clicks in the same tick would both read the same
    // stale state value, and the second would fire a duplicate request.
    if (!doc || removingRef.current) return;
    removingRef.current = true;
    setBusy(true);
    setFailure(null);

    // The slot is cleared only once the server confirms the stored bytes are
    // gone. Clearing it first — as this used to — showed the owner a removal
    // that had not happened and left the object orphaned in the private store.
    try {
      const res = await fetch(`/api/verification-documents/${doc.id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => null);
      const decision = resolveDocumentDeletion(res.status, data);

      if (decision.outcome === "cleared") {
        controller.setDocument(slot, undefined);
      } else {
        // The document and all three of its actions stay on screen, so the
        // owner can simply press Delete again.
        setFailure(decision.message);
      }
    } catch {
      // A network failure is not a confirmation. Status 0 keeps the document.
      setFailure(resolveDocumentDeletion(0, null).message);
    } finally {
      removingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5 min-w-0">
      <input
        ref={inputRef}
        type="file"
        accept={VERIFICATION_FILE_ACCEPT}
        onChange={handleFile}
        disabled={busy}
        className="hidden"
      />

      {doc ? (
        /*
         * Stacked below `sm`, side-by-side above it. The filename owns the
         * first line on its own and truncates; the status sits under it; the
         * three actions live in their own row. Nothing can end up overlapping
         * a button, however long the filename is.
         */
        <div className="px-3.5 py-3 rounded-2xl border border-[#A8D6DB] bg-[#EAF6F7]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <div className="min-w-0 sm:flex-1">
              {/* The chosen document type. `typeLabel` is only ever a label the
                  owner actually selected — no subtype is ever inferred. A
                  document uploaded before a type was picked says so plainly,
                  rather than borrowing the filename shown on the next line. */}
              <p
                className="text-xs font-black text-[#222626] truncate"
                title={typeLabel || "Document uploaded"}
              >
                {typeLabel || "Document uploaded"}
              </p>
              {/* The owner's own filename, directly beneath the type, so they
                  can tell three uploads of the same type apart. Plain React
                  text — never markup — and allowed to wrap: a Devanagari or
                  long name must stay readable on a 320px screen instead of
                  pushing the row sideways. `break-words` breaks a single
                  unbroken token only when it has to. */}
              {cardFilename && (
                <p
                  className="mt-0.5 text-[11px] font-semibold text-[#2D6A4F] break-words"
                  title={cardFilename}
                >
                  {cardFilename}
                </p>
              )}
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-[#343434]">
                <CheckCircle2 size={13} className="shrink-0 text-[#343434]" aria-hidden="true" />
                Uploaded
              </p>
            </div>
            {/* View is the primary action and carries the green fill; Delete is
                the only soft-red control. Replace was removed as approved —
                Delete then upload again does the same thing, with the
                server-confirmed deletion in between. */}
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              <button
                type="button"
                onClick={() => setPreviewing(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#D4EEDF] border border-[#8CCDAC] text-[11px] font-black text-[#14432F] hover:bg-[#C2E7D2] transition"
              >
                <Eye size={13} /> View
              </button>
              <button
                type="button"
                onClick={handleRemove}
                disabled={busy}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-rose-200 text-[11px] font-black text-rose-700 hover:bg-rose-50 transition"
              >
                <Trash2 size={13} /> Delete
              </button>
            </div>
          </div>
        </div>
      ) : (
        /*
         * Button and helper share one centred column, so the helper is centred
         * ON THE BUTTON rather than across the whole card — which is what made
         * it look left-adrift beside an `sm:w-auto` button. The column hugs the
         * left on desktop and fills the width on mobile, where the helper wraps
         * naturally.
         */
        <div className="flex flex-col items-center sm:items-start">
          <div className="w-full sm:w-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className={UPLOAD_BUTTON_CLASS}
            >
              {busy ? (
                <>
                  <RefreshCw size={14} className="animate-spin" /> Uploading...
                </>
              ) : (
                <>
                  <Upload size={14} /> {label}
                </>
              )}
            </button>
            {helper && (
              <div className="mt-1.5 max-w-[20rem] text-center text-[11px] leading-snug text-[#616D6E] font-medium">
                {helper}
              </div>
            )}
          </div>
        </div>
      )}

      {(failure || error) && (
        <div className="space-y-1">
          <p className={INLINE_ERROR_CLASS}>
            <AlertTriangle size={13} className="shrink-0 mt-px text-rose-600" />
            <span>{failure || error}</span>
          </p>
          {failure && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="text-[11px] font-black text-[#51A7B0] hover:underline flex items-center gap-1 mt-1 cursor-pointer"
            >
              <RefreshCw size={11} /> Tap to Retry Upload
            </button>
          )}
        </div>
      )}

      {previewing && doc && (
        <DocumentPreview
          document={doc}
          // The same name the card above shows, so the viewer and the card
          // never name the same document two different ways. Falls back
          // through the filename, the ASCII display form and the selected
          // type before settling for a neutral word.
          title={documentPreviewTitle(doc, typeLabel)}
          // The owner's own session header, exactly as before: same endpoint,
          // same `no-store`, only the plumbing moved behind one function.
          fetchDocument={(url) => fetch(url, { headers: authHeaders(), cache: "no-store" })}
          onClose={() => setPreviewing(false)}
        />
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP 5
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * The privacy note, identical on both screens and shown in every state of
 * them — before an upload, after one, and beside the reason section.
 *
 * Deliberately not a card: no background, no border, no badge — just the
 * brown lock and one sentence.
 */
function PrivacyNote() {
  return (
    <div className="flex items-start gap-2 pt-1 text-xs text-[#343434] leading-relaxed">
      <LockKeyhole size={15} className="text-[#2B6E76] shrink-0 mt-[3px]" aria-hidden="true" />
      {/* One continuous sentence, at the same size as the rest of the note.
          It wraps wherever the width runs out — nothing is clipped, nothing is
          shrunk to keep it on one line. */}
      <p className="min-w-0">Used only for verification, not shown publicly.</p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   REASON DIALOG
   A floating dialog over the screen that opened it — never a page of its own,
   never a step of its own. It holds exactly four things: a way back, the
   question, the five answers (plus one optional field), and Continue.

   Deliberately plain: the same option boxes as the document lists behind it,
   the same cream and brown. No warning colour, no badge, no sentence about
   what the owner is giving up. Choosing not to upload is a supported path
   through this step, and the dialog is only here to record which of five
   ordinary situations applies. The privacy note stays on the page underneath,
   where it already is.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Everything inside the dialog that can hold focus, in document order. */
const DIALOG_FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function ReasonDialog({
  name,
  options,
  selected,
  onSelect,
  otherValue,
  onOtherChange,
  onBack,
  onContinue,
  canContinue,
}: {
  name: string;
  options: readonly VerificationOption[];
  selected: string;
  onSelect: (id: string) => void;
  otherValue: string;
  onOtherChange: (text: string) => void;
  onBack: () => void;
  onContinue: () => void;
  canContinue: boolean;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const titleId = `${name}-title`;

  /*
   * Portalled to the body so the dialog is never trapped inside a transformed
   * or scrolling ancestor, and sits above the app's fixed navigation (z-50)
   * without changing anyone else's stacking rules.
   */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  /*
   * On open: remember who opened us, put focus inside, and stop the page
   * behind from scrolling. On close: give the page its scroll back and return
   * focus to the button that opened the dialog, whichever one it was.
   *
   * Gated on `mounted` deliberately. The portal renders nothing on the first
   * pass, so a `[]` effect would run while `panelRef` was still empty and the
   * focus would never leave the page behind — taking the focus trap with it.
   */
  useEffect(() => {
    if (!mounted) return;
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    /*
     * Take the whole page out of the accessibility tree and the tab order for
     * as long as the dialog is up.
     *
     * The focus sentinels and `aria-modal` are not enough on their own: a
     * screen reader's own reading cursor moves through the document
     * independently of focus, so without this a user could still browse — and
     * act on — the upload controls and forward buttons behind a dialog that is
     * supposed to own the screen. `inert` removes them from focus, pointer and
     * AT alike; `aria-hidden` is set beside it so the AT half still holds on a
     * browser that has not shipped `inert`.
     *
     * Everything is restored exactly as it was found, including attributes
     * something else had already set.
     */
    const overlay = panelRef.current?.parentElement;
    const isolated = Array.from(document.body.children)
      .filter((el) => el !== overlay)
      .map((el) => {
        const previous = { el, inert: el.getAttribute("inert"), aria: el.getAttribute("aria-hidden") };
        el.setAttribute("inert", "");
        el.setAttribute("aria-hidden", "true");
        return previous;
      });

    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      // Undone BEFORE the focus below: focus() on an inert element does
      // nothing, so restoring the page first is what lets the opener take it.
      for (const { el, inert, aria } of isolated) {
        if (inert === null) el.removeAttribute("inert");
        else el.setAttribute("inert", inert);
        if (aria === null) el.removeAttribute("aria-hidden");
        else el.setAttribute("aria-hidden", aria);
      }
      if (opener && typeof opener.focus === "function" && document.contains(opener)) {
        opener.focus();
      }
    };
  }, [mounted]);

  /*
   * Escape behaves exactly like Back — it dismisses, it never advances, and it
   * never clears what has been chosen or typed.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  /*
   * Focus wrapping, done with a sentinel at each end rather than by watching
   * for Tab on the panel.
   *
   * The panel is not a simple list of stops: the five answers are one radio
   * GROUP, which Tab enters and leaves as a unit, and Continue drops out of
   * the tab order entirely while it is disabled — which is exactly the state
   * the dialog opens in. Index arithmetic over "the last focusable element"
   * gets both of those wrong and lets focus escape to the page behind. A
   * sentinel cannot: whatever the browser decides comes next, it lands here,
   * and bounces to the other end of the dialog.
   */
  const focusEdge = (start: boolean) => {
    const panel = panelRef.current;
    if (!panel) return;
    const items = [...panel.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE)].filter(
      (el) => !el.hasAttribute("data-focus-sentinel")
    );
    (items[start ? 0 : items.length - 1] || panel).focus();
  };

  const sentinel = (start: boolean) => (
    <span
      tabIndex={0}
      data-focus-sentinel=""
      aria-hidden="true"
      className="sr-only"
      onFocus={() => focusEdge(start)}
    />
  );

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      // A backdrop press dismisses, exactly like Back. It can never advance
      // the flow, and a press that started inside the panel never reaches here.
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onBack();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        /*
         * Height follows the content up to a dynamic-viewport cap, so the
         * mobile keyboard shrinks the dialog instead of pushing Continue off
         * the screen: the answers scroll, the heading and Continue do not.
         */
        className="w-full max-w-[420px] max-h-[85dvh] flex flex-col bg-[#F5FAFB] border-2 border-[#CCE2E5] rounded-3xl shadow-2xl outline-none overflow-hidden"
      >
        {/* Tabbing backwards off the top lands here and bounces to the end. */}
        {sentinel(false)}

        <div className="px-5 pt-4 pb-3 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 -ml-1 px-1 py-1 rounded-xl text-xs font-black text-[#616D6E] hover:text-[#262A2B] hover:bg-[#F3E7D6] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]"
          >
            <ChevronLeft size={16} className="shrink-0" /> Back
          </button>
          {/* No "(optional)" here, unlike the document headings behind it:
              the document is optional, this answer is not. */}
          <h2 id={titleId} className="mt-2 text-lg font-black text-[#262A2B]">
            Tell us why
          </h2>
        </div>

        <div className="px-5 pb-4 min-h-0 flex-1 overflow-y-auto space-y-2.5">
          {options.map((option) => (
            <SelectableOption
              key={option.id}
              name={name}
              option={option}
              selected={selected === option.id}
              onSelect={onSelect}
            />
          ))}

          {selected === OTHER_SKIP_REASON_ID && (
            <div className="space-y-1.5 pt-0.5">
              <label htmlFor={`${name}-details`} className="block text-xs font-black text-[#262A2B]">
                Details (optional)
              </label>
              {/* Genuinely optional: left blank it is stored as "" and never
                  blocks Continue. Enter is swallowed so a stray keypress can
                  never submit anything on the page behind the dialog. */}
              <input
                id={`${name}-details`}
                type="text"
                value={otherValue}
                onChange={(e) => onOtherChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                maxLength={200}
                className="w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#CCE2E5] text-xs sm:text-sm font-semibold text-[#262A2B] placeholder:text-[#A79484] focus:outline-none focus:border-[#51A7B0]"
              />
            </div>
          )}
        </div>

        <div className="px-5 pb-5 pt-1 shrink-0">
          <button
            type="button"
            onClick={onContinue}
            disabled={!canContinue}
            className="w-full inline-flex items-center justify-center px-5 py-3 rounded-2xl border-2 border-[#51A7B0] bg-[#51A7B0] text-white text-xs font-black hover:bg-[#A23F22] transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0] focus-visible:ring-offset-2"
          >
            Continue
          </button>
        </div>

        {/* And forwards off the bottom bounces back to the start. */}
        {sentinel(true)}
      </div>
    </div>,
    document.body
  );
}

/** The eyebrow shared by both screens: the wizard step, then which half. */
function ScreenHeader({
  part,
  heading,
}: {
  part: "1 of 2" | "2 of 2";
  heading: string;
}) {
  return (
    <div className="border-b border-[#D5E7E9] pb-3">
      <div className="flex items-center gap-2 mb-1">
        <span className="inline-flex items-center gap-1.5 text-[#51A7B0] text-xs font-black uppercase tracking-wider">
          <ShieldCheck size={16} className="shrink-0" /> Step 5 of 6 &middot; Verification
        </span>
        <span className="text-[11px] font-black text-[#616D6E] shrink-0">{part}</span>
      </div>
      <h2 className="text-xl sm:text-2xl font-black text-[#262A2B]">{heading}</h2>
    </div>
  );
}

/** The compact green "Why we ask?" panel, shared by both screens. */
function WhyWeVerify({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-3.5 bg-[#F1F9F4] rounded-2xl border border-[#BFE0CC] space-y-1 text-xs text-[#24503C]">
      <p className="font-black flex items-center gap-1.5 text-[#14432F]">
        <ShieldCheck size={15} className="shrink-0 text-[#343434]" /> Why we ask?
      </p>
      <p className="leading-relaxed">{children}</p>
    </div>
  );
}

export function PropertyVerificationStep({
  controller,
  authHeaders,
  onStepComplete,
}: {
  controller: PropertyVerificationController;
  authHeaders: () => Record<string, string>;
  /**
   * Leaves Step 5 for the review step. Only the address dialog's Continue
   * uses it — every other move inside Step 5 is handled by the controller,
   * and the wizard's own forward button is unchanged.
   */
  onStepComplete: () => void;
}) {
  const { value, issues, dirty, screen, reasonDialogOpen } = controller;
  // The step opens calm: nothing is marked outstanding until the owner has
  // actually started filling it in. After that, every unmet requirement names
  // itself, because the Continue button below stays disabled and must never
  // leave the owner guessing which one it is waiting for.
  const at = (key: keyof VerificationIssues) => (dirty ? issues[key] : undefined);

  /*
   * The dialog's Continue. `confirmReason` closes it and makes the move it
   * can make itself; only the address screen's "and then review" needs the
   * wizard, which is what `onStepComplete` is for.
   */
  const confirmReason = () => {
    if (controller.confirmReason()) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    onStepComplete();
  };

  /* ═══ SCREEN 1 — IDENTITY ═══ */
  if (screen === 1) {
    return (
      <div className="space-y-5">
        <ScreenHeader part="1 of 2" heading="Verify your identity" />

        <WhyWeVerify>To check that your ID matches your provided details.</WhyWeVerify>

        <fieldset className="space-y-3 min-w-0">
          <legend className="sr-only">Government ID</legend>
          <div className="flex items-center gap-2.5">
            <span className={SECTION_ICON_CLASS} aria-hidden="true">
              <IdCard size={16} className="text-[#51A7B0]" />
            </span>
            <h3 className="text-sm font-black text-[#262A2B]">Government ID (optional)</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {IDENTITY_DOCUMENT_OPTIONS.map((option) => (
              <SelectableOption
                key={option.id}
                name="identity-proof"
                option={option}
                selected={value.identityDocType === option.id}
                onSelect={controller.setIdentityType}
              />
            ))}
          </div>
          {at("identityType") && (
            <p className="text-[11px] font-bold text-rose-700">{issues.identityType}</p>
          )}

          {value.identityDocType === OTHER_DOCUMENT_OPTION_ID && (
            <div className="space-y-1.5">
              <label
                htmlFor="identity-other-name"
                className="block text-xs font-black text-[#262A2B]"
              >
                Government ID document name <span className="text-[#51A7B0]">*</span>
              </label>
              <input
                id="identity-other-name"
                type="text"
                value={value.identityDocOtherName || ""}
                onChange={(e) => controller.setIdentityOtherName(e.target.value)}
                placeholder="Enter the document name"
                className="w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#CCE2E5] text-xs sm:text-sm font-semibold text-[#262A2B] placeholder:text-[#A79484] focus:outline-none focus:border-[#51A7B0]"
              />
              {at("identityOtherName") && (
                <p className="text-[11px] font-bold text-rose-700">{issues.identityOtherName}</p>
              )}
            </div>
          )}

          {/* Aadhaar QR / Masking Tip (Handover §17) */}
          <div className="p-3 bg-[#EFF7F8] rounded-2xl border border-[#CCE2E5] text-[11px] text-[#485051] leading-relaxed flex items-start gap-2 shadow-2xs">
            <span className="text-[#51A7B0] font-black text-xs">💡</span>
            <div>
              <p className="font-bold text-[#262A2B]">Aadhaar Privacy Tip:</p>
              <p>Keep photo, name, and QR code clearly visible. You may mask the first 8 digits of your Aadhaar number for added privacy.</p>
            </div>
          </div>

          <DocumentSlot
            slot="identity"
            label="Upload ID"
            helper="Make sure your name is clearly visible."
            typeLabel={labelForIdentityOption(value.identityDocType)}
            controller={controller}
            authHeaders={authHeaders}
            error={at("identityDoc")}
          />
        </fieldset>

        <PrivacyNote />

        {reasonDialogOpen && (
          <ReasonDialog
            name="identity-skip-reason"
            options={IDENTITY_SKIP_REASON_OPTIONS}
            selected={value.identitySkipReason || ""}
            onSelect={controller.setIdentitySkipReason}
            otherValue={value.identitySkipReasonOther || ""}
            onOtherChange={controller.setIdentitySkipReasonOther}
            onBack={controller.closeReasonDialog}
            onContinue={confirmReason}
            canContinue={controller.reasonChosen}
          />
        )}
      </div>
    );
  }

  /* ═══ SCREEN 2 — PROPERTY ADDRESS ═══ */
  return (
    <div className="space-y-5">
      <ScreenHeader part="2 of 2" heading="Verify property address" />

      <WhyWeVerify>To check the property address you entered.</WhyWeVerify>

      <fieldset className="space-y-3 min-w-0">
        <legend className="sr-only">Address proof</legend>
        <div className="flex items-center gap-2.5">
          <span className={SECTION_ICON_CLASS} aria-hidden="true">
            <MapPinHouse size={16} className="text-[#51A7B0]" />
          </span>
          <h3 className="text-sm font-black text-[#262A2B]">Address proof (optional)</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {OWNERSHIP_DOCUMENT_OPTIONS.map((option) => (
            <SelectableOption
              key={option.id}
              name="address-proof"
              option={option}
              selected={value.ownershipDocType === option.id}
              onSelect={controller.setOwnershipType}
            />
          ))}
        </div>
        {at("ownershipType") && (
          <p className="text-[11px] font-bold text-rose-700">{issues.ownershipType}</p>
        )}

        {value.ownershipDocType === OTHER_DOCUMENT_OPTION_ID && (
          <div className="space-y-1.5">
            <label
              htmlFor="ownership-other-name"
              className="block text-xs font-black text-[#262A2B]"
            >
              Address proof document name <span className="text-[#51A7B0]">*</span>
            </label>
            <input
              id="ownership-other-name"
              type="text"
              value={value.ownershipDocOtherName || ""}
              onChange={(e) => controller.setOwnershipOtherName(e.target.value)}
              placeholder="Enter the document name"
              className="w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#CCE2E5] text-xs sm:text-sm font-semibold text-[#262A2B] placeholder:text-[#A79484] focus:outline-none focus:border-[#51A7B0]"
            />
            {at("ownershipOtherName") && (
              <p className="text-[11px] font-bold text-rose-700">{issues.ownershipOtherName}</p>
            )}
          </div>
        )}

        <DocumentSlot
          slot="ownership"
          label="Upload document"
          helper="Make sure the property address is clearly visible."
          typeLabel={labelForOwnershipOption(value.ownershipDocType)}
          controller={controller}
          authHeaders={authHeaders}
          error={at("ownershipDoc")}
        />
      </fieldset>

      <PrivacyNote />

      {reasonDialogOpen && (
        <ReasonDialog
          name="address-skip-reason"
          options={ADDRESS_SKIP_REASON_OPTIONS}
          selected={value.addressSkipReason || ""}
          onSelect={controller.setAddressSkipReason}
          otherValue={value.addressSkipReasonOther || ""}
          onOtherChange={controller.setAddressSkipReasonOther}
          onBack={controller.closeReasonDialog}
          onContinue={confirmReason}
          canContinue={controller.reasonChosen}
        />
      )}
    </div>
  );
}
