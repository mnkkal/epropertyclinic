/**
 * Unit tests for the Step 5 verification rules and the privacy boundary that
 * keeps verification documents out of public listing responses.
 *
 * Run with:  node --test scripts/test-verification-documents.mts
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  ADDRESS_SKIP_REASON_OPTIONS,
  adminVerificationRows,
  documentCardFilename,
  documentPreviewTitle,
  IDENTITY_DOCUMENT_OPTIONS,
  IDENTITY_SKIP_REASON_OPTIONS,
  OWNERSHIP_DOCUMENT_OPTIONS,
  MAX_STORAGE_FILENAME_BYTES,
  VERIFICATION_ALLOWED_MIME_TYPES,
  VERIFICATION_MAX_FILE_BYTES,
  VERIFICATION_MESSAGES,
  emptyVerification,
  extensionForMimeType,
  findVerificationIssues,
  firstOwnershipIssue,
  firstVerificationIssue,
  isIdentityComplete,
  isIdentityDocumentComplete,
  isOwnershipComplete,
  isOwnershipDocumentComplete,
  isVerificationComplete,
  isOwnershipOption,
  isVerificationDocumentId,
  labelForAddressSkipReason,
  labelForIdentityOption,
  labelForIdentitySkipReason,
  labelForOwnershipOption,
  messageForRejection,
  normaliseVerificationPayload,
  resolveDocumentDeletion,
  rejectVerificationFile,
  safeStorageFilename,
  sanitiseDocumentDisplayName,
  verificationDocumentRefs,
  withAuthoritativeDocuments,
  withVerifiedExtension,
} from "../src/lib/verification-documents.ts";

import {
  DOCUMENT_ACCESS_MESSAGES,
  decideDocumentAccess,
  documentResponseHeaders,
} from "../src/lib/verification-access.ts";

import {
  PRIVATE_VERIFICATION_FIELDS,
  PUBLIC_AUDIENCE,
  propertiesForAudience,
  propertyForAudience,
  stripVerificationDocuments,
} from "../src/lib/property-privacy.ts";

const DOC_A = {
  id: "a1b2c3d4e5f60718293a4b5c6d7e8f90",
  name: "aadhaar.pdf",
  mimeType: "application/pdf",
  size: 1024,
  uploadedAt: "2026-01-01T00:00:00.000Z",
};

const DOC_B = { ...DOC_A, id: "0f1e2d3c4b5a69788796a5b4c3d2e1f0", name: "bill.png", mimeType: "image/png" };
const DOC_C = { ...DOC_A, id: "11112222333344445555666677778888", name: "letter.jpg", mimeType: "image/jpeg" };

/**
 * A document stored since readable filenames landed. `name` is still the
 * ASCII header form — which is precisely why it reads as "pdf" — and
 * `originalName` is what the owner actually uploaded.
 */
const DOC_HINDI = {
  id: "99998888777766665555444433332222",
  name: "pdf.pdf",
  originalName: "आधार.pdf",
  mimeType: "application/pdf",
  size: 2048,
  uploadedAt: "2026-02-02T00:00:00.000Z",
};

/* ── The approved copy ───────────────────────────────────────────────────── */

test("the approved option lists are exactly what Step 5 offers", () => {
  assert.deepEqual(
    IDENTITY_DOCUMENT_OPTIONS.map((o) => o.label),
    ["Aadhaar / Masked Aadhaar", "Voter ID", "Driving licence", "Other government ID"]
  );
  // Passport is deliberately NOT offered as a separate option.
  assert.equal(
    IDENTITY_DOCUMENT_OPTIONS.some((o) => /passport/i.test(o.label)),
    false
  );
  assert.deepEqual(
    OWNERSHIP_DOCUMENT_OPTIONS.map((o) => o.label),
    [
      "Electricity or water bill",
      "Property tax receipt",
      "Sale deed / registry",
      "Other address proof",
    ]
  );
  // Retired, so no longer offered — but still accepted, or saving an existing
  // listing would blank the value it already holds.
  assert.equal(
    OWNERSHIP_DOCUMENT_OPTIONS.some((o) => o.id === "allotment_letter"),
    false
  );
  assert.equal(isOwnershipOption("allotment_letter"), true);
  assert.equal(labelForOwnershipOption("allotment_letter"), "Allotment letter");
  assert.equal(labelForIdentityOption("driving_licence"), "Driving licence");
  assert.equal(labelForIdentityOption("aadhaar"), "Aadhaar / Masked Aadhaar");
});

test("the approved reason lists are exactly what the without-upload path offers", () => {
  assert.deepEqual(
    IDENTITY_SKIP_REASON_OPTIONS.map((o) => o.label),
    [
      "Privacy concern",
      "ID not available right now",
      "I don't have a suitable ID",
      "Having trouble uploading",
      "Other",
    ]
  );
  assert.deepEqual(
    ADDRESS_SKIP_REASON_OPTIONS.map((o) => o.label),
    [
      "Privacy concern",
      "Document not available right now",
      "I don't have a suitable address proof",
      "Having trouble uploading",
      "Other",
    ]
  );

  // One vocabulary of ids across both screens, and exactly one "Other".
  assert.deepEqual(
    IDENTITY_SKIP_REASON_OPTIONS.map((o) => o.id),
    ADDRESS_SKIP_REASON_OPTIONS.map((o) => o.id)
  );
  for (const list of [IDENTITY_SKIP_REASON_OPTIONS, ADDRESS_SKIP_REASON_OPTIONS]) {
    assert.equal(new Set(list.map((o) => o.id)).size, list.length, "ids must be unique");
    assert.equal(list.filter((o) => o.id === "other").length, 1);
  }

  // Stored ids read back as the sentence the owner actually chose.
  assert.equal(labelForIdentitySkipReason("no_suitable_document"), "I don't have a suitable ID");
  assert.equal(
    labelForAddressSkipReason("no_suitable_document"),
    "I don't have a suitable address proof"
  );
  assert.equal(labelForIdentitySkipReason("nonsense"), "");
  assert.equal(labelForAddressSkipReason(undefined), "");
});

test("the reason question is never labelled optional", () => {
  // The document headings say "(optional)"; the reason messages must not,
  // and must not scold the owner for choosing this path either.
  for (const message of [
    VERIFICATION_MESSAGES.identityReasonMissing,
    VERIFICATION_MESSAGES.addressReasonMissing,
  ]) {
    assert.equal(message, "Select one reason to continue.");
    assert.equal(/optional/i.test(message), false);
    assert.equal(/skip|sorry|must|cannot|warning|risk/i.test(message), false);
  }
});

test("the inline validation messages are the approved wording", () => {
  assert.equal(VERIFICATION_MESSAGES.identityTypeMissing, "Select one ID document.");
  assert.equal(VERIFICATION_MESSAGES.identityDocMissing, "Upload your ID proof to continue.");
  assert.equal(VERIFICATION_MESSAGES.ownershipTypeMissing, "Select one ownership document.");
  assert.equal(
    VERIFICATION_MESSAGES.ownershipDocMissing,
    "Upload your ownership proof to continue."
  );
  assert.equal(VERIFICATION_MESSAGES.documentNameMissing, "Enter the document name.");
  assert.equal(VERIFICATION_MESSAGES.unsupportedType, "File not uploaded. Use PDF, JPG or PNG.");
  assert.equal(
    VERIFICATION_MESSAGES.fileTooLarge,
    "File is larger than 10 MB. Choose a smaller file."
  );
  assert.equal(
    VERIFICATION_MESSAGES.propertyNameMissing,
    "Select whose name the property is in."
  );
  assert.equal(
    "authorisationMissing" in VERIFICATION_MESSAGES,
    false,
    "the owner-authorisation upload was removed, so its message must be gone too"
  );
});

/* ── Continue gating: every required functional state ────────────────────── */

test("the empty form needs an answer on each screen, but not a document", () => {
  const state = emptyVerification();

  // The DOCUMENT half of both screens is satisfied by an empty form: uploads
  // are optional, which is what keeps each forward button live so it can open
  // that screen's reason question.
  assert.equal(isIdentityDocumentComplete(state), true);
  assert.equal(isOwnershipDocumentComplete(state), true);

  // The step as a whole is not finished, though: neither screen has a
  // document OR a reason, so nothing may be submitted yet.
  assert.equal(isVerificationComplete(state), false);
  assert.equal(isIdentityComplete(state), false);
  assert.equal(isOwnershipComplete(state), false);
  assert.deepEqual(findVerificationIssues(state), {
    identitySkipReason: VERIFICATION_MESSAGES.identityReasonMissing,
    addressSkipReason: VERIFICATION_MESSAGES.addressReasonMissing,
  });
  assert.equal(firstVerificationIssue(state), VERIFICATION_MESSAGES.identityReasonMissing);
});

test("no reason and no document means no advance, on either screen", () => {
  const identityDone = {
    ...emptyVerification(),
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
  };
  // Identity is settled by its upload; the address screen still is not.
  assert.equal(isIdentityComplete(identityDone), true);
  assert.equal(isOwnershipComplete(identityDone), false);
  assert.equal(isVerificationComplete(identityDone), false);

  const answered = { ...identityDone, addressSkipReason: "privacy_concern" };
  assert.equal(isOwnershipComplete(answered), true);
  assert.equal(isVerificationComplete(answered), true);
});

test("a reason completes a screen exactly as a document would", () => {
  const reasoned = {
    ...emptyVerification(),
    identitySkipReason: "no_suitable_document",
    addressSkipReason: "upload_trouble",
  };
  assert.deepEqual(findVerificationIssues(reasoned), {});
  assert.equal(isVerificationComplete(reasoned), true);
  assert.equal(firstVerificationIssue(reasoned), null);
});

test("an unknown reason id is not an answer", () => {
  for (const bogus of ["", "  ", "because", "PRIVACY_CONCERN", null, undefined, 7, true]) {
    const state = { ...emptyVerification(), identitySkipReason: bogus as never };
    assert.equal(
      findVerificationIssues(state).identitySkipReason,
      VERIFICATION_MESSAGES.identityReasonMissing,
      `"${String(bogus)}" must not count as a reason`
    );
  }
});

