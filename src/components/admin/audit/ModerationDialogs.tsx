"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, PauseCircle, RotateCcw, Trash2, X } from "lucide-react";
import {
  DELETE_CONFIRMATION_WORD,
  DELETION_REASONS,
  REJECTION_REASONS,
  SUSPENSION_PRESETS,
  SUSPENSION_REASONS,
  jaipurToday,
  validateDeletion,
  validateRejection,
  validateSuspension,
} from "@/lib/listing-moderation";
import { FieldError } from "./AuditPrimitives";

/**
 * The confirmation dialogs behind every destructive or owner-visible action.
 *
 * Each one validates with the very same functions the API route runs, imported
 * from `listing-moderation`, so the message a moderator sees inline is the
 * message the server would have produced. The client copy exists to explain the
 * problem before a round trip — it is never the control. The server re-validates
 * every field regardless of what the browser decided.
 */

// ─────────────────────────────────────────────────────────────────────────────
// SHELL
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Modal shell with focus management: focus moves in on open, Tab is kept
 * inside, Escape closes, and focus returns to whatever opened it.
 */
function Dialog({
  title,
  description,
  tone,
  icon,
  onClose,
  children,
  footer,
}: {
  title: string;
  description: string;
  tone: "danger" | "warn" | "success";
  icon: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const firstField = containerRef.current?.querySelector<HTMLElement>(
      "input:not([type='hidden']), textarea, select, button:not([data-dialog-close])"
    );
    (firstField ?? containerRef.current)?.focus();
    return () => restoreFocusRef.current?.focus?.();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = containerRef.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])"
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const tones = {
    danger: "bg-[#EAF6F7] text-[#2B6E76] border-[#B8DCE0]",
    warn: "bg-[#EFF7F8] text-[#925408] border-[#B8DCE0]",
    success: "bg-[#EAF6F7] text-[#222626] border-[#A8D6DB]",
  } as const;

  return (
    <div className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white border-t sm:border border-[#CCE2E5] rounded-t-3xl sm:rounded-3xl shadow-2xl focus:outline-none"
      >
        <header className="flex items-start gap-3 px-5 pt-5 pb-4 border-b border-[#D5E7E9]">
          <span
            className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${tones[tone]}`}
            aria-hidden="true"
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-black text-[15px] text-[#262A2B]">
              {title}
            </h2>
            <p id={descriptionId} className="text-[12px] font-semibold text-[#485051] mt-0.5">
              {description}
            </p>
          </div>
          <button
            type="button"
            data-dialog-close
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#EFF7F8] text-[#485051] hover:bg-[#E2F1F3] flex items-center justify-center shrink-0 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]"
            aria-label="Close dialog"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">{children}</div>

        <footer className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 px-5 py-4 border-t border-[#D5E7E9] bg-[#F5FAFB] rounded-b-3xl">
          {footer}
        </footer>
      </div>
    </div>
  );
}

function ReasonRadioGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  errorId,
  invalid,
}: {
  legend: string;
  name: string;
  options: ReadonlyArray<{ code: T; label: string }>;
  value: T | "";
  onChange: (code: T) => void;
  errorId: string;
  invalid: boolean;
}) {
  return (
    <fieldset
      aria-describedby={invalid ? errorId : undefined}
      aria-invalid={invalid || undefined}
    >
      <legend className="text-[11px] font-black uppercase tracking-wide text-[#616D6E] mb-2">
        {legend}
      </legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((option) => {
          const selected = value === option.code;
          return (
            <label
              key={option.code}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border-2 cursor-pointer transition text-[12px] font-bold ${
                selected
                  ? "border-[#51A7B0] bg-[#EAF6F7] text-[#2B6E76]"
                  : "border-[#CCE2E5] bg-white text-[#262A2B] hover:bg-[#F5FAFB]"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option.code}
                checked={selected}
                onChange={() => onChange(option.code)}
                className="w-4 h-4 accent-[#51A7B0] shrink-0"
              />
              <span>{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
  tone,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone: "danger" | "warn" | "success";
}) {
  const tones = {
    danger: "bg-[#A32A12] hover:bg-[#2B6E76]",
    warn: "bg-[#51A7B0] hover:bg-[#3F9099]",
    success: "bg-[#343434] hover:bg-[#222626]",
  } as const;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`px-5 py-2.5 rounded-xl text-white text-[12px] font-black transition disabled:opacity-55 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#262A2B] ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

function CancelButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-5 py-2.5 rounded-xl bg-white border-2 border-[#CCE2E5] text-[#262A2B] text-[12px] font-black hover:bg-[#EFF7F8] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]"
    >
      Cancel
    </button>
  );
}

const textareaClass =
  "w-full px-3.5 py-3 rounded-xl border-2 border-[#CCE2E5] bg-white text-[13px] font-medium text-[#262A2B] outline-none transition focus:border-[#51A7B0] focus:ring-2 focus:ring-[#51A7B0]/15 resize-y";

// ─────────────────────────────────────────────────────────────────────────────
// APPROVE
// ─────────────────────────────────────────────────────────────────────────────

export function ApproveDialog({
  title,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      title="Approve and publish this listing?"
      description="It becomes publicly visible through the normal publication flow."
      tone="success"
      icon={<CheckCircle2 size={19} />}
      onClose={onCancel}
      footer={
        <>
          <CancelButton onClick={onCancel} />
          <PrimaryButton tone="success" onClick={onConfirm} disabled={busy}>
            {busy ? "Publishing…" : "Approve Listing Live"}
          </PrimaryButton>
        </>
      }
    >
      <p className="text-[13px] font-semibold text-[#485051] leading-relaxed">
        <span className="font-black text-[#262A2B]">{title}</span> will be marked approved and
        appear in Nagpur search results and on the homepage. A record of this approval, with your
        name and the server timestamp, is added to the listing&rsquo;s activity history.
      </p>
      <p className="text-[12px] font-semibold text-[#616D6E]">
        You can suspend the listing later if something needs correcting.
      </p>
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// REJECT
// ─────────────────────────────────────────────────────────────────────────────

export interface RejectPayload {
  reasonCode: string;
  feedback: string;
}

export function RejectDialog({
  busy,
  serverError,
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  serverError: string | null;
  onCancel: () => void;
  onConfirm: (payload: RejectPayload) => void;
}) {
  const [reasonCode, setReasonCode] = useState<string>("");
  const [feedback, setFeedback] = useState("");
  const [touched, setTouched] = useState(false);
  const reasonErrorId = useId();
  const feedbackErrorId = useId();

  const validation = validateRejection({ reasonCode, feedback });
  const failure = validation.ok ? null : validation;
  const showError = (field: string) =>
    touched && failure?.field === field ? failure.error : null;

  return (
    <Dialog
      title="Reject with feedback"
      description="The owner needs to know exactly what to fix before resubmitting."
      tone="danger"
      icon={<AlertTriangle size={19} />}
      onClose={onCancel}
      footer={
        <>
          <CancelButton onClick={onCancel} />
          <PrimaryButton
            tone="danger"
            disabled={busy}
            onClick={() => {
              setTouched(true);
              if (!validation.ok) return;
              onConfirm({ reasonCode, feedback: validation.feedback });
            }}
          >
            {busy ? "Sending…" : "Reject & Send Feedback"}
          </PrimaryButton>
        </>
      }
    >
      <div>
        <ReasonRadioGroup
          legend="Rejection reason"
          name="rejection-reason"
          options={REJECTION_REASONS}
          value={reasonCode as (typeof REJECTION_REASONS)[number]["code"] | ""}
          onChange={(code) => setReasonCode(code)}
          errorId={reasonErrorId}
          invalid={Boolean(showError("reasonCode"))}
        />
        <FieldError id={reasonErrorId} message={showError("reasonCode")} />
      </div>

      <div>
        <label
          htmlFor="rejection-feedback"
          className="block text-[11px] font-black uppercase tracking-wide text-[#616D6E] mb-1.5"
        >
          Feedback for the owner
        </label>
        <textarea
          id="rejection-feedback"
          rows={4}
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          aria-describedby={showError("feedback") ? feedbackErrorId : undefined}
          aria-invalid={Boolean(showError("feedback")) || undefined}
          placeholder="Explain what is wrong and what the owner should change, e.g. the ownership document is unreadable and needs re-uploading."
          className={textareaClass}
        />
        <FieldError id={feedbackErrorId} message={showError("feedback")} />
      </div>

      {serverError && (
        <p role="alert" className="text-[12px] font-bold text-[#A32A12]">
          {serverError}
        </p>
      )}
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUSPEND
// ─────────────────────────────────────────────────────────────────────────────

export interface SuspendPayload {
  reasonCode: string;
  description: string;
  presetId: string;
  fromDate?: string;
  fromTime?: string;
  toDate?: string;
  toTime?: string;
}

export function SuspendDialog({
  busy,
  serverError,
  onCancel,
  onConfirm,
  onRequestPermanentDelete,
}: {
  busy: boolean;
  serverError: string | null;
  onCancel: () => void;
  onConfirm: (payload: SuspendPayload) => void;
  onRequestPermanentDelete: () => void;
}) {
  const today = jaipurToday();
  const [reasonCode, setReasonCode] = useState<string>("");
  const [description, setDescription] = useState("");
  const [presetId, setPresetId] = useState<string>("");
  const [fromDate, setFromDate] = useState(today);
  const [fromTime, setFromTime] = useState("09:00");
  const [toDate, setToDate] = useState("");
  const [toTime, setToTime] = useState("18:00");
  const [touched, setTouched] = useState(false);

  const reasonErrorId = useId();
  const descriptionErrorId = useId();
  const presetErrorId = useId();
  const fromErrorId = useId();
  const toErrorId = useId();

  const payload: SuspendPayload = {
    reasonCode,
    description,
    presetId,
    fromDate,
    fromTime,
    toDate,
    toTime,
  };
  const validation = validateSuspension(payload);
  const failure = validation.ok ? null : validation;
  const showError = (field: string) =>
    touched && failure?.field === field ? failure.error : null;

  const isCustom = presetId === "custom";

  return (
    <Dialog
      title="Suspend this listing"
      description="It stops appearing publicly for the period you choose."
      tone="warn"
      icon={<PauseCircle size={19} />}
      onClose={onCancel}
      footer={
        <>
          <CancelButton onClick={onCancel} />
          <PrimaryButton
            tone="warn"
            disabled={busy}
            onClick={() => {
              setTouched(true);
              if (!validation.ok) return;
              onConfirm(payload);
            }}
          >
            {busy ? "Suspending…" : "Confirm Suspension"}
          </PrimaryButton>
        </>
      }
    >
      <div>
        <ReasonRadioGroup
          legend="Suspension reason"
          name="suspension-reason"
          options={SUSPENSION_REASONS}
          value={reasonCode as (typeof SUSPENSION_REASONS)[number]["code"] | ""}
          onChange={(code) => setReasonCode(code)}
          errorId={reasonErrorId}
          invalid={Boolean(showError("reasonCode"))}
        />
        <FieldError id={reasonErrorId} message={showError("reasonCode")} />
      </div>

      <div>
        <label
          htmlFor="suspension-description"
          className="block text-[11px] font-black uppercase tracking-wide text-[#616D6E] mb-1.5"
        >
          Explanation for the owner
        </label>
        <textarea
          id="suspension-description"
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          aria-describedby={showError("description") ? descriptionErrorId : undefined}
          aria-invalid={Boolean(showError("description")) || undefined}
          placeholder="Explain why the listing is being taken down so the owner understands the decision."
          className={textareaClass}
        />
        <FieldError id={descriptionErrorId} message={showError("description")} />
      </div>

      <div>
        <fieldset>
          <legend className="text-[11px] font-black uppercase tracking-wide text-[#616D6E] mb-2">
            Suspension period
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SUSPENSION_PRESETS.map((preset) => {
              // Permanent deletion is not a suspension length. It is offered
              // here because that is where a moderator looks for it, but it
              // hands off to the separate irreversible-action path instead of
              // ever being submitted as a window.
              if (preset.isDeletion) {
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={onRequestPermanentDelete}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border-2 border-[#B8DCE0] bg-[#EAF6F7] text-[#2B6E76] text-[12px] font-black text-left hover:bg-[#FBE0D7] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A32A12]"
                  >
                    <Trash2 size={14} className="shrink-0" aria-hidden="true" />
                    <span>{preset.label}…</span>
                  </button>
                );
              }

              const selected = presetId === preset.id;
              return (
                <label
                  key={preset.id}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border-2 cursor-pointer transition text-[12px] font-bold ${
                    selected
                      ? "border-[#51A7B0] bg-[#EAF6F7] text-[#2B6E76]"
                      : "border-[#CCE2E5] bg-white text-[#262A2B] hover:bg-[#F5FAFB]"
                  }`}
                >
                  <input
                    type="radio"
                    name="suspension-period"
                    value={preset.id}
                    checked={selected}
                    onChange={() => setPresetId(preset.id)}
                    className="w-4 h-4 accent-[#51A7B0] shrink-0"
                  />
                  <span>{preset.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <FieldError id={presetErrorId} message={showError("presetId")} />
      </div>

      {isCustom && (
        <div className="p-3.5 rounded-2xl bg-[#F5FAFB] border border-[#D5E7E9] space-y-3">
          <p className="text-[11px] font-black uppercase tracking-wide text-[#616D6E]">
            Custom period (Nagpur time)
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="suspend-from-date"
                className="block text-[11px] font-bold text-[#485051] mb-1"
              >
                From date
              </label>
              <input
                id="suspend-from-date"
                type="date"
                min={today}
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                aria-describedby={showError("fromDate") ? fromErrorId : undefined}
                aria-invalid={Boolean(showError("fromDate")) || undefined}
                className="input-heritage py-2.5 text-[13px] font-bold"
              />
            </div>
            <div>
              <label
                htmlFor="suspend-from-time"
                className="block text-[11px] font-bold text-[#485051] mb-1"
              >
                From time
              </label>
              <input
                id="suspend-from-time"
                type="time"
                value={fromTime}
                onChange={(event) => setFromTime(event.target.value)}
                className="input-heritage py-2.5 text-[13px] font-bold"
              />
            </div>
          </div>
          <FieldError id={fromErrorId} message={showError("fromDate")} />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="suspend-to-date"
                className="block text-[11px] font-bold text-[#485051] mb-1"
              >
                To date
              </label>
              <input
                id="suspend-to-date"
                type="date"
                min={fromDate || today}
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                aria-describedby={showError("toDate") ? toErrorId : undefined}
                aria-invalid={Boolean(showError("toDate")) || undefined}
                className="input-heritage py-2.5 text-[13px] font-bold"
              />
            </div>
            <div>
              <label
                htmlFor="suspend-to-time"
                className="block text-[11px] font-bold text-[#485051] mb-1"
              >
                To time
              </label>
              <input
                id="suspend-to-time"
                type="time"
                value={toTime}
                onChange={(event) => setToTime(event.target.value)}
                className="input-heritage py-2.5 text-[13px] font-bold"
              />
            </div>
          </div>
          <FieldError id={toErrorId} message={showError("toDate")} />

          <p className="text-[11px] font-semibold text-[#616D6E] leading-relaxed">
            The listing stays live until the From time, then goes down until the To time, at which
            point it is restored automatically.
          </p>
        </div>
      )}

      {serverError && (
        <p role="alert" className="text-[12px] font-bold text-[#A32A12]">
          {serverError}
        </p>
      )}
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// REVOKE
// ─────────────────────────────────────────────────────────────────────────────

export function RevokeDialog({
  restoreLabel,
  busy,
  serverError,
  onCancel,
  onConfirm,
}: {
  restoreLabel: string;
  busy: boolean;
  serverError: string | null;
  onCancel: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");

  return (
    <Dialog
      title="Revoke this suspension?"
      description={`The listing returns to "${restoreLabel}" immediately.`}
      tone="success"
      icon={<RotateCcw size={19} />}
      onClose={onCancel}
      footer={
        <>
          <CancelButton onClick={onCancel} />
          <PrimaryButton tone="success" onClick={() => onConfirm(note.trim())} disabled={busy}>
            {busy ? "Restoring…" : "Revoke Suspension"}
          </PrimaryButton>
        </>
      }
    >
      <div>
        <label
          htmlFor="revoke-note"
          className="block text-[11px] font-black uppercase tracking-wide text-[#616D6E] mb-1.5"
        >
          Note (optional)
        </label>
        <textarea
          id="revoke-note"
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Why the suspension is being lifted early. Recorded in the activity history."
          className={textareaClass}
        />
      </div>

      {serverError && (
        <p role="alert" className="text-[12px] font-bold text-[#A32A12]">
          {serverError}
        </p>
      )}
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PERMANENT DELETE
// ─────────────────────────────────────────────────────────────────────────────

export interface DeletePayload {
  reasonCode: string;
  description: string;
  confirmation: string;
}

export function PermanentDeleteDialog({
  title,
  busy,
  serverError,
  onCancel,
  onConfirm,
}: {
  title: string;
  busy: boolean;
  serverError: string | null;
  onCancel: () => void;
  onConfirm: (payload: DeletePayload) => void;
}) {
  const [reasonCode, setReasonCode] = useState<string>("");
  const [description, setDescription] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [touched, setTouched] = useState(false);

  const reasonErrorId = useId();
  const descriptionErrorId = useId();
  const confirmationErrorId = useId();

  const validation = validateDeletion({ reasonCode, description, confirmation });
  const failure = validation.ok ? null : validation;
  const showError = (field: string) =>
    touched && failure?.field === field ? failure.error : null;

  return (
    <Dialog
      title="Permanently delete this listing"
      description="This cannot be undone. The listing and its data are removed."
      tone="danger"
      icon={<Trash2 size={19} />}
      onClose={onCancel}
      footer={
        <>
          <CancelButton onClick={onCancel} />
          <PrimaryButton
            tone="danger"
            disabled={busy || !acknowledged}
            onClick={() => {
              setTouched(true);
              if (!validation.ok || !acknowledged) return;
              onConfirm({ reasonCode, description: validation.description, confirmation });
            }}
          >
            {busy ? "Deleting…" : "Delete Permanently"}
          </PrimaryButton>
        </>
      }
    >
      <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#EAF6F7] border border-[#B8DCE0]">
        <AlertTriangle size={16} className="text-[#2B6E76] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-[12px] font-bold text-[#2B6E76] leading-relaxed">
          <span className="break-words">{title}</span> will be removed from Property Clinic. Suspending the
          listing instead keeps it recoverable.
        </p>
      </div>

      <div>
        <ReasonRadioGroup
          legend="Deletion reason"
          name="deletion-reason"
          options={DELETION_REASONS}
          value={reasonCode as (typeof DELETION_REASONS)[number]["code"] | ""}
          onChange={(code) => setReasonCode(code)}
          errorId={reasonErrorId}
          invalid={Boolean(showError("reasonCode"))}
        />
        <FieldError id={reasonErrorId} message={showError("reasonCode")} />
      </div>

      <div>
        <label
          htmlFor="deletion-description"
          className="block text-[11px] font-black uppercase tracking-wide text-[#616D6E] mb-1.5"
        >
          Reason detail (kept in the deletion record)
        </label>
        <textarea
          id="deletion-description"
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          aria-describedby={showError("description") ? descriptionErrorId : undefined}
          aria-invalid={Boolean(showError("description")) || undefined}
          placeholder="Record why this listing had to be removed rather than suspended."
          className={textareaClass}
        />
        <FieldError id={descriptionErrorId} message={showError("description")} />
      </div>

      <div>
        <label
          htmlFor="deletion-confirmation"
          className="block text-[11px] font-black uppercase tracking-wide text-[#616D6E] mb-1.5"
        >
          Type {DELETE_CONFIRMATION_WORD} to confirm
        </label>
        <input
          id="deletion-confirmation"
          type="text"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={showError("confirmation") ? confirmationErrorId : undefined}
          aria-invalid={Boolean(showError("confirmation")) || undefined}
          placeholder={DELETE_CONFIRMATION_WORD}
          className="input-heritage py-2.5 text-[13px] font-black tracking-widest"
        />
        <FieldError id={confirmationErrorId} message={showError("confirmation")} />
      </div>

      <label className="flex items-start gap-2.5 text-[12px] font-bold text-[#262A2B] cursor-pointer">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
          className="w-4 h-4 mt-0.5 accent-[#A32A12] shrink-0"
        />
        <span>I understand this action is irreversible and cannot be recovered.</span>
      </label>

      {serverError && (
        <p role="alert" className="text-[12px] font-bold text-[#A32A12]">
          {serverError}
        </p>
      )}
    </Dialog>
  );
}
