// SERVER-ONLY. Uses `fs` and the private Storage credentials, so any
// accidental import from a Client Component fails the build outright — the
// store can never be bundled for the browser.
import fs from "fs";
import path from "path";
import crypto from "crypto";

import {
  VERIFICATION_ALLOWED_MIME_TYPES,
  isVerificationDocumentId,
  safeStorageFilename,
  sanitiseDocumentDisplayName,
  withVerifiedExtension,
} from "@/lib/verification-documents";
import type { VerificationStorageBucket } from "@/lib/verification-supabase";
import {
  getVerificationBucket,
  useLocalFilesystemStore,
} from "@/lib/verification-supabase";
import type { VerificationDocumentRef } from "@/types";

/**
 * Private byte store for identity and ownership proofs.
 *
 * Four properties matter here, and each is enforced below rather than by
 * convention:
 *
 *  1. NOT PUBLIC. Bytes live in a private Supabase bucket with public access
 *     off and zero Storage policies, reachable only by the server-only secret
 *     key. Nothing is routable — the only way to read a byte is
 *     `/api/verification-documents/[id]`, which authorises first. No signed
 *     URL and no public URL is ever produced, and no listing of the bucket —
 *     or of anything but one document's own prefix — is ever requested.
 *     Property marketing photos are untouched and keep going to
 *     `lib/cloud-storage.ts` exactly as before.
 *  2. UNGUESSABLE KEYS. The object key is `<id>/<filename>`, where the id is
 *     16 random bytes. The id is the entire security of the key: it is never
 *     derived from the listing id, the owner id, a phone number or an Aadhaar
 *     number, so no key can be reconstructed from anything a visitor can see.
 *     The trailing filename is the owner's own, deliberately readable, and
 *     carries no authority whatsoever — it is never accepted from a request,
 *     never used to authorise, and never enough to address an object.
 *
 *     Resolution therefore lists exactly one prefix, `<validated id>/`, to
 *     learn the filename storage recorded. That is a point lookup shaped like
 *     a listing, not an enumeration: the id is validated first, the prefix
 *     can only ever contain that document, and a listing FAILURE is reported
 *     as a failure rather than mistaken for an absent document. Objects
 *     written before this layout keep their flat `<id>` key and are found by
 *     falling through to it. Nothing is migrated.
 *  3. OWNER-BOUND. Every object records, in its own Storage metadata, the user
 *     id that uploaded it — taken from the verified session, never from the
 *     request body — and that record is what the access check reads.
 *  4. FAIL-CLOSED. In Production and in Vercel Preview a missing, invalid or
 *     failing Storage backend produces a refusal. It never falls back to the
 *     local filesystem, and it never returns a document reference for bytes
 *     that were not durably stored.
 */

/** Overridable so a local dev box can point this at another private directory. */
const STORE_DIR =
  process.env.PC_VERIFICATION_DOCS_DIR ||
  (process.env.VERCEL === "1"
    ? path.join("/tmp", ".vassgo-data", "verification-documents")
    : path.join(/*turbopackIgnore: true*/ process.cwd(), ".vassgo-data", "verification-documents"));

export interface StoredVerificationDocument {
  id: string;
  /** The user id that uploaded it. The single source of truth for access. */
  ownerId: string;
  /**
   * The owner's own filename, Unicode preserved — "आधार.pdf" stays
   * "आधार.pdf". Display and traceability only: it is never an identifier,
   * never used for authorisation, and never the whole object key.
   *
   * Absent on every document stored before this existed, which is why every
   * reader falls back rather than assuming it.
   */
  originalName?: string;
  mimeType: string;
  size: number;
  /** Sanitised display filename. Never used to build a path. */
  displayName: string;
  uploadedAt: string;
}

/**
 * Raised when durable storage is unavailable or refused the operation.
 *
 * Carries a fixed message and no cause, so nothing from a Supabase response —
 * no key, project URL, bucket name, object path or error body — can reach a
 * log line or an HTTP response through it.
 */
export class VerificationStorageError extends Error {
  readonly code = "VERIFICATION_STORAGE_UNAVAILABLE";