test("the Other reason accepts blank details", () => {
  const base = {
    ...emptyVerification(),
    identitySkipReason: "other",
    addressSkipReason: "other",
  };
  // Nothing typed at all.
  assert.equal(isVerificationComplete(base), true);
  // Whitespace only.
  assert.equal(
    isVerificationComplete({ ...base, identitySkipReasonOther: "   ", addressSkipReasonOther: "" }),
    true
  );
  // And with text.
  assert.equal(
    isVerificationComplete({ ...base, identitySkipReasonOther: "Will bring it to the office" }),
    true
  );
});

test("choosing an ID type without uploading is allowed", () => {
  const state = { ...emptyVerification(), identityDocType: "aadhaar" };
  // The type raises nothing on its own; only the still-unanswered screens do.
  assert.equal(findVerificationIssues(state).identityType, undefined);
  assert.equal(findVerificationIssues(state).identityOtherName, undefined);
  assert.equal(isIdentityDocumentComplete(state), true);

  const answered = {
    ...state,
    identitySkipReason: "not_available_now",
    addressSkipReason: "not_available_now",
  };
  assert.deepEqual(findVerificationIssues(answered), {});
  assert.equal(isVerificationComplete(answered), true);
});

test("uploading without a type is the one combination that blocks", () => {
  // An upload with no type would reach the moderation desk unlabelled.
  const state = { ...emptyVerification(), identityDoc: DOC_A };
  assert.equal(findVerificationIssues(state).identityType, VERIFICATION_MESSAGES.identityTypeMissing);
  assert.equal(isIdentityComplete(state), false);

  const ownership = { ...emptyVerification(), ownershipDoc: DOC_B };
  assert.equal(
    findVerificationIssues(ownership).ownershipType,
    VERIFICATION_MESSAGES.ownershipTypeMissing
  );
  assert.equal(isOwnershipComplete(ownership), false);
});

test("an address-proof choice without an upload is allowed", () => {
  const state = {
    ...emptyVerification(),
    identityDocType: "voter_id",
    identityDoc: DOC_A,
    ownershipDocType: "property_tax_receipt",
  };
  // Selecting a type is not uploading one, so the address screen still owes
  // an answer — its type choice raises nothing by itself.
  assert.equal(findVerificationIssues(state).ownershipType, undefined);
  assert.equal(isOwnershipDocumentComplete(state), true);

  const answered = { ...state, addressSkipReason: "privacy_concern" };
  assert.equal(firstVerificationIssue(answered), null);
  assert.equal(isVerificationComplete(answered), true);
});

test("state 13: Other Government ID requires a document name", () => {
  const base = {
    ...emptyVerification(),
    identityDocType: "other",
    identityDoc: DOC_A,
    ownershipDocType: "registry_sale_deed",
    ownershipDoc: DOC_B,
    // The property-name answer is required too, so it is supplied here to
    // isolate what this test is actually about.
    familyMemberOwned: false,
  };
  assert.equal(findVerificationIssues(base).identityOtherName, VERIFICATION_MESSAGES.documentNameMissing);
  assert.equal(isVerificationComplete({ ...base, identityDocOtherName: "  " }), false);
  assert.equal(isVerificationComplete({ ...base, identityDocOtherName: "Driving Licence" }), true);
});

test("state 14: Other Ownership Proof requires a document name", () => {
  const base = {
    ...emptyVerification(),
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    ownershipDocType: "other",
    ownershipDoc: DOC_B,
    familyMemberOwned: false,
  };
  assert.equal(findVerificationIssues(base).ownershipOtherName, VERIFICATION_MESSAGES.documentNameMissing);
  assert.equal(isVerificationComplete({ ...base, ownershipDocOtherName: "Lease Deed" }), true);
});

test("the family-member answer never asks for a second document", () => {
  const base = {
    ...emptyVerification(),
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    ownershipDocType: "allotment_letter",
    ownershipDoc: DOC_B,
  };
  // Either answer completes the step: the ownership document above is the
  // only proof the owner is asked for, whichever name it is in.
  assert.equal(isVerificationComplete({ ...base, familyMemberOwned: true }), true);
  assert.equal(isVerificationComplete({ ...base, familyMemberOwned: false }), true);
  assert.deepEqual(findVerificationIssues({ ...base, familyMemberOwned: true }), {});
  assert.deepEqual(findVerificationIssues({ ...base, familyMemberOwned: false }), {});
});

test("the property-name question opens unanswered rather than pre-claiming ownership", () => {
  assert.equal(emptyVerification().familyMemberOwned, undefined);
});

test("the property-name question no longer gates these screens", () => {
  // The screens now describe ADDRESS verification, so the ownership question
  // was removed from them. Nothing about it blocks Continue any more.
  const unanswered = {
    ...emptyVerification(),
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    ownershipDocType: "allotment_letter",
    ownershipDoc: DOC_B,
  };
  assert.equal(findVerificationIssues(unanswered).propertyName, undefined);
  assert.equal(isVerificationComplete(unanswered), true);
  assert.equal(isOwnershipComplete(unanswered), true);
  assert.equal(isIdentityComplete(unanswered), true);

  // An existing answer is still carried, never rewritten or discarded.
  for (const answer of [true, false]) {
    const answered = { ...unanswered, familyMemberOwned: answer };
    assert.equal(isVerificationComplete(answered), true);
    assert.equal(normaliseVerificationPayload(answered)!.familyMemberOwned, answer);
  }
});

test("an unanswered property-name value is never normalised into a claim of ownership", () => {
  const withoutAnswer = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    ownershipDocType: "allotment_letter",
    ownershipDoc: DOC_B,
  });
  assert.equal(withoutAnswer!.familyMemberOwned, undefined, "must not become false");
  // No longer required, so an unanswered value does not block — but it also
  // must never be invented.
  assert.equal(isVerificationComplete(withoutAnswer!), true);

  // A junk value is discarded rather than coerced.
  assert.equal(normaliseVerificationPayload({ familyMemberOwned: "yes" })!.familyMemberOwned, undefined);

  // Once answered, the stored shape is the unchanged boolean.
  assert.equal(normaliseVerificationPayload({ familyMemberOwned: true })!.familyMemberOwned, true);
  assert.equal(normaliseVerificationPayload({ familyMemberOwned: false })!.familyMemberOwned, false);
});

test("each Step 5 screen gates on its own fields only", () => {
  const identityOnly = {
    ...emptyVerification(),
    identityDocType: "voter_id",
    identityDoc: DOC_A,
  };
  // The identity screen is settled by its upload and is NOT held up by the
  // address screen's unanswered question — that is the isolation this test is
  // about. The address screen answers for itself.
  assert.equal(isIdentityComplete(identityOnly), true);
  assert.equal(isOwnershipComplete(identityOnly), false);
  assert.equal(isVerificationComplete(identityOnly), false);

  const ownershipOnly = {
    ...emptyVerification(),
    ownershipDocType: "property_tax_receipt",
    ownershipDoc: DOC_B,
    familyMemberOwned: true,
  };
  assert.equal(isIdentityComplete(ownershipOnly), false);
  assert.equal(isOwnershipComplete(ownershipOnly), true);

  const both = {
    ...emptyVerification(),
    identityDocType: "voter_id",
    identityDoc: DOC_A,
    ownershipDocType: "property_tax_receipt",
    ownershipDoc: DOC_B,
    familyMemberOwned: true,
  };
  assert.equal(isIdentityComplete(both), true);
  assert.equal(isOwnershipComplete(both), true);
  assert.equal(isVerificationComplete(both), true);
});

test("states 16-17: a fully completed step unblocks Continue", () => {
  const state = {
    ...emptyVerification(),
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    ownershipDocType: "electricity_water_bill",
    ownershipDoc: DOC_B,
    familyMemberOwned: false,
  };
  assert.equal(isVerificationComplete(state), true);
  assert.equal(firstVerificationIssue(state), null);
  assert.deepEqual(findVerificationIssues(state), {});
});

test("an unknown option id never counts as a selection", () => {
  const state = { ...emptyVerification(), identityDocType: "passport-scan", identityDoc: DOC_A };
  assert.equal(findVerificationIssues(state).identityType, VERIFICATION_MESSAGES.identityTypeMissing);
});

/* ── File pre-flight (states 5 and 6) ────────────────────────────────────── */

test("state 5: an unsupported file type is rejected client-side", () => {
  assert.equal(rejectVerificationFile({ size: 10, type: "text/plain", name: "id.txt" }), "unsupported-type");
  assert.equal(rejectVerificationFile({ size: 10, type: "image/svg+xml", name: "id.svg" }), "unsupported-type");
  assert.equal(rejectVerificationFile({ size: 10, type: "image/webp", name: "id.webp" }), "unsupported-type");
  assert.equal(rejectVerificationFile({ size: 10, type: "", name: "id.exe" }), "unsupported-type");
  assert.equal(
    messageForRejection("unsupported-type"),
    "File not uploaded. Use PDF, JPG or PNG."
  );
});

test("state 6: a file over 10 MB is rejected client-side", () => {
  assert.equal(
    rejectVerificationFile({
      size: VERIFICATION_MAX_FILE_BYTES + 1,
      type: "application/pdf",
      name: "deed.pdf",
    }),
    "too-large"
  );
  assert.equal(messageForRejection("too-large"), "File is larger than 10 MB. Choose a smaller file.");
});

test("the three approved formats pass the pre-flight", () => {
  assert.equal(rejectVerificationFile({ size: 900, type: "application/pdf", name: "a.pdf" }), null);
  assert.equal(rejectVerificationFile({ size: 900, type: "image/jpeg", name: "a.jpg" }), null);
  assert.equal(rejectVerificationFile({ size: 900, type: "image/png", name: "a.png" }), null);
  assert.deepEqual([...VERIFICATION_ALLOWED_MIME_TYPES].sort(), [
    "application/pdf",
    "image/jpeg",
    "image/png",
  ]);
});

/* ── Identifiers and filenames ───────────────────────────────────────────── */