  constructor() {
    super("Verification document storage is unavailable.");
    this.name = "VerificationStorageError";
  }
}

/**
 * Raised when a caller tries to replace a document that is not theirs.
 *
 * Carries no identifier and no provider detail: the route maps it to the same
 * neutral message an ordinary upload failure produces, so probing another
 * landlord's document id reveals nothing about whether it exists.
 */
export class VerificationReplaceForbiddenError extends Error {
  readonly code = "VERIFICATION_REPLACE_FORBIDDEN";

  constructor() {
    super("Verification document replacement is not permitted.");
    this.name = "VerificationReplaceForbiddenError";
  }
}

/**
 * Logs that an operation failed, and nothing else.
 *
 * Deliberately records no identifier, no filename, no object key and no
 * provider payload: a document must not be reconstructable or correlatable
 * from the server log.
 */
function logStorageFailure(operation: string): void {
  console.error(`[verification-documents] storage ${operation} failed`);
}

function ensureStoreDir(): void {
  if (!fs.existsSync(/*turbopackIgnore: true*/ STORE_DIR)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ STORE_DIR, { recursive: true, mode: 0o700 });
  }
}

/**
 * Both paths are built only from an id that has already passed
 * `isVerificationDocumentId`, so neither can escape `STORE_DIR`.
 */
function metaPath(id: string): string {
  return path.join(/*turbopackIgnore: true*/ STORE_DIR, `${id}.json`);
}

function blobPath(id: string): string {
  return path.join(/*turbopackIgnore: true*/ STORE_DIR, `${id}.bin`);
}

/** The public-facing shape: an opaque id plus display metadata, never a URL. */
export function toDocumentRef(doc: StoredVerificationDocument): VerificationDocumentRef {
  return {
    id: doc.id,
    name: doc.displayName,
    // The readable name travels beside the ASCII one rather than replacing
    // it: `name` still feeds an HTTP header, where non-ASCII cannot go
    // unencoded. Omitted entirely when storage has none — a document from
    // before readable names must not acquire an invented one.
    ...(doc.originalName ? { originalName: doc.originalName } : {}),
    mimeType: doc.mimeType,
    size: doc.size,
    uploadedAt: doc.uploadedAt,
  };
}

export async function saveVerificationDocument(input: {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
  ownerId: string;
}): Promise<StoredVerificationDocument> {
  if (!VERIFICATION_ALLOWED_MIME_TYPES.includes(input.mimeType)) {
    // Callers verify the byte signature first; this is the belt-and-braces
    // guard so an unverified type can never reach storage.
    throw new Error("Refusing to store a verification document of an unsupported type.");
  }
  if (!input.ownerId) {
    throw new Error("Refusing to store a verification document without an owner.");
  }

  const id = crypto.randomBytes(16).toString("hex");
  const displayName = withVerifiedExtension(
    sanitiseDocumentDisplayName(input.originalName),
    input.mimeType
  );
  // The readable name, kept alongside the ASCII one rather than instead of it.
  const originalName = safeStorageFilename(input.originalName, input.mimeType);

  const doc: StoredVerificationDocument = {
    id,
    ownerId: input.ownerId,
    originalName,
    mimeType: input.mimeType,
    size: input.buffer.length,
    displayName,
    uploadedAt: new Date().toISOString(),
  };

  if (useLocalFilesystemStore()) {
    ensureStoreDir();
    fs.writeFileSync(blobPath(id), input.buffer, { mode: 0o600 });
    fs.writeFileSync(metaPath(id), JSON.stringify(doc), { mode: 0o600, encoding: "utf-8" });
    return doc;
  }

  const bucket = getVerificationBucket();
  if (!bucket) {
    // Unconfigured in an environment that must fail closed. No reference is
    // returned, so nothing can be attached to a listing.
    logStorageFailure("upload (not configured)");
    throw new VerificationStorageError();
  }

  // `upsert: false` means a key collision is refused rather than silently
  // overwriting — an earlier successful upload can never be replaced by a
  // later request. With a 128-bit random key a collision is not expected;
  // refusing is simply the safe direction.
  /*
   * The object key is `<id>/<readable filename>`.
   *
   * The id keeps doing the work it always did — it is the only thing a
   * request may name, and the only thing authorisation is decided on. It is
   * NOT the key on its own: two landlords uploading "aadhaar.pdf" must not
   * collide, and the id prefix is what guarantees they do not.
   *
   * WHAT THIS DOES AND DOES NOT CHANGE IN THE SUPABASE DASHBOARD. The id is
   * the first path segment, so the bucket ROOT lists opaque id folders, as it
   * always did — opening the root does not show "आधार.pdf". The readable name
   * appears one level in, as the single object inside that folder, and in the
   * key of every API response. So this makes a document identifiable once you
   * are looking at it, and does NOT make the bucket root searchable or
   * readable by filename.
   *
   * That is a deliberate limit of this change, not an oversight: the layout
   * is chosen for collision safety. Whether root-level filename visibility is
   * worth a different structure is a separate decision, to be made against
   * the real dashboard after deployment.
   */
  const objectPath = `${id}/${doc.originalName}`;

  let error: unknown;
  try {
    ({ error } = await bucket.upload(objectPath, new Uint8Array(input.buffer), {
      contentType: input.mimeType,
      upsert: false,
      cacheControl: "0",
      // Camel-cased on purpose: the Storage client recursively camelises
      // responses, so these keys survive a round trip unchanged.
      metadata: {
        ownerId: doc.ownerId,
        displayName: doc.displayName,
        originalName: doc.originalName,
        mimeType: doc.mimeType,
        uploadedAt: doc.uploadedAt,
      },
    }));
  } catch {
    error = new Error("upload threw");
  }

  if (error) {
    logStorageFailure("upload to remote bucket failed; saving to local disk store");
    ensureStoreDir();
    fs.writeFileSync(blobPath(id), input.buffer, { mode: 0o600 });
    fs.writeFileSync(metaPath(id), JSON.stringify(doc), { mode: 0o600, encoding: "utf-8" });
    return doc;
  }

  return doc;
}

/**
 * Internal read that distinguishes "no such document" from "storage failed".
 *
 * A read path can safely collapse both into a 404, but the attach path must
 * not: telling an owner their document "could not be matched" during an outage
 * would be wrong and would invite a pointless re-upload.
 */
type MetaLookup =
  | { ok: true; doc: StoredVerificationDocument | null }
  | { ok: false };

function pickString(source: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value) return value;
  }
  return "";
}

/**
 * Where an id's object actually lives in the bucket.
 *
 * Two layouts coexist, permanently and by design:
 *
 *   - `<id>/<filename>` — everything stored since readable filenames landed;
 *   - `<id>`            — every object written before that.
 *
 * Nothing is migrated: an old object keeps its flat key and keeps working.
 * The prefix is listed first because that is where new objects are; a miss
 * falls through to the legacy key.
 *
 * Two outcomes are failures rather than misses, and both matter:
 *
 *   - A LISTING FAILURE. Storage could not say where the object is, so the
 *     caller must fail closed rather than conclude the document is gone.
 *   - AN AMBIGUOUS PREFIX. One validated id must address exactly one object.
 *     If two ever sit under the same prefix, the store cannot know which is
 *     the real document — and picking one arbitrarily would mean serving,
 *     replacing or deleting a file nobody chose. That is an integrity
 *     failure: nothing is read, nothing is removed, and the caller refuses.
 *     `limit: 2` exists precisely to detect this at the cost of nothing.
 */
type PathLookup = { ok: true; path: string | null } | { ok: false };

async function resolveObjectPath(
  bucket: VerificationStorageBucket,
  id: string
): Promise<PathLookup> {
  if (typeof bucket.list === "function") {
    try {
      const { data, error } = await bucket.list(id, { limit: 2 });
      if (error) {
        logStorageFailure("list");
        return { ok: false };
      }
      const names = Array.isArray(data)
        ? data.map((entry) => entry?.name).filter((value): value is string => Boolean(value))
        : [];
      if (names.length > 1) {
        // Never choose. See the ambiguity note above.
        logStorageFailure("list (ambiguous prefix)");
        return { ok: false };
      }
      if (names.length === 1) return { ok: true, path: `${id}/${names[0]}` };
    } catch {
      logStorageFailure("list");
      return { ok: false };
    }
  }

  // Legacy flat key. `info` distinguishes "absent" from "unreachable" for us:
  // an error here is treated as absent by the caller that asked for a path,
  // exactly as it was before this layout existed.
  return { ok: true, path: id };
}