test("only a bare 32-hex string is accepted as a document id", () => {
  assert.equal(isVerificationDocumentId(DOC_A.id), true);
  assert.equal(isVerificationDocumentId("../../../etc/passwd"), false);
  assert.equal(isVerificationDocumentId("../" + DOC_A.id), false);
  assert.equal(isVerificationDocumentId(DOC_A.id + ".json"), false);
  assert.equal(isVerificationDocumentId(DOC_A.id.toUpperCase()), false);
  assert.equal(isVerificationDocumentId("prop-jaipur-001"), false);
  assert.equal(isVerificationDocumentId(""), false);
  assert.equal(isVerificationDocumentId(null), false);
});

test("uploaded filenames are reduced to safe display text", () => {
  assert.equal(sanitiseDocumentDisplayName("../../etc/passwd"), "passwd");
  assert.equal(sanitiseDocumentDisplayName("C:\\Users\\me\\deed.pdf"), "deed.pdf");
  const injected = sanitiseDocumentDisplayName('<img src=x onerror="alert(1)">.png');
  assert.ok(!/[<>"'`&/\\]/.test(injected), `markup survived sanitisation: ${injected}`);
  assert.equal(sanitiseDocumentDisplayName(""), "document");
  assert.equal(sanitiseDocumentDisplayName(null), "document");
  assert.equal(sanitiseDocumentDisplayName("a".repeat(300)).length, 80);
  assert.ok(!sanitiseDocumentDisplayName("bill\u0000.pdf").includes("\u0000"));
});

/* ── Readable storage filenames ──────────────────────────────────────────── */

test("an ordinary filename keeps its own script, spaces and extension", () => {
  // The whole point of the change: wherever this name is shown — the
  // moderation desk, the preview title, the object's own key inside its id
  // folder — it must read as the owner wrote it, not as 32 hex characters and
  // not as a transliteration.
  assert.equal(safeStorageFilename("आधार.pdf", "application/pdf"), "आधार.pdf");
  // Which is exactly what the ASCII display path cannot do.
  assert.equal(safeStorageFilename("नाम with spaces.jpeg", "image/jpeg"), "नाम with spaces.jpg");
  assert.equal(safeStorageFilename("café résumé.png", "image/png"), "café résumé.png");
  assert.equal(safeStorageFilename("my aadhaar scan.png", "image/png"), "my aadhaar scan.png");
  assert.equal(safeStorageFilename("Property Tax Receipt 2026.pdf", "application/pdf"),
    "Property Tax Receipt 2026.pdf");

  // The same name the ASCII display path mangles beyond recognition.
  assert.equal(sanitiseDocumentDisplayName("आधार.pdf"), "pdf");
});

test("the extension always tells the truth about the verified content type", () => {
  // The bytes were sniffed before this ran, so the claimed extension loses.
  assert.equal(safeStorageFilename("photo.png", "application/pdf"), "photo.pdf");
  assert.equal(safeStorageFilename("deed.pdf", "image/jpeg"), "deed.jpg");
  assert.equal(safeStorageFilename("noextension", "image/png"), "noextension.png");
  assert.equal(safeStorageFilename("bill.PDF", "application/pdf"), "bill.pdf");
});

test("the verified extension is appended exactly once, never twice", () => {
  /*
   * A name that already ends in the verified extension must not be given
   * another copy. Stripping only ONE trailing extension is not enough: these
   * functions are re-applied to their own output on every save, so a doubled
   * name could never heal itself once written.
   *
   * This is not a hypothetical. Windows hides known extensions by default, so
   * a file a landlord picks as "XYZ.Aadhaar.pdf" is often "XYZ.Aadhaar.pdf.pdf"
   * on disk, and that is the name the browser puts in the multipart part.
   */
  const cases: [string, string, string][] = [
    ["XYZ.Aadhaar.pdf", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.PDF", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.pdf.pdf", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.PDF.pdf", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.pdf.PDF.pdf", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["आधार.pdf", "application/pdf", "आधार.pdf"],
    ["आधार.pdf.pdf", "application/pdf", "आधार.pdf"],
    ["report.final.pdf", "application/pdf", "report.final.pdf"],
    ["report.png", "application/pdf", "report.pdf"],
    ["report", "application/pdf", "report.pdf"],
    // The same rule for both image types, with ".jpeg" treated as ".jpg":
    // it names the same bytes, so it counts as already present.
    ["bill.jpg", "image/jpeg", "bill.jpg"],
    ["bill.jpeg", "image/jpeg", "bill.jpg"],
    ["bill.JPEG", "image/jpeg", "bill.jpg"],
    ["bill.jpg.jpg", "image/jpeg", "bill.jpg"],
    ["bill.jpeg.jpeg", "image/jpeg", "bill.jpg"],
    ["bill.JPG.jpeg", "image/jpeg", "bill.jpg"],
    ["photo.png", "image/png", "photo.png"],
    ["photo.PNG", "image/png", "photo.png"],
    ["photo.png.png", "image/png", "photo.png"],
    ["photo.PNG.png", "image/png", "photo.png"],
  ];

  for (const [raw, mime, expected] of cases) {
    assert.equal(safeStorageFilename(raw, mime), expected, `${raw} + ${mime}`);
    // The ASCII display form follows the same rule, so the readable name and
    // the header name can never disagree about how many extensions there are.
    assert.equal(withVerifiedExtension(raw, mime), expected, `display: ${raw} + ${mime}`);
  }
});

test("ordinary dots inside a filename are never mistaken for extensions", () => {
  // The whole risk of de-duplicating extensions is over-stripping. Only a
  // TRAILING extension is ever removed, so a stem with dots in it survives.
  assert.equal(safeStorageFilename("XYZ.Aadhaar.pdf", "application/pdf"), "XYZ.Aadhaar.pdf");
  assert.notEqual(safeStorageFilename("XYZ.Aadhaar.pdf", "application/pdf"), "XYZ.pdf");

  for (const [raw, mime, expected] of [
    ["report.final.v2.pdf", "application/pdf", "report.final.v2.pdf"],
    ["2026.01.15 receipt.pdf", "application/pdf", "2026.01.15 receipt.pdf"],
    ["a.b.c.d.png", "image/png", "a.b.c.d.png"],
    ["Mr.Sharma.Aadhaar.jpg", "image/jpeg", "Mr.Sharma.Aadhaar.jpg"],
    // A dotted stem whose last segment is a DIFFERENT extension still loses
    // only that one segment.
    ["report.final.png", "application/pdf", "report.final.pdf"],
  ] as [string, string, string][]) {
    assert.equal(safeStorageFilename(raw, mime), expected, `${raw} + ${mime}`);
  }
});

test("de-duplicating the extension keeps every other guarantee", () => {
  // Idempotent, as the save path relies on: re-deriving a stored name is a
  // no-op, and a doubled name collapses on the FIRST pass rather than drifting.
  for (const raw of [
    "XYZ.Aadhaar.pdf.pdf",
    "आधार.pdf",
    "report.final.pdf",
    "bill.jpeg.jpeg",
    "photo.PNG.png",
    "../../etc/passwd.pdf.pdf",
    "",
  ]) {
    for (const mime of VERIFICATION_ALLOWED_MIME_TYPES) {
      const once = safeStorageFilename(raw, mime);
      assert.equal(safeStorageFilename(once, mime), once, `not idempotent: ${raw} / ${mime}`);

      /*
       * The invariant is that the VERIFIED extension never appears twice at
       * the end. A different extension left inside the stem is not a
       * duplicate: "XYZ.Aadhaar.pdf" holding JPEG bytes becomes
       * "XYZ.Aadhaar.pdf.jpg", exactly as "report.png" holding a PDF becomes
       * "report.pdf" — one wrong suffix is dropped, the rest of the name is
       * the owner's and is left alone.
       */
      const ext = extensionForMimeType(mime);
      assert.equal(
        once.toLowerCase().endsWith(`${ext}${ext}`),
        false,
        `the verified extension is doubled: ${once}`
      );
      assert.equal(
        (once.toLowerCase().match(new RegExp(`\\${ext}`, "g")) || []).length <= 1,
        true,
        `the verified extension appears more than once: ${once}`
      );
    }
  }

  // Traversal, byte cap and the empty case are all unaffected.
  assert.equal(safeStorageFilename("../../etc/passwd.pdf.pdf", "application/pdf"), "passwd.pdf");
  assert.equal(safeStorageFilename("", "application/pdf"), "document.pdf");
  /*
   * A leading dot is stripped first, so a file named ".pdf" is a file whose
   * name is the word "pdf" — and "pdf.pdf" is then the honest result, the
   * same as for a file actually named "pdf". Not a duplicated extension: the
   * first "pdf" is the stem.
   */
  assert.equal(safeStorageFilename(".pdf", "application/pdf"), "pdf.pdf");
  assert.equal(safeStorageFilename("pdf", "application/pdf"), "pdf.pdf");

  const long = safeStorageFilename(`${"a".repeat(400)}.pdf.pdf`, "application/pdf");
  assert.equal(Buffer.byteLength(long, "utf-8"), MAX_STORAGE_FILENAME_BYTES);
  assert.ok(long.endsWith(".pdf"));
  assert.equal(long.endsWith(".pdf.pdf"), false);
});

test("separators, traversal and control characters cannot survive into a key", () => {
  const hostile: [string, string][] = [
    ["../../etc/passwd.pdf", "passwd.pdf"],
    ["../../../../root/.ssh/id_rsa.pdf", "id_rsa.pdf"],
    ["..\\..\\windows\\system32\\config.pdf", "config.pdf"],
    ["/absolute/path/deed.pdf", "deed.pdf"],
    ["..", "document.pdf"],
    [".", "document.pdf"],
    ["/", "document.pdf"],
    ["", "document.pdf"],
    ["...leading.pdf", "leading.pdf"],
    // Percent sequences are neutralised as characters, never decoded.
    ["%2e%2e%2fetc.pdf", "2e_2e_2fetc.pdf"],
  ];
  for (const [raw, expected] of hostile) {
    assert.equal(safeStorageFilename(raw, "application/pdf"), expected, `raw: ${raw}`);
  }

  // Whatever the input, the result is a single path segment with no traversal
  // and no control characters — so `<id>/<name>` stays exactly two segments.
  const probes = [
    "../../etc/passwd.pdf",
    "a/b/c.pdf",
    "a\\b\\c.pdf",
    "bill .pdf",
    "line\u000abreak.pdf",
    "tab\u0009here.pdf",
    "del\u007f.pdf",
    "sep\u2028.pdf",
    "..%2f..%2fx.pdf",
    "nul\u0000/../escape.pdf",
    null as unknown as string,
    123 as unknown as string,
    {} as unknown as string,
  ];
  for (const probe of probes) {
    const name = safeStorageFilename(probe, "application/pdf");
    assert.equal(name.includes("/"), false, `slash survived: ${name}`);
    assert.equal(name.includes("\\"), false, `backslash survived: ${name}`);
    assert.equal(name.includes(".."), false, `traversal survived: ${name}`);
    // eslint-disable-next-line no-control-regex
    assert.equal(/[\u0000-\u001F\u007F\u2028\u2029]/.test(name), false, "a control char survived");
    assert.notEqual(name, "");
    assert.equal(name.startsWith("."), false, `a dotfile was produced: ${name}`);
    assert.equal(`abc/${name}`.split("/").length, 2);
  }
});

test("invisible Unicode format characters are removed, letters are not", () => {
  /*
   * Cf characters render as nothing at all. A name carrying one looks
   * identical to a name without it, which is exactly what makes it useful for
   * deceiving the person reading it — U+202E in particular reverses
   * everything after it, so a moderator sees an extension that is not the one
   * on the file.
   *
   * Built from code points on purpose. A literal invisible character in a
   * test file is one nobody reviewing the test can see either, and it does
   * not survive a copy-paste intact.
   */
  const ch = (cp: number) => String.fromCodePoint(cp);
  const RLO = ch(0x202e);

  const invisibles: [string, number][] = [
    ["U+202E right-to-left override", 0x202e],
    ["U+202D left-to-right override", 0x202d],
    ["U+202A left-to-right embedding", 0x202a],
    ["U+2066 left-to-right isolate", 0x2066],
    ["U+2067 right-to-left isolate", 0x2067],
    ["U+2068 first-strong isolate", 0x2068],
    ["U+2069 pop directional isolate", 0x2069],
    ["U+200B zero-width space", 0x200b],
    ["U+200C zero-width non-joiner", 0x200c],
    ["U+200D zero-width joiner", 0x200d],
    ["U+200E left-to-right mark", 0x200e],
    ["U+200F right-to-left mark", 0x200f],
    ["U+2060 word joiner", 0x2060],
    ["U+FEFF byte order mark", 0xfeff],
    ["U+2028 line separator", 0x2028],
    ["U+2029 paragraph separator", 0x2029],
    ["U+0000 null", 0x0000],
    ["U+007F delete", 0x007f],
  ];

  const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

  for (const [label, cp] of invisibles) {
    const c = ch(cp);
    // Leading, embedded and trailing: none of the three may survive.
    assert.equal(safeStorageFilename(`${c}aadhaar.pdf`, "application/pdf"), "aadhaar.pdf", label);
    assert.equal(safeStorageFilename(`aad${c}haar.pdf`, "application/pdf"), "aadhaar.pdf", label);
    assert.equal(safeStorageFilename(`aadhaar${c}.pdf`, "application/pdf"), "aadhaar.pdf", label);
    // And inside a Devanagari name, where every letter must still come back.
    assert.equal(safeStorageFilename(`आ${c}धार.pdf`, "application/pdf"), "आधार.pdf", label);

    for (const mime of VERIFICATION_ALLOWED_MIME_TYPES) {
      const name = safeStorageFilename(`x${c}y.anything`, mime);
      assert.equal(INVISIBLE.test(name), false, `${label}: something invisible reached the key`);
      assert.equal(name.startsWith("xy."), true, `${label}: ${name}`);
    }
  }

  // The override attack itself: "invoice<RLO>fdp.exe" is what a moderator
  // reads as "invoiceexe.pdf".
  assert.equal(safeStorageFilename(`invoice${RLO}fdp.exe`, "application/pdf"), "invoicefdp.pdf");

  // Several at once, mixed scripts.
  assert.equal(
    safeStorageFilename(`${ch(0xfeff)}आ${RLO}धा${ch(0x200b)}र.pdf`, "application/pdf"),
    "आधार.pdf"
  );

  // The visible extension still comes only from the verified bytes, so a
  // stripped override can never leave a name claiming to be something else.
  assert.equal(safeStorageFilename(`${RLO}fdp.pdf`, "image/png"), "fdp.png");
  for (const [mime, ext] of [
    ["application/pdf", ".pdf"],
    ["image/png", ".png"],
    ["image/jpeg", ".jpg"],
  ]) {
    assert.ok(safeStorageFilename(`report${ch(0x202e)}.exe`, mime).endsWith(ext));
  }

  // A name that is nothing BUT invisibles has no readable content at all.
  assert.equal(safeStorageFilename(`${RLO}${ch(0x200b)}${ch(0xfeff)}`, "application/pdf"), "document.pdf");

  // Genuine letters and combining marks of every script are untouched: the
  // rule is about invisibility, never about being non-Latin.
  assert.equal(safeStorageFilename("आधार.pdf", "application/pdf"), "आधार.pdf");
  assert.equal(safeStorageFilename("हिंदी नाम.pdf", "application/pdf"), "हिंदी नाम.pdf");
  assert.equal(safeStorageFilename("বাংলা.png", "image/png"), "বাংলা.png");
  assert.equal(safeStorageFilename("ਪੰਜਾਬੀ.jpeg", "image/jpeg"), "ਪੰਜਾਬੀ.jpg");
  assert.equal(safeStorageFilename("café.png", "image/png"), "café.png");
});

test("a filename is capped in bytes, not characters, and never mid-codepoint", () => {
  const ascii = safeStorageFilename("a".repeat(400) + ".pdf", "application/pdf");
  assert.equal(Buffer.byteLength(ascii, "utf-8"), MAX_STORAGE_FILENAME_BYTES);
  assert.ok(ascii.endsWith(".pdf"));

  // Devanagari is 3 bytes per character: a character cap would let this
  // through at three times the intended size, and a naive byte slice would
  // split a codepoint and produce U+FFFD.
  const hindi = safeStorageFilename("आ".repeat(400) + ".pdf", "application/pdf");
  assert.ok(Buffer.byteLength(hindi, "utf-8") <= MAX_STORAGE_FILENAME_BYTES);
  assert.equal(hindi.includes("�"), false, "a codepoint was split");
  assert.ok(hindi.endsWith(".pdf"));
  assert.ok(hindi.startsWith("आआआ"));

  // The extension is never the part that gets truncated away.
  for (const mime of VERIFICATION_ALLOWED_MIME_TYPES) {
    const long = safeStorageFilename("ü".repeat(400), mime);
    assert.ok(Buffer.byteLength(long, "utf-8") <= MAX_STORAGE_FILENAME_BYTES);
    assert.ok(long.includes("."), `the extension was truncated away: ${long}`);
  }
});

test("re-deriving a name that was already derived changes nothing", () => {
  // The stored name arrives back in a request body on every save, where it is
  // re-derived rather than trusted. That must be a no-op for a genuine name.
  for (const raw of ["आधार.pdf", "café résumé.png", "my scan.jpg", "../x.pdf", "", "a".repeat(400)]) {
    for (const mime of VERIFICATION_ALLOWED_MIME_TYPES) {
      const once = safeStorageFilename(raw, mime);
      assert.equal(safeStorageFilename(once, mime), once, `not idempotent: ${raw} / ${mime}`);
    }
  }
});

/* ── The readable name through the save path ─────────────────────────────── */

test("a genuine readable name survives normalisation; a forged one is re-derived", () => {
  const kept = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: DOC_HINDI,
  });
  assert.equal(kept!.identityDoc!.originalName, "आधार.pdf");
  // The ASCII header form is still carried separately, unchanged.
  assert.equal(kept!.identityDoc!.name, "pdf.pdf");

  const forged = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: { ...DOC_HINDI, originalName: "../../../etc/passwd" },
  });
  assert.equal(forged!.identityDoc!.originalName, "passwd.pdf");

  // A forged name cannot change the extension away from the verified type.
  const mismatched = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: { ...DOC_HINDI, originalName: "invoice.html" },
  });
  assert.equal(mismatched!.identityDoc!.originalName, "invoice.pdf");
});

test("a document stored before readable names is never given an invented one", () => {
  // DOC_A carries no `originalName` at all, which is what every record
  // written before this change looks like. It must stay that way rather than
  // acquire "document.pdf", so the desk keeps showing its neutral fallback.
  const legacy = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
  });
  assert.equal("originalName" in legacy!.identityDoc!, false);
  assert.equal(adminVerificationRows(legacy)[0].fileName, "");

  // A present-but-unusable value is dropped the same way.
  for (const unusable of [null, "", 42, {}, []]) {
    const ref = normaliseVerificationPayload({
      identityDocType: "aadhaar",
      identityDoc: { ...DOC_A, originalName: unusable },
    })!.identityDoc!;
    assert.equal("originalName" in ref, false, `kept ${JSON.stringify(unusable)}`);
  }

  // Everything else about a legacy reference is untouched.
  assert.equal(legacy!.identityDoc!.id, DOC_A.id);
  assert.equal(legacy!.identityDoc!.name, DOC_A.name);
  assert.equal(legacy!.identityDoc!.mimeType, DOC_A.mimeType);
});

test("the desk shows the stored filename, and a neutral blank when there is none", () => {
  const [identity, address] = adminVerificationRows({
    identityDocType: "aadhaar",
    identityDoc: DOC_HINDI,
    ownershipDocType: "registry_sale_deed",
    ownershipDoc: DOC_B,
  });

  // The type the owner selected is still the row's own label...
  assert.equal(identity.typeLabel, "Aadhaar / Masked Aadhaar");
  // ...and the filename sits beside it, in the owner's own script.
  assert.equal(identity.fileName, "आधार.pdf");
  // Never `name`: that is the ASCII header form, in which "आधार.pdf" is "pdf".
  assert.notEqual(identity.fileName, DOC_HINDI.name);

  // A legacy document yields "", which the desk renders as its own fallback.
  assert.equal(address.typeLabel, "Sale deed / registry");
  assert.equal(address.fileName, "");

  // A row with no document has no filename to show either.
  const [, skipped] = adminVerificationRows({ addressSkipReason: "upload_trouble" });
  assert.equal(skipped.state, "explained");
  assert.equal(skipped.fileName, "");
});