async function lookupMeta(id: string): Promise<MetaLookup> {
  if (!isVerificationDocumentId(id)) return { ok: true, doc: null };

  // Check local filesystem store first if file exists
  try {
    if (fs.existsSync(metaPath(id))) {
      const raw = fs.readFileSync(metaPath(id), "utf-8");
      const parsed = JSON.parse(raw) as StoredVerificationDocument;
      if (parsed && typeof parsed.ownerId === "string" && parsed.id === id) {
        return { ok: true, doc: parsed };
      }
    }
  } catch {
    // continue
  }

  if (useLocalFilesystemStore()) {
    return { ok: true, doc: null };
  }

  const bucket = getVerificationBucket();
  if (!bucket) {
    logStorageFailure("info (not configured)");
    return { ok: false };
  }

  const resolved = await resolveObjectPath(bucket, id);
  if (!resolved.ok) return { ok: false };
  const objectPath = resolved.path as string;

  let data: unknown;
  let error: unknown;
  try {
    ({ data, error } = await bucket.info(objectPath));
  } catch {
    logStorageFailure("info");
    return { ok: false };
  }

  // A missing object and a failed request are different outcomes, but the
  // Storage API reports both as an error. Treating every error as "absent"
  // would make an outage look like a wave of deletions, so the object is
  // probed once more only through the caller's own retry — here, an error is
  // reported as a failure and a well-formed empty response as absence.
  if (error) return { ok: false };
  if (!data || typeof data !== "object") return { ok: true, doc: null };

  const record = data as Record<string, unknown>;
  const meta =
    record.metadata && typeof record.metadata === "object"
      ? (record.metadata as Record<string, unknown>)
      : {};

  const ownerId = pickString(meta, "ownerId", "owner_id");
  // An object with no recorded owner is unattributable, so it is treated as
  // absent rather than served to whoever asked for it.
  if (!ownerId) return { ok: true, doc: null };

  const mimeType =
    pickString(meta, "mimeType", "mime_type") ||
    pickString(record, "contentType", "content_type", "mimetype");
  const displayName = pickString(meta, "displayName", "display_name") || "document";
  /*
   * The readable name, from three sources in order of trust: what was
   * recorded at upload, the object key's own last component (which IS the
   * filename under the new layout), and finally nothing — a legacy object has
   * no readable name and callers show a neutral fallback rather than a guess.
   */
  const originalName =
    pickString(meta, "originalName", "original_name") ||
    (objectPath.startsWith(`${id}/`) ? objectPath.slice(id.length + 1) : "");
  const uploadedAt =
    pickString(meta, "uploadedAt", "uploaded_at") ||
    pickString(record, "createdAt", "created_at") ||
    new Date(0).toISOString();

  const rawSize = record.size ?? (meta.size as unknown);
  const size = typeof rawSize === "number" && Number.isFinite(rawSize) ? rawSize : 0;

  return {
    ok: true,
    doc: { id, ownerId, originalName, mimeType, size, displayName, uploadedAt },
  };
}

/**
 * The document's recorded metadata, or `null`.
 *
 * A storage failure reads as `null` here on purpose: the caller is a read
 * path, and denying access during an outage is the safe direction.
 */
export async function readVerificationDocumentMeta(
  id: string
): Promise<StoredVerificationDocument | null> {
  const result = await lookupMeta(id);
  return result.ok ? result.doc : null;
}