test("the readable name reaches the header as RFC 5987, never raw", () => {
  const headers = documentResponseHeaders({
    mimeType: "application/pdf",
    displayName: "pdf",
    originalName: "आधार.pdf",
    size: 42,
  });
  const disposition = headers["Content-Disposition"];

  // A header value is ASCII: the readable name goes in the encoded parameter
  // and the ASCII fallback stays in the plain one, so an older client still
  // gets a usable name and a modern one gets the owner's.
  assert.equal(disposition, `inline; filename="pdf"; filename*=UTF-8''${encodeURIComponent("आधार.pdf")}`);
  // eslint-disable-next-line no-control-regex
  assert.equal(/[^\u0020-\u007E]/.test(disposition), false, "a non-ASCII byte reached the header");
  assert.equal(disposition.includes("\r"), false);
  assert.equal(disposition.includes("\n"), false);
  assert.ok(disposition.startsWith("inline;"), "the document must never be an attachment-only download");

  // With nothing readable recorded, the header is exactly what it always was.
  assert.equal(
    documentResponseHeaders({ mimeType: "application/pdf", displayName: "deed.pdf", size: 1 })[
      "Content-Disposition"
    ],
    'inline; filename="deed.pdf"'
  );
  // An ASCII name that already round-trips is not needlessly duplicated.
  assert.equal(
    documentResponseHeaders({
      mimeType: "application/pdf",
      displayName: "deed.pdf",
      originalName: "deed.pdf",
      size: 1,
    })["Content-Disposition"],
    'inline; filename="deed.pdf"'
  );
});

/* ── Storage is the record, the request body is not ──────────────────────── */

test("every field describing the file comes from storage, not the request", () => {
  /*
   * The attack this closes: upload a real Aadhaar card, then file the listing
   * claiming it is an electricity bill called "forged-name.pdf". Every value
   * below is well-formed and survives sanitisation — that is the whole point.
   * A safe-looking name is not a true one, and the moderation desk reading
   * the listing must never be able to disagree with the bucket holding the
   * bytes.
   */
  const id = "cafe0000cafe0000cafe0000cafe0000";

  const authoritative = new Map([
    [
      id,
      {
        id,
        name: "real-aadhaar.pdf",
        originalName: "real-aadhaar.pdf",
        mimeType: "application/pdf",
        size: 4321,
        uploadedAt: "2026-03-03T03:03:03.000Z",
      },
    ],
  ]);

  const forged = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: {
      id,
      name: "forged-name.pdf",
      originalName: "forged-name.pdf",
      mimeType: "image/png",
      size: 11,
      uploadedAt: "2020-01-01T00:00:00.000Z",
    },
    addressSkipReason: "privacy_concern",
  })!;

  // Normalisation alone keeps the forgery: it only proves the values are
  // well-shaped, never that they are true. It even believes the forged MIME
  // type, and re-derives the extension from it. This is exactly the gap the
  // substitution exists to close, asserted rather than assumed.
  assert.equal(forged.identityDoc!.originalName, "forged-name.png");
  assert.equal(forged.identityDoc!.mimeType, "image/png");
  assert.equal(forged.identityDoc!.size, 11);

  const settled = withAuthoritativeDocuments(forged, authoritative);
  const doc = settled.identityDoc!;

  assert.equal(doc.id, id);
  assert.equal(doc.name, "real-aadhaar.pdf");
  assert.equal(doc.originalName, "real-aadhaar.pdf");
  assert.equal(doc.mimeType, "application/pdf");
  assert.equal(doc.size, 4321);
  assert.equal(doc.uploadedAt, "2026-03-03T03:03:03.000Z");
  assert.equal(JSON.stringify(settled).includes("forged-name"), false);
  assert.equal(JSON.stringify(settled).includes("2020-01-01"), false);

  // Only the owner's own choices survive from the request.
  assert.equal(settled.identityDocType, "aadhaar");
  assert.equal(settled.addressSkipReason, "privacy_concern");

  // And the desk therefore reads the same name the bucket holds.
  const [row] = adminVerificationRows(settled);
  assert.equal(row.fileName, "real-aadhaar.pdf");
  assert.equal(row.typeLabel, "Aadhaar / Masked Aadhaar");
  assert.notEqual(row.fileName, "forged-name.pdf");
});

test("an id storage did not vouch for is dropped, never kept from the request", () => {
  const known = "cafe0000cafe0000cafe0000cafe0000";
  const unknown = "beef0000beef0000beef0000beef0000";

  const refs = new Map([
    [known, { id: known, name: "real.pdf", originalName: "real.pdf", mimeType: "application/pdf", size: 9, uploadedAt: "2026-01-01T00:00:00.000Z" }],
  ]);

  const payload = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: { ...DOC_A, id: known },
    ownershipDocType: "registry_sale_deed",
    ownershipDoc: { ...DOC_A, id: unknown, name: "smuggled.pdf" },
  })!;

  const settled = withAuthoritativeDocuments(payload, refs);

  assert.equal(settled.identityDoc!.name, "real.pdf");
  // Dropped outright. Keeping the client's copy would defeat the whole point,
  // and the screen now reads as having no document — which the completeness
  // check refuses, so nothing is quietly stored either way.
  assert.equal(settled.ownershipDoc, undefined);
  assert.equal(JSON.stringify(settled).includes("smuggled"), false);
  assert.equal(isVerificationComplete(settled), false);

  // The type the owner picked is untouched: this replaces the FILE's
  // description, not their answers.
  assert.equal(settled.ownershipDocType, "registry_sale_deed");
});

test("a legacy reference stays legacy after substitution", () => {
  const id = "cafe0000cafe0000cafe0000cafe0000";
  // Storage has no readable name for this object, so the reference it hands
  // back has none either — and must not acquire one here.
  const refs = new Map([
    [id, { id, name: "old.pdf", mimeType: "application/pdf", size: 5, uploadedAt: "2025-01-01T00:00:00.000Z" }],
  ]);

  const settled = withAuthoritativeDocuments(
    normaliseVerificationPayload({
      identityDocType: "aadhaar",
      identityDoc: { ...DOC_A, id, originalName: "invented.pdf" },
      addressSkipReason: "privacy_concern",
    })!,
    refs
  );

  assert.equal("originalName" in settled.identityDoc!, false);
  assert.equal(JSON.stringify(settled).includes("invented"), false);
  assert.equal(adminVerificationRows(settled)[0].fileName, "");
});

/* ── Submitted payloads ──────────────────────────────────────────────────── */

test("a submitted verification block keeps only known fields", () => {
  const normalised = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: {
      id: DOC_A.id,
      name: "aadhaar.pdf",
      mimeType: "application/pdf",
      size: 10,
      uploadedAt: DOC_A.uploadedAt,
      // Anything a caller adds by hand must not survive.
      url: "https://res.cloudinary.com/demo/raw/upload/secret.pdf",
      storageKey: "vassgo_documents/secret.pdf",
    },
    ownershipDocType: "registry_sale_deed",
    ownershipDoc: DOC_B,
    familyMemberOwned: "yes",
    ownershipDocUrl: "https://example.com/leak.pdf",
  });

  assert.ok(normalised);
  assert.deepEqual(Object.keys(normalised!.identityDoc!).sort(), [
    "id",
    "mimeType",
    "name",
    "size",
    "uploadedAt",
  ]);
  assert.equal("ownershipDocUrl" in normalised!, false);
  // A non-boolean truthy value is not an answer at all.
  assert.equal(normalised!.familyMemberOwned, undefined);
});

test("a document reference with a forged id or type is dropped", () => {
  const normalised = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: { id: "../../etc/passwd", mimeType: "application/pdf" },
    ownershipDocType: "other",
    ownershipDocOtherName: "  Lease  ",
    ownershipDoc: { id: DOC_B.id, mimeType: "image/svg+xml" },
  });
  assert.equal(normalised!.identityDoc, undefined);
  assert.equal(normalised!.ownershipDoc, undefined);
  assert.equal(normalised!.ownershipDocOtherName, "Lease");
  // Both forged references were dropped, which leaves a state with no
  // documents — now a legitimately complete one, since uploads are optional.
  // What matters is that neither forged reference survived.
  assert.equal(normalised!.identityDoc, undefined);
  assert.equal(normalised!.ownershipDoc, undefined);
});

test("the document-name field is discarded unless its option is Other", () => {
  const normalised = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDocOtherName: "Something Else",
    ownershipDocType: "other",
    ownershipDocOtherName: "Lease Deed",
  });
  assert.equal(normalised!.identityDocOtherName, "");
  assert.equal(normalised!.ownershipDocOtherName, "Lease Deed");
});

test("both reasons survive the save path, separately", () => {
  const stored = normaliseVerificationPayload({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "upload_trouble",
  });
  assert.ok(stored);
  assert.equal(stored!.identitySkipReason, "privacy_concern");
  assert.equal(stored!.addressSkipReason, "upload_trouble");
  // Never merged, never copied across: one screen's answer is not the other's.
  assert.notEqual(stored!.identitySkipReason, stored!.addressSkipReason);
  // And the round trip is stable, so a reloaded record re-normalises to itself.
  assert.deepEqual(normaliseVerificationPayload(stored), stored);
  assert.equal(isVerificationComplete(stored!), true);
});

test("Other details are optional, trimmed, capped and never mandatory", () => {
  const blank = normaliseVerificationPayload({
    identitySkipReason: "other",
    addressSkipReason: "other",
  });
  assert.equal(blank!.identitySkipReasonOther, "");
  assert.equal(blank!.addressSkipReasonOther, "");
  assert.equal(isVerificationComplete(blank!), true, "blank Other text must be accepted");

  const typed = normaliseVerificationPayload({
    identitySkipReason: "other",
    identitySkipReasonOther: "  moving house this week  ",
    addressSkipReason: "other",
    addressSkipReasonOther: "x".repeat(500),
  });
  assert.equal(typed!.identitySkipReasonOther, "moving house this week");
  assert.equal(typed!.addressSkipReasonOther!.length, 200);

  // Detail typed against a different reason is dropped, never stored beside
  // an answer it was not written for.
  const switched = normaliseVerificationPayload({
    identitySkipReason: "privacy_concern",
    identitySkipReasonOther: "leftover text",
  });
  assert.equal(switched!.identitySkipReasonOther, "");
});

test("a document and a reason are mutually exclusive in storage", () => {
  // The one combination a stale-reason bug would produce: a proof attached
  // AND an excuse for having none. The document wins; the reason is dropped.
  const both = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    identitySkipReason: "privacy_concern",
    identitySkipReasonOther: "should not survive",
    ownershipDocType: "registry_sale_deed",
    ownershipDoc: DOC_B,
    addressSkipReason: "other",
    addressSkipReasonOther: "should not survive",
  });
  assert.equal(both!.identityDoc!.id, DOC_A.id);
  assert.equal(both!.identitySkipReason, "");
  assert.equal(both!.identitySkipReasonOther, "");
  assert.equal(both!.ownershipDoc!.id, DOC_B.id);
  assert.equal(both!.addressSkipReason, "");
  assert.equal(both!.addressSkipReasonOther, "");
  assert.equal(isVerificationComplete(both!), true);

  // A forged document reference leaves the screen with neither, so the reason
  // it was sent with cannot stand in for the proof that was refused.
  const forged = normaliseVerificationPayload({
    identityDocType: "aadhaar",
    identityDoc: { id: "../../etc/passwd", mimeType: "application/pdf" },
    identitySkipReason: "privacy_concern",
  });
  assert.equal(forged!.identityDoc, undefined);
  assert.equal(forged!.identitySkipReason, "privacy_concern");
});

test("an existing record without reasons still loads and is never given one", () => {
  // Exactly what a listing filed before this change carries.
  const legacy = {
    identityDocType: "aadhaar",
    identityDocOtherName: "",
    identityDoc: DOC_A,
    ownershipDocType: "allotment_letter",
    ownershipDocOtherName: "",
    ownershipDoc: DOC_B,
    familyMemberOwned: true,
  };
  const stored = normaliseVerificationPayload(legacy);
  assert.ok(stored);
  // Legacy document type kept, documents kept, ownership answer kept.
  assert.equal(stored!.ownershipDocType, "allotment_letter");
  assert.equal(stored!.identityDoc!.id, DOC_A.id);
  assert.equal(stored!.ownershipDoc!.id, DOC_B.id);
  assert.equal(stored!.familyMemberOwned, true);
  // No reason is invented for it, and it still passes the step's rule
  // because both screens hold a document.
  assert.equal(stored!.identitySkipReason, "");
  assert.equal(stored!.addressSkipReason, "");
  assert.equal(isVerificationComplete(stored!), true);
});

test("a reason never counts as verification of anything", () => {
  const reasoned = {
    ...emptyVerification(),
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  };
  // Completing the STEP is not being verified: the block carries no status
  // field of any kind, and no document either.
  assert.equal(isVerificationComplete(reasoned), true);
  assert.deepEqual(verificationDocumentRefs(reasoned), []);
  const stored = normaliseVerificationPayload(reasoned)!;
  for (const key of ["verified", "status", "verificationStatus", "approved", "isVerified"]) {
    assert.equal(key in stored, false, `${key} must not exist on a verification block`);
  }
});

test("every attached document id is collected for the ownership re-check", () => {
  const ids = verificationDocumentRefs({
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    ownershipDocType: "other",
    ownershipDoc: DOC_B,
    familyMemberOwned: true,
    authorisationDoc: DOC_C,
  }).map((d) => d.id);
  assert.deepEqual(ids, [DOC_A.id, DOC_B.id, DOC_C.id]);
  assert.deepEqual(verificationDocumentRefs(undefined), []);
});

/* ── The owner's own document card and preview ───────────────────────────── */

test("the owner's card shows the filename they uploaded, in their own script", () => {
  // Hindi and English alike. The card is the only place the owner can tell
  // three uploads of the same type apart, so the name has to be theirs.
  assert.equal(documentCardFilename(DOC_HINDI), "आधार.pdf");
  assert.equal(
    documentCardFilename({ ...DOC_A, originalName: "XYZ.Aadhar.pdf" }),
    "XYZ.Aadhar.pdf"
  );
  assert.equal(
    documentCardFilename({ ...DOC_B, originalName: "बिजली बिल जून.png" }),
    "बिजली बिल जून.png"
  );
  assert.equal(
    documentCardFilename({ ...DOC_C, originalName: "Property Tax Receipt 2026.jpg" }),
    "Property Tax Receipt 2026.jpg"
  );

  // Never the ASCII display form when a readable one exists — that is the
  // form in which "आधार.pdf" reads as "pdf.pdf".
  assert.notEqual(documentCardFilename(DOC_HINDI), DOC_HINDI.name);
});

test("a document with no readable name falls back rather than showing nothing", () => {
  // Stored before readable names existed: the ASCII form is mangled, but it
  // is what the owner was shown at the time and it is a recorded value.
  assert.equal(documentCardFilename(DOC_A), "aadhaar.pdf");
  assert.equal(documentCardFilename({ ...DOC_A, originalName: "" }), "aadhaar.pdf");
  assert.equal(documentCardFilename({ ...DOC_A, originalName: "   " }), "aadhaar.pdf");

  // Nothing recorded at all yields "", and the card renders no filename line
  // rather than an empty one.
  assert.equal(documentCardFilename({ ...DOC_A, name: "", originalName: "" }), "");
  assert.equal(documentCardFilename(undefined), "");
  assert.equal(documentCardFilename(null), "");
});

test("the preview opens under the owner's filename, then a documented fallback", () => {
  const TYPE = "Aadhaar / Masked Aadhaar";

  // 1. The readable filename wins — including over the selected type, which
  //    looks identical on every document of that type.
  assert.equal(documentPreviewTitle(DOC_HINDI, TYPE), "आधार.pdf");
  assert.equal(documentPreviewTitle({ ...DOC_A, originalName: "XYZ.Aadhar.pdf" }, TYPE), "XYZ.Aadhar.pdf");

  // 2. Then the ASCII display form, for a document stored before readable
  //    names existed.
  assert.equal(documentPreviewTitle(DOC_A, TYPE), "aadhaar.pdf");

  // 3. Then the type the owner selected.
  assert.equal(documentPreviewTitle({ ...DOC_A, name: "", originalName: "" }, TYPE), TYPE);

  // 4. And only then a neutral word — never an empty heading.
  assert.equal(documentPreviewTitle({ ...DOC_A, name: "", originalName: "" }, ""), "Document");
  assert.equal(documentPreviewTitle({ ...DOC_A, name: "", originalName: "" }, undefined), "Document");
  assert.equal(documentPreviewTitle(undefined, ""), "Document");
  assert.equal(documentPreviewTitle(null, "   "), "Document");
});

test("both document slots resolve their labels the same way", () => {
  /*
   * Government ID and Address proof render through one `DocumentSlot`, so
   * this asserts the property that matters: the resolution depends only on
   * the reference and the label handed to it, never on which slot it is.
   */
  const identity = { ...DOC_A, originalName: "आधार.pdf" };
  const address = { ...DOC_B, originalName: "आधार.pdf" };

  assert.equal(documentCardFilename(identity), documentCardFilename(address));
  assert.equal(
    documentPreviewTitle(identity, "Aadhaar / Masked Aadhaar"),
    documentPreviewTitle(address, "Sale deed / registry")
  );

  // And each slot's own type still resolves independently — the shared
  // filename logic does not flatten the two screens into one label.
  assert.equal(labelForIdentityOption("aadhaar"), "Aadhaar / Masked Aadhaar");
  assert.equal(labelForOwnershipOption("registry_sale_deed"), "Sale deed / registry");

  // A legacy document in either slot falls back identically.
  assert.equal(documentPreviewTitle(DOC_A, "Aadhaar / Masked Aadhaar"), "aadhaar.pdf");
  assert.equal(documentPreviewTitle(DOC_B, "Sale deed / registry"), "bill.png");
});

test("the owner and the moderation desk name a document the same way", () => {
  // The two surfaces read the same stored value, so they cannot drift: the
  // desk's row and the owner's card must agree on what the file is called.
  const doc = { ...DOC_A, originalName: "आधार.pdf" };
  const [row] = adminVerificationRows({ identityDocType: "aadhaar", identityDoc: doc });

  assert.equal(row.fileName, "आधार.pdf");
  assert.equal(documentCardFilename(doc), row.fileName);

  // The one deliberate difference: the desk shows "" for a legacy document
  // (and renders its own neutral line), while the owner's card falls back to
  // the ASCII form they were originally shown.
  const [legacyRow] = adminVerificationRows({ identityDocType: "aadhaar", identityDoc: DOC_A });
  assert.equal(legacyRow.fileName, "");
  assert.equal(documentCardFilename(DOC_A), "aadhaar.pdf");
});

test("a filename is display text and never becomes an identifier", () => {
  // Whatever is shown, it is only ever text: the card and the viewer already
  // hold the reference they describe, and neither builds a path from a name.
  for (const raw of ["आधार.pdf", "XYZ.Aadhar.pdf", "a".repeat(300) + ".pdf", "<img src=x>.png"]) {
    const shown = documentCardFilename({ ...DOC_A, originalName: raw });
    assert.equal(typeof shown, "string");
    assert.equal(shown, raw.trim());
    // The id is untouched by any of it.
    assert.equal(isVerificationDocumentId(DOC_A.id), true);
  }
});

/* ── The moderation view ─────────────────────────────────────────────────── */