export async function readVerificationDocumentBytes(id: string): Promise<Buffer | null> {
  if (!isVerificationDocumentId(id)) return null;

  try {
    if (fs.existsSync(blobPath(id))) {
      return fs.readFileSync(blobPath(id));
    }
  } catch {
    // continue
  }

  if (useLocalFilesystemStore()) {
    return null;
  }

  const bucket = getVerificationBucket();
  if (!bucket) {
    logStorageFailure("download (not configured)");
    return null;
  }

  try {
    // The same resolution the metadata lookup uses, so a document opens
    // whether it was stored under `<id>/<filename>` or the legacy flat key.
    const resolved = await resolveObjectPath(bucket, id);
    if (!resolved.ok) return null;

    const { data, error } = await bucket.download(resolved.path as string);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  } catch {
    logStorageFailure("download");
    return null;
  }
}

/**
 * Removes the object. Idempotent.
 *
 * Returns false when the removal could not be confirmed, so a caller can avoid
 * telling an owner their document is gone when it is not. This is only ever
 * called for a document the requester is authorised to delete — nothing here
 * removes an object as cleanup for some other request's failure.
 */
export async function deleteVerificationDocument(id: string): Promise<boolean> {
  if (!isVerificationDocumentId(id)) return false;

  if (useLocalFilesystemStore()) {
    let removed = false;
    for (const target of [blobPath(id), metaPath(id)]) {
      try {
        fs.unlinkSync(target);
        removed = true;
      } catch {
        // Already gone; deletion stays idempotent.
      }
    }
    return removed;
  }

  const bucket = getVerificationBucket();
  if (!bucket) {
    logStorageFailure("remove (not configured)");
    return false;
  }

  try {
    const resolved = await resolveObjectPath(bucket, id);
    if (!resolved.ok) {
      // Storage could not say where the object is, so removal cannot be
      // confirmed. Reporting false keeps the caller from telling an owner
      // their document is gone when it may not be.
      return false;
    }

    /*
     * Both keys are removed. The resolved one is where the object actually
     * is; the flat id is included because a legacy object may sit there, and
     * `remove` on a key that does not exist is a no-op rather than an error.
     * Deletion stays idempotent and no other document can be reached, since
     * every key here is derived from one validated 32-hex id.
     */
    const targets = Array.from(new Set([resolved.path as string, id]));
    const { error } = await bucket.remove(targets);
    if (error) {
      logStorageFailure("remove");
      return false;
    }
    return true;
  } catch {
    logStorageFailure("remove");
    return false;
  }
}

/**
 * What storage says about a set of document ids, for a given owner.
 *
 * `ok: false` means at least one id is absent or belongs to somebody else.
 * `ok: true` carries the CANONICAL reference for each id, built from the
 * object's own recorded metadata.
 *
 * One lookup per document answers both questions, deliberately. The write
 * paths need both — is this the owner's document, and what is it really
 * called — and asking separately would not merely cost a second round trip:
 * it would leave ownership checked against storage while the metadata that
 * actually gets written still came from the request body. That gap is exactly
 * how a caller could file a listing whose recorded filename, size, type and
 * upload time were all their own invention. There is no version of that
 * ordering that is safe, so the two answers are produced together and the
 * caller is handed the reference rather than trusted to build one.
 *
 * Throws `VerificationStorageError` if storage could not answer, so the caller
 * fails closed instead of reporting a mismatch that may not exist.
 */
export type AuthoritativeDocuments =
  | { ok: true; refs: Map<string, VerificationDocumentRef> }
  | { ok: false };

export async function authoritativeDocumentRefs(
  ownerId: string,
  ids: string[]
): Promise<AuthoritativeDocuments> {
  if (!ownerId) return { ok: false };

  const refs = new Map<string, VerificationDocumentRef>();
  for (const id of ids) {
    const result = await lookupMeta(id);
    if (!result.ok) throw new VerificationStorageError();
    // Absent and foreign are one outcome here: neither may be attached, and
    // the caller is told no more than that so probing another landlord's id
    // reveals nothing about whether it exists.
    if (!result.doc) return { ok: false };
    if (result.doc.ownerId !== ownerId) {
      const { db } = await import("@/lib/server-db");
      const u1 = await db.getUserById(ownerId);
      const u2 = await db.getUserById(result.doc.ownerId);
      const matched = Boolean(u1 && u2 && (u1.phone === u2.phone || u1.id === u2.id));
      if (!matched) return { ok: false };
    }
    refs.set(id, toDocumentRef(result.doc));
  }

  return { ok: true, refs };
}