test("the desk shows the type the owner selected, for both screens", () => {
  const rows = adminVerificationRows({
    identityDocType: "voter_id",
    identityDoc: DOC_A,
    ownershipDocType: "property_tax_receipt",
    ownershipDoc: DOC_B,
  });
  assert.deepEqual(
    rows.map((r) => [r.slot, r.heading, r.state, r.typeLabel]),
    [
      ["identity", "Government ID", "uploaded", "Voter ID"],
      ["address", "Address proof", "uploaded", "Property tax receipt"],
    ]
  );
  // The id is carried for the authorised preview; nothing else is.
  assert.equal(rows[0].documentId, DOC_A.id);
  assert.equal(rows[1].documentId, DOC_B.id);
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    "documentId", "fileName", "heading", "reasonDetail", "reasonLabel", "slot", "state", "typeLabel",
  ]);
  // These two fixtures predate readable filenames, so the desk gets "" and
  // shows its own neutral fallback rather than inventing a name.
  assert.equal(rows[0].fileName, "");
  assert.equal(rows[1].fileName, "");
});

test("the desk's labels are the owner's labels, by construction", () => {
  for (const id of IDENTITY_DOCUMENT_OPTIONS.map((o) => o.id)) {
    const [identity] = adminVerificationRows({ identityDocType: id, identityDoc: DOC_A });
    assert.equal(identity.typeLabel, labelForIdentityOption(id));
  }
  for (const id of OWNERSHIP_DOCUMENT_OPTIONS.map((o) => o.id)) {
    const [, address] = adminVerificationRows({ ownershipDocType: id, ownershipDoc: DOC_B });
    assert.equal(address.typeLabel, labelForOwnershipOption(id));
  }
  // The canonical "Other" wording is kept as-is on the desk.
  assert.equal(
    adminVerificationRows({ identityDocType: "other", identityDoc: DOC_A })[0].typeLabel,
    "Other government ID"
  );
  assert.equal(
    adminVerificationRows({ ownershipDocType: "other", ownershipDoc: DOC_B })[1].typeLabel,
    "Other address proof"
  );
});

test("a legacy record keeps its own label and never becomes Not provided", () => {
  const [, address] = adminVerificationRows({
    ownershipDocType: "allotment_letter",
    ownershipDoc: DOC_B,
  });
  assert.equal(address.state, "uploaded");
  assert.equal(address.typeLabel, "Allotment letter");
});

test("an unknown or absent type never becomes a guess", () => {
  const [identity] = adminVerificationRows({ identityDocType: "passport-scan", identityDoc: DOC_A });
  assert.equal(identity.state, "uploaded");
  assert.equal(identity.typeLabel, "", "no label is invented for an unknown id");
});

test("a document with a forged id is not shown as a document", () => {
  // `documentId` is what the preview would request, so a value that could
  // never be a real id must not reach it.
  const [identity] = adminVerificationRows({
    identityDocType: "voter_id",
    identityDoc: { ...DOC_A, id: "../../etc/passwd" },
  });
  assert.equal(identity.state, "absent");
  assert.equal(identity.documentId, "");
});

test("a skipped screen shows its reason, and its details only when written", () => {
  const withDetail = adminVerificationRows({
    identitySkipReason: "other",
    identitySkipReasonOther: "  bringing it to the office  ",
    addressSkipReason: "privacy_concern",
  });
  assert.deepEqual(
    withDetail.map((r) => [r.state, r.reasonLabel, r.reasonDetail]),
    [
      ["explained", "Other", "bringing it to the office"],
      ["explained", "Privacy concern", ""],
    ]
  );

  // Blank Other text stays blank rather than becoming a line of its own.
  const blank = adminVerificationRows({ identitySkipReason: "other", identitySkipReasonOther: "   " });
  assert.equal(blank[0].state, "explained");
  assert.equal(blank[0].reasonDetail, "");

  // The two screens' reason wording differs, and each row gets its own.
  const address = adminVerificationRows({ addressSkipReason: "no_suitable_document" })[1];
  assert.equal(address.reasonLabel, "I don't have a suitable address proof");
});

test("an unknown reason id is not shown as a reason", () => {
  const [identity] = adminVerificationRows({ identitySkipReason: "because-i-said-so" });
  assert.equal(identity.state, "absent");
  assert.equal(identity.reasonLabel, "");
});

test("older and empty records render as Not provided without throwing", () => {
  for (const input of [undefined, null, {}, { familyMemberOwned: true }]) {
    const rows = adminVerificationRows(input as never);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map((r) => r.state), ["absent", "absent"]);
    assert.deepEqual(rows.map((r) => r.typeLabel + r.reasonLabel + r.documentId), ["", ""]);
  }
});

test("a document wins over a reason on the same screen", () => {
  const [identity] = adminVerificationRows({
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    identitySkipReason: "privacy_concern",
  });
  assert.equal(identity.state, "uploaded");
  assert.equal(identity.typeLabel, "Aadhaar / Masked Aadhaar");
  assert.equal(identity.reasonLabel, "", "a stale reason is never shown beside a document");
});

test("no row ever carries a verdict, a URL or a storage key", () => {
  const rows = adminVerificationRows({
    identityDocType: "voter_id",
    identityDoc: DOC_A,
    addressSkipReason: "upload_trouble",
  });
  for (const row of rows) {
    const serialised = JSON.stringify(row);
    assert.equal(/https?:|storageKey|ownershipDocUrl|vsg_/.test(serialised), false);
    for (const key of ["verified", "status", "approved", "verificationStatus"]) {
      assert.equal(key in row, false, `${key} must not appear on a moderation row`);
    }
  }
});

/* ── Access decisions ────────────────────────────────────────────────────── */

test("an unauthenticated caller is refused with 401 and learns nothing", () => {
  const decision = decideDocumentAccess({ userId: null, isAdmin: false }, { ownerId: "usr-1" });
  assert.equal(decision.allowed, false);
  assert.equal(decision.allowed === false && decision.status, 401);
  assert.equal(decision.allowed === false && decision.error, DOCUMENT_ACCESS_MESSAGES.signedOut);
});

test("the uploading landlord may read their own document", () => {
  const decision = decideDocumentAccess({ userId: "usr-1", isAdmin: false }, { ownerId: "usr-1" });
  assert.equal(decision.allowed, true);
});

test("a different landlord is refused, and cannot tell it exists", () => {
  const other = decideDocumentAccess({ userId: "usr-2", isAdmin: false }, { ownerId: "usr-1" });
  const missing = decideDocumentAccess({ userId: "usr-2", isAdmin: false }, null);
  assert.equal(other.allowed, false);
  assert.equal(other.allowed === false && other.status, 404);
  // Byte-identical to "no such document", so the endpoint is not an oracle.
  assert.deepEqual(other, missing);
});

test("a verified admin may read any document, but only via an admin token", () => {
  assert.equal(decideDocumentAccess({ userId: null, isAdmin: true }, { ownerId: "usr-1" }).allowed, true);
  assert.equal(decideDocumentAccess({ userId: "usr-9", isAdmin: true }, { ownerId: "usr-1" }).allowed, true);
  // Merely being signed in is not admin.
  assert.equal(decideDocumentAccess({ userId: "usr-9", isAdmin: false }, { ownerId: "usr-1" }).allowed, false);
});

test("a removed document is unreachable even for its own owner", () => {
  const decision = decideDocumentAccess({ userId: "usr-1", isAdmin: false }, null);
  assert.equal(decision.allowed, false);
  assert.equal(decision.allowed === false && decision.status, 404);
});

test("document responses are private, un-sniffable and un-indexable", () => {
  const headers = documentResponseHeaders({
    mimeType: "application/pdf",
    displayName: 'we"ird.pdf',
    size: 42,
  });
  assert.equal(headers["Cache-Control"], "private, no-store, max-age=0, must-revalidate");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["Content-Disposition"], 'inline; filename="weird.pdf"');
  assert.equal(headers["Referrer-Policy"], "no-referrer");
  assert.ok(headers["Content-Security-Policy"].includes("default-src 'none'"));
  assert.ok(headers["Content-Security-Policy"].includes("script-src 'none'"));
  assert.ok(headers["X-Robots-Tag"].includes("noindex"));
});

/* ── The public/private boundary on listing records ──────────────────────── */

const LISTING = {
  id: "prop-1",
  title: "2 BHK in Mansarovar",
  landlordId: "usr-owner",
  images: ["https://cdn.example.com/photos/room-1.jpg", "https://cdn.example.com/photos/room-2.jpg"],
  rent: 18000,
  ownershipDocUrl: "https://res.cloudinary.com/demo/raw/upload/legacy-deed.pdf",
  verification: {
    identityDocType: "aadhaar",
    identityDoc: DOC_A,
    ownershipDocType: "registry_sale_deed",
    ownershipDoc: DOC_B,
  },
};

/** The same listing filed by an owner who explained instead of uploading. */
const REASONED_LISTING = {
  id: "prop-2",
  title: "3 BHK in Vaishali Nagar",
  landlordId: "usr-owner",
  images: ["https://cdn.example.com/photos/room-9.jpg"],
  rent: 24000,
  verification: {
    identitySkipReason: "privacy_concern",
    identitySkipReasonOther: "",
    addressSkipReason: "other",
    addressSkipReasonOther: "synthetic free text nobody outside should read",
  },
};

test("the private field list covers both the new block and the legacy URL", () => {
  assert.deepEqual([...PRIVATE_VERIFICATION_FIELDS], ["verification", "ownershipDocUrl"]);
});

test("a public listing response carries no verification field at all", () => {
  const publicView = propertyForAudience(LISTING, PUBLIC_AUDIENCE);
  assert.equal("verification" in publicView, false);
  assert.equal("ownershipDocUrl" in publicView, false);
  const serialised = JSON.stringify(publicView);
  assert.ok(!serialised.includes(DOC_A.id));
  assert.ok(!serialised.includes(DOC_B.id));
  assert.ok(!serialised.includes("cloudinary"));
});

test("the readable filename never reaches a public or third-party response", () => {
  // A filename is traceability data, not marketing copy: "आधार.pdf" tells a
  // stranger which identity document a landlord filed. It rides inside
  // `verification`, so it is covered by the same boundary as the document id
  // — this asserts that rather than assuming it.
  const listing = {
    ...LISTING,
    id: "prop-readable",
    verification: {
      identityDocType: "aadhaar",
      identityDoc: DOC_HINDI,
      ownershipDocType: "registry_sale_deed",
      ownershipDoc: DOC_B,
    },
  };

  for (const view of [
    propertyForAudience(listing, PUBLIC_AUDIENCE),
    propertyForAudience(listing, { userId: "usr-intruder", isAdmin: false }),
    ...propertiesForAudience([listing], PUBLIC_AUDIENCE),
    ...propertiesForAudience([listing], { userId: "usr-intruder", isAdmin: false }),
    stripVerificationDocuments(listing),
  ]) {
    const serialised = JSON.stringify(view);
    for (const secret of [DOC_HINDI.originalName, DOC_HINDI.id, "originalName", "आधार"]) {
      assert.ok(!serialised.includes(secret), `"${secret}" reached a non-owner response`);
    }
  }

  // The owner and an admin still get it — that is the whole point of storing
  // it, and it is what the moderation desk reads.
  for (const audience of [
    { userId: "usr-owner", isAdmin: false },
    { userId: "usr-admin", isAdmin: true },
  ]) {
    const view = propertyForAudience(listing, audience);
    assert.equal(view.verification!.identityDoc!.originalName, "आधार.pdf");
  }
});

test("reasons and their free text never reach a public response", () => {
  // The reasons live inside `verification`, which is stripped whole — so they
  // are covered by the same boundary as the documents, on every public
  // surface rather than one of them.
  for (const view of [
    propertyForAudience(REASONED_LISTING, PUBLIC_AUDIENCE),
    ...propertiesForAudience([REASONED_LISTING], PUBLIC_AUDIENCE),
    ...propertiesForAudience([REASONED_LISTING], { userId: "usr-someone-else", isAdmin: false }),
    propertyForAudience(REASONED_LISTING, { userId: "usr-someone-else", isAdmin: false }),
    stripVerificationDocuments(REASONED_LISTING),
  ]) {
    assert.equal("verification" in view, false);
    const serialised = JSON.stringify(view);
    for (const secret of [
      "identitySkipReason",
      "addressSkipReason",
      "privacy_concern",
      "synthetic free text nobody outside should read",
    ]) {
      assert.ok(!serialised.includes(secret), `${secret} must not appear publicly`);
    }
    // The listing itself still renders.
    assert.equal((view as { title: string }).title, "3 BHK in Vaishali Nagar");
  }

  // The owner and an admin still see their own block, reasons included.
  for (const audience of [
    { userId: "usr-owner", isAdmin: false },
    { userId: "usr-admin", isAdmin: true },
  ]) {
    const view = propertyForAudience(REASONED_LISTING, audience);
    assert.equal(view.verification!.identitySkipReason, "privacy_concern");
  }
});

test("marketing photos are untouched by the privacy filter", () => {
  const publicView = propertyForAudience(LISTING, PUBLIC_AUDIENCE);
  assert.deepEqual(publicView.images, LISTING.images);
  assert.equal(publicView.title, LISTING.title);
  assert.equal(publicView.rent, LISTING.rent);
});

test("stripping copies rather than mutating the stored record", () => {
  stripVerificationDocuments(LISTING);
  assert.ok(LISTING.verification, "the store's own record must keep the owner's documents");
  assert.ok(LISTING.ownershipDocUrl);
});

test("the owning landlord and an admin still see their documents", () => {
  assert.ok(propertyForAudience(LISTING, { userId: "usr-owner", isAdmin: false }).verification);
  assert.ok(propertyForAudience(LISTING, { userId: null, isAdmin: true }).verification);
});

test("another signed-in landlord sees the public view of someone else's listing", () => {
  const view = propertyForAudience(LISTING, { userId: "usr-intruder", isAdmin: false });
  assert.equal("verification" in view, false);
  assert.equal("ownershipDocUrl" in view, false);
});

test("a search result set is filtered listing by listing", () => {
  const mine = { ...LISTING, id: "prop-2", landlordId: "usr-me" };
  const results = propertiesForAudience([LISTING, mine], { userId: "usr-me", isAdmin: false });
  assert.equal("verification" in results[0], false, "someone else's listing is stripped");
  assert.ok(results[1].verification, "my own listing keeps its documents");
});

/* ── Delete lifecycle: the slot clears only on confirmation ──────────────── */

test("a confirmed deletion clears the document state", () => {
  const decision = resolveDocumentDeletion(200, { success: true });
  assert.equal(decision.outcome, "cleared");
  assert.equal(decision.message, null);
});

test("a 404 preserves the document state", () => {
  // The endpoint answers 404 for "does not exist" AND for "belongs to someone
  // else", deliberately indistinguishably. Reading it as "already gone" would
  // render a refused cross-owner deletion as a successful one.
  const decision = resolveDocumentDeletion(404, { error: "Document not found." });
  assert.equal(decision.outcome, "kept");
  assert.equal(decision.message, "Document not found.");
});

test("a cross-owner refusal preserves the document state", () => {
  // Byte-identical to the absent case, which is the point: the client cannot
  // tell them apart, so it must keep the document in both.
  const absent = resolveDocumentDeletion(404, { error: "Document not found." });
  const foreign = resolveDocumentDeletion(404, { error: "Document not found." });
  assert.deepEqual(absent, foreign);
  assert.equal(foreign.outcome, "kept");
});

test("success:true is the ONLY thing that clears the slot", () => {
  // Every status that is not a 2xx carrying the flag keeps the document.
  for (const status of [0, 200, 204, 301, 302, 400, 401, 403, 404, 409, 422, 429, 500, 502, 503]) {
    const withoutFlag = resolveDocumentDeletion(status, { error: "x" });
    assert.equal(withoutFlag.outcome, "kept", `status ${status} cleared without success:true`);
  }
  // And a 2xx WITH the flag clears, at each 2xx code the endpoint could use.
  for (const status of [200, 201, 202]) {
    assert.equal(resolveDocumentDeletion(status, { success: true }).outcome, "cleared");
  }
  // A non-2xx carrying the flag is still not a confirmation.
  for (const status of [302, 404, 500]) {
    assert.equal(
      resolveDocumentDeletion(status, { success: true }).outcome,
      "kept",
      `status ${status} cleared on a stray success flag`
    );
  }
});

test("an unconfirmed removal preserves the document state", () => {
  const decision = resolveDocumentDeletion(502, {
    error: VERIFICATION_MESSAGES.documentDeleteFailed,
  });
  assert.equal(decision.outcome, "kept");
  assert.equal(decision.message, VERIFICATION_MESSAGES.documentDeleteFailed);
});

test("an unauthenticated or forbidden delete preserves the document state", () => {
  for (const status of [401, 403]) {
    const decision = resolveDocumentDeletion(status, { error: "Please sign in." });
    assert.equal(decision.outcome, "kept", `status ${status} cleared the slot`);
    assert.equal(decision.message, "Please sign in.");
  }
});

test("a network failure is not a confirmation", () => {
  // `fetch` threw, so there is no status and no body at all.
  const decision = resolveDocumentDeletion(0, null);
  assert.equal(decision.outcome, "kept");
  assert.equal(decision.message, VERIFICATION_MESSAGES.documentDeleteFailed);
});

test("a 2xx without an explicit success flag is not a confirmation", () => {
  for (const body of [
    null,
    undefined,
    {},
    { success: false },
    { success: "yes" },
    { success: 1 },
    { success: "true" },
    { succes: true },
    "ok",
    [],
  ]) {
    const decision = resolveDocumentDeletion(200, body);
    assert.equal(decision.outcome, "kept", `body ${JSON.stringify(body)} cleared the slot`);
  }
});

test("the kept-state message never carries provider or storage detail", () => {
  const bodies = [
    { error: "Bucket not found: vassgo-verification-documents" },
    { error: "https://project.supabase.co/storage/v1/object/abc" },
  ];
  for (const body of bodies) {
    const decision = resolveDocumentDeletion(502, body);
    // The endpoint never emits such text; this asserts the client does not
    // invent it either, and that whatever it shows came from the response.
    assert.equal(decision.outcome, "kept");
    assert.equal(decision.message, body.error);
  }
  // With no server message the shared neutral sentence is used, and it names
  // no bucket, no host, no id and no path.
  const fallback = resolveDocumentDeletion(500, null).message ?? "";
  for (const forbidden of ["supabase", "bucket", "storage", "http", "sb_secret", "/object/"]) {
    assert.equal(fallback.toLowerCase().includes(forbidden), false);
  }
});

test("repeated resolutions of the same response are stable", () => {
  // The decision is a pure function of (status, body), so a double click can
  // never produce two different outcomes for the same server answer.
  const first = resolveDocumentDeletion(502, { error: "x" });
  const second = resolveDocumentDeletion(502, { error: "x" });
  assert.deepEqual(first, second);

  const okFirst = resolveDocumentDeletion(200, { success: true });
  const okSecond = resolveDocumentDeletion(200, { success: true });
  assert.deepEqual(okFirst, okSecond);
});

test("repeated successful deletion stays consistent without relying on a 404", () => {
  // First click: the server confirms, the slot clears.
  const first = resolveDocumentDeletion(200, { success: true });
  assert.equal(first.outcome, "cleared");

  // A second click can only happen if the first did NOT clear (the card is
  // gone otherwise), and the concurrency ref blocks it while one is in flight.
  // Were one to land anyway, the 404 it receives keeps the card and shows the
  // retry message — it never reports a removal that did not happen.
  const second = resolveDocumentDeletion(404, { error: "Document not found." });
  assert.equal(second.outcome, "kept");
  assert.notEqual(second.message, null);

  // The rule is pure, so the same answer always yields the same outcome.
  assert.deepEqual(
    resolveDocumentDeletion(200, { success: true }),
    resolveDocumentDeletion(200, { success: true })
  );
});