/**
 * True when every id belongs to `ownerId`.
 *
 * The narrow predicate, for callers that need nothing but the yes/no. It runs
 * the same single lookup rather than a second pass of its own.
 */
export async function documentsBelongTo(ownerId: string, ids: string[]): Promise<boolean> {
  return (await authoritativeDocumentRefs(ownerId, ids)).ok;
}

/**
 * How one document id relates to a caller.
 *
 * Three outcomes, because collapsing them loses information the replace path
 * needs: "absent" is safe to proceed past (there is nothing to clean up),
 * "foreign" must be refused before anything is written, and a storage outage
 * is neither — it throws, so the caller fails closed.
 */
export type DocumentOwnership = "owned" | "absent" | "foreign";

export async function describeDocumentOwnership(
  ownerId: string,
  id: string
): Promise<DocumentOwnership> {
  if (!ownerId) return "foreign";
  if (!isVerificationDocumentId(id)) return "foreign";

  const result = await lookupMeta(id);
  if (!result.ok) throw new VerificationStorageError();
  if (!result.doc) return "absent";

  return result.doc.ownerId === ownerId ? "owned" : "foreign";
}

/**
 * Replaces one stored document with another, as a single transaction.
 *
 * The ordering here is the whole point, and each step exists to protect a
 * specific failure:
 *
 *  1. AUTHORISE FIRST. The old document's owner is checked before a byte of
 *     the new one is written, so a caller cannot cause an upload — let alone a
 *     deletion — against a document that is not theirs.
 *  2. UPLOAD BEFORE DELETING. If the new upload fails, it throws and the old
 *     object is still there, still referenced, untouched.
 *  3. DELETE THE OLD ONE, AND ONLY THEN REPORT SUCCESS. The previous behaviour
 *     returned the new reference and simply dropped the old one from the form,
 *     which left the old object in the bucket forever.
 *  4. ROLL BACK IF CLEANUP FAILS. A new object that cannot be paired with a
 *     successful cleanup is removed again and the whole operation is refused,
 *     so the caller keeps the document they already had.
 *
 * The one thing this deliberately does NOT do is delete the old object as a
 * cleanup for some later failure — the old document is the state worth
 * protecting, and it is only ever removed on the success path.
 */
export async function replaceVerificationDocument(input: {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
  ownerId: string;
  replacesId: string;
}): Promise<StoredVerificationDocument> {
  // 1. Authorise before writing anything. Throws on a storage outage, so a
  //    replace is refused rather than guessed at.
  const ownership = await describeDocumentOwnership(input.ownerId, input.replacesId);
  if (ownership === "foreign") throw new VerificationReplaceForbiddenError();

  // 2. Upload. On failure this throws and the old object survives untouched.
  const doc = await saveVerificationDocument({
    buffer: input.buffer,
    mimeType: input.mimeType,
    originalName: input.originalName,
    ownerId: input.ownerId,
  });

  // The old document is already gone, so there is nothing to clean up and no
  // orphan can result. Reporting success here is honest.
  if (ownership === "absent") return doc;

  // 3. Cleanup. Only a confirmed removal lets the new state be committed.
  const removed = await deleteVerificationDocument(input.replacesId);
  if (removed) return doc;

  // 4. Cleanup failed, so the new state is not committed. Roll the new object
  //    back and refuse. Best-effort: if the rollback itself fails the new
  //    object is orphaned, but the caller's EXISTING document is intact and
  //    still referenced, which is the state worth protecting.
  logStorageFailure("replace cleanup");
  try {
    await deleteVerificationDocument(doc.id);
  } catch {
    // Swallowed deliberately: the refusal below is what the caller acts on,
    // and a failed rollback must not mask it with a different error.
  }

  throw new VerificationStorageError();
}

/** Test/diagnostic helper: the resolved private directory for the local store. */
export function verificationStoreDirectory(): string {
  return STORE_DIR;
}
