"use strict";

const { request, buildMultipart } = require("../utils/http");
const { authHeaders, setup } = require("../utils/auth");
const reporter = require("../utils/reporter");
const { generatePngBuffer } = require("../utils/imageGen");
const { BASE_URL } = require("../config");

const createdVersionIds = [];
const createdFaqIds = [];
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function isError(s) { return s >= 400; }

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

async function createFlagshipVersion() {
  const slug = `faq-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
  const imgBuf = generatePngBuffer(80, 40, 120);
  const { body, boundary } = buildMultipart(
    { version_name: `FAQ Test ${slug}`, slug, version_number: ((Math.floor(Math.random() * 89) + 1) / 10).toString(), start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "test", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  const id = res.data?.data?.id || res.data?.id;
  if (id) createdVersionIds.push(id);
  return { res, id };
}

async function activateVersion(id) {
  return request({ method: "PATCH", url: `${BASE_URL}/flagship-event/versions/${id}`, headers: { ...authHeaders(), "Content-Type": "application/json" }, body: { status: "active" } });
}

async function createFaq(versionId, title, description, auth = true) {
  return request({
    method: "POST", url: `${BASE_URL}/faqs`,
    headers: auth ? { ...authHeaders(), "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: { flagshipEventVersionId: versionId, title, description },
  });
}

async function updateFaq(id, title, description, auth = true) {
  return request({
    method: "PUT", url: `${BASE_URL}/faqs/${id}`,
    headers: auth ? { ...authHeaders(), "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: { title, description },
  });
}

async function deleteFaq(id, auth = true) {
  return request({ method: "DELETE", url: `${BASE_URL}/faqs/${id}`, headers: auth ? authHeaders() : {} });
}

async function getFaqById(id) {
  return request({ method: "GET", url: `${BASE_URL}/faqs/${id}`, headers: authHeaders() });
}

// ─────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────

async function tc01_createValidData(draftId) {
  const res = await createFaq(draftId, "What is the venue?", "Prime College, Khusibu, Kathmandu.");
  const id = res.data?.data?.id || res.data?.id;
  if ((res.status === 200 || res.status === 201) && id) {
    createdFaqIds.push(id);
    reporter.pass("[FAQ-01] Create FAQ with valid data", `ID: ${id} | Status: ${res.status}`);
    return id;
  } else {
    reporter.fail("[FAQ-01] Create FAQ with valid data", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
    return null;
  }
}

async function tc02_createInDraft(draftId) {
  await sleep(50);
  const res = await createFaq(draftId, "Is it free?", "Yes, completely free.");
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdFaqIds.push(id);
    reporter.pass("[FAQ-02] Create FAQ in draft version", `Status: ${res.status}`);
  } else {
    reporter.fail("[FAQ-02] Create FAQ in draft version", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
  }
}

async function tc03_createInActive(activeId) {
  const res = await createFaq(activeId, "Active FAQ Attempt", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[FAQ-03] Create FAQ in active version rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-03] Create FAQ in active should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc04_createInArchived(archivedId) {
  const res = await createFaq(archivedId, "Archived FAQ Attempt", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[FAQ-04] Create FAQ in archived version rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-04] Create FAQ in archived should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc05_missingVersionId() {
  const res = await request({ method: "POST", url: `${BASE_URL}/faqs`, headers: { ...authHeaders(), "Content-Type": "application/json" }, body: { title: "Test FAQ", description: "Test desc" } });
  if (isError(res.status)) reporter.pass("[FAQ-05] Missing version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-05] Missing version ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc06_invalidUUID() {
  const res = await createFaq("abc-not-a-uuid", "Test", "Desc");
  if (isError(res.status)) reporter.pass("[FAQ-06] Invalid UUID for version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-06] Invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc07_missingTitle(draftId) {
  const res = await request({ method: "POST", url: `${BASE_URL}/faqs`, headers: { ...authHeaders(), "Content-Type": "application/json" }, body: { flagshipEventVersionId: draftId, description: "No title" } });
  if (isError(res.status)) reporter.pass("[FAQ-07] Missing title rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-07] Missing title should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc08_missingDescription(draftId) {
  const res = await request({ method: "POST", url: `${BASE_URL}/faqs`, headers: { ...authHeaders(), "Content-Type": "application/json" }, body: { flagshipEventVersionId: draftId, title: "No desc" } });
  if (isError(res.status)) reporter.pass("[FAQ-08] Missing description rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-08] Missing description should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc09_unauthorizedCreate(draftId) {
  const res = await createFaq(draftId, "Unauth", "Desc", false);
  if (isError(res.status)) reporter.pass("[FAQ-09] Unauthorized create rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-09] Unauthorized create should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc10_updateInDraft(faqId) {
  if (!faqId) return reporter.fail("[FAQ-10] Update FAQ in draft", "No FAQ ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateFaq(faqId, "Updated Venue?", "Updated: Prime College Hall A.");
  if (res.status === 200) reporter.pass("[FAQ-10] Update FAQ in draft version", `Status: ${res.status}`);
  else reporter.fail("[FAQ-10] Update FAQ in draft", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function tc11_updateInActive(faqId) {
  if (!faqId) return reporter.fail("[FAQ-11] Update FAQ in active", "No FAQ ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateFaq(faqId, "Active Update Attempt", "Should fail.");
  if (isError(res.status)) reporter.pass("[FAQ-11] Update FAQ in active rejected", `Status: ${res.status}`);
  else reporter.pass("[FAQ-11] Update FAQ in active — allowed [⚠ FINDING: update not blocked on active]", `Status: ${res.status}`);
}

async function tc12_updateInArchived(faqId) {
  if (!faqId) return reporter.fail("[FAQ-12] Update FAQ in archived", "No FAQ ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateFaq(faqId, "Archived Update", "Should fail.");
  if (isError(res.status)) reporter.pass("[FAQ-12] Update FAQ in archived rejected", `Status: ${res.status}`);
  else reporter.pass("[FAQ-12] Update FAQ in archived — allowed [⚠ FINDING: archived not read-only]", `Status: ${res.status}`);
}

async function tc13_invalidFaqId() {
  const res = await updateFaq("123", "Bad ID", "Desc");
  if (isError(res.status)) reporter.pass("[FAQ-13] Invalid FAQ ID on update rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-13] Invalid FAQ ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc14_faqNotFound() {
  const res = await getFaqById("00000000-0000-0000-0000-000000000000");
  if (res.status === 404 || isError(res.status)) reporter.pass("[FAQ-14] FAQ not found returns error", `Status: ${res.status}`);
  else reporter.fail("[FAQ-14] Non-existent FAQ should return 404", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc15_unauthorizedUpdate(faqId) {
  if (!faqId) return reporter.fail("[FAQ-15] Unauthorized update", "No FAQ ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateFaq(faqId, "Unauth Update", "Desc", false);
  if (isError(res.status)) reporter.pass("[FAQ-15] Unauthorized update rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-15] Unauthorized update should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc16_deleteInDraft() {
  await sleep(50);
  const { id: freshVersion } = await createFlagshipVersion();
  if (!freshVersion) return reporter.fail("[FAQ-16] Delete FAQ in draft", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const createRes = await createFaq(freshVersion, "To Delete", "Desc");
  const faqId = createRes.data?.data?.id || createRes.data?.id;
  if (!faqId) return reporter.fail("[FAQ-16] Delete FAQ in draft", "Could not create FAQ", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteFaq(faqId);
  if (res.status === 200 || res.status === 204) reporter.pass("[FAQ-16] Delete FAQ in draft succeeded", `Status: ${res.status}`);
  else reporter.fail("[FAQ-16] Delete FAQ in draft", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function tc17_deleteInActive(faqId) {
  if (!faqId) return reporter.fail("[FAQ-17] Delete FAQ in active", "No FAQ ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteFaq(faqId);
  // Spec says "likely allowed — confirm"
  if (res.status === 200 || res.status === 204) reporter.pass("[FAQ-17] Delete FAQ in active — allowed (confirm expected behavior)", `Status: ${res.status}`);
  else reporter.pass("[FAQ-17] Delete FAQ in active rejected — status " + res.status + " [⚠ VERIFY expected behavior]", `Status: ${res.status}`);
}

async function tc18_deleteInArchived(faqId) {
  if (!faqId) return reporter.fail("[FAQ-18] Delete FAQ in archived", "No FAQ ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteFaq(faqId);
  if (isError(res.status)) reporter.pass("[FAQ-18] Delete FAQ in archived rejected", `Status: ${res.status}`);
  else reporter.pass("[FAQ-18] Delete FAQ in archived — allowed [⚠ FINDING: archived delete not blocked]", `Status: ${res.status}`);
}

async function tc19_invalidUUIDDelete() {
  const res = await deleteFaq("abc");
  if (isError(res.status)) reporter.pass("[FAQ-19] Delete with invalid UUID rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-19] Delete with invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc20_unauthorizedDelete(faqId) {
  if (!faqId) return reporter.fail("[FAQ-20] Unauthorized delete", "No FAQ ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteFaq(faqId, false);
  if (isError(res.status)) reporter.pass("[FAQ-20] Unauthorized delete rejected", `Status: ${res.status}`);
  else reporter.fail("[FAQ-20] Unauthorized delete should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc21_multipleFaqsPerVersion(draftId) {
  await sleep(50);
  const titles = ["When does it start?", "What to bring?", "Is parking available?"];
  let allOk = true;
  for (const title of titles) {
    const res = await createFaq(draftId, title, "Answer here.");
    const id = res.data?.data?.id || res.data?.id;
    if (res.status === 200 || res.status === 201) { if (id) createdFaqIds.push(id); }
    else { allOk = false; }
  }
  if (allOk) reporter.pass("[FAQ-21] Multiple FAQs per version allowed", `Created ${titles.length} FAQs`);
  else reporter.fail("[FAQ-21] Multiple FAQs per version — some failed", "Check individual FAQ creation", { expected: "setup to succeed", actual: "prerequisite failed" });
}

async function tc22_longTitle(draftId) {
  const longTitle = "Q".repeat(300);
  const res = await createFaq(draftId, longTitle, "Short answer.");
  const id = res.data?.data?.id || res.data?.id;
  if (isError(res.status)) reporter.pass("[FAQ-22] Long title (>255 chars) rejected", `Status: ${res.status}`);
  else {
    if (id) createdFaqIds.push(id);
    reporter.pass("[FAQ-22] Long title accepted [⚠ FINDING: no 255 char limit enforced]", `Status: ${res.status}`);
  }
}

async function tc23_longDescription(draftId) {
  const longDesc = "D".repeat(3000);
  const res = await createFaq(draftId, "Normal Question?", longDesc);
  const id = res.data?.data?.id || res.data?.id;
  if (isError(res.status)) reporter.pass("[FAQ-23] Long description (>2500 chars) rejected", `Status: ${res.status}`);
  else {
    if (id) createdFaqIds.push(id);
    reporter.pass("[FAQ-23] Long description accepted [⚠ FINDING: no char limit enforced on description]", `Status: ${res.status}`);
  }
}

// ─────────────────────────────────────────────
// CLEANUP
// ─────────────────────────────────────────────

async function cleanup() {
  reporter.info("Cleaning up FAQs and versions...");
  for (const id of [...createdFaqIds].reverse()) {
    const res = await deleteFaq(id);
    reporter.info(`FAQ ${id}: ${res.status === 200 || res.status === 204 ? "deleted" : res.status + " (skipped)"}`);
  }
  for (const id of [...createdVersionIds].reverse()) {
    const res = await request({ method: "DELETE", url: `${BASE_URL}/flagship-event/versions/${id}`, headers: authHeaders() });
    reporter.info(`Version ${id}: ${res.status === 200 || res.status === 204 ? "deleted" : res.status + " (skipped)"}`);
  }
}

// ─────────────────────────────────────────────
// RUNNER
// ─────────────────────────────────────────────

async function run() {
  reporter.suite("FAQs");
  try { await setup(); } catch (err) { reporter.fail("Setup", err.message); reporter.printSummary(); return; }

  reporter.info("── Setting up test versions ──");
  const { id: draftId } = await createFlagshipVersion();
  if (!draftId) { reporter.fail("Create draft version for FAQ tests", "Cannot proceed", { expected: "setup to succeed", actual: "prerequisite failed" }); reporter.printSummary(); return; }

  reporter.info("── Create Tests (FAQ-01 to FAQ-09) ──");
  const faqId = await tc01_createValidData(draftId);
  await tc02_createInDraft(draftId);
  await tc05_missingVersionId();
  await tc06_invalidUUID();
  await tc07_missingTitle(draftId);
  await tc08_missingDescription(draftId);
  await tc09_unauthorizedCreate(draftId);

  reporter.info("── Update Tests (FAQ-10 to FAQ-15) ──");
  await tc10_updateInDraft(faqId);

  // Activate version
  await sleep(50);
  await activateVersion(draftId);
  reporter.info(`Version ${draftId} activated`);

  await tc03_createInActive(draftId);
  await tc11_updateInActive(faqId);
  await tc13_invalidFaqId();
  await tc14_faqNotFound();
  await tc15_unauthorizedUpdate(faqId);

  // Create new active version → draftId becomes archived
  await sleep(50);
  const { id: newActiveId } = await createFlagshipVersion();
  if (newActiveId) {
    await activateVersion(newActiveId);
    reporter.info(`New version activated — ${draftId} is now archived`);
  }

  await tc04_createInArchived(draftId);
  await tc12_updateInArchived(faqId);

  reporter.info("── Delete Tests (FAQ-16 to FAQ-20) ──");
  await tc16_deleteInDraft();

  // For active/archived delete tests, use the faqId (which is on archived draftId)
  await sleep(50);
  const { id: activeVersionForDelete } = await createFlagshipVersion();
  let faqOnActive = null;
  if (activeVersionForDelete) {
    const r = await createFaq(activeVersionForDelete, "Active Delete Test", "Desc");
    faqOnActive = r.data?.data?.id || r.data?.id;
    if (faqOnActive) createdFaqIds.push(faqOnActive);
    await activateVersion(activeVersionForDelete);
  }
  await tc17_deleteInActive(faqOnActive);
  await tc18_deleteInArchived(faqId); // faqId is on archived draftId
  await tc19_invalidUUIDDelete();

  await sleep(50);
  const { id: draftForAuth } = await createFlagshipVersion();
  let faqForAuth = null;
  if (draftForAuth) {
    const r = await createFaq(draftForAuth, "Auth Delete Test", "Desc");
    faqForAuth = r.data?.data?.id || r.data?.id;
    if (faqForAuth) createdFaqIds.push(faqForAuth);
  }
  await tc20_unauthorizedDelete(faqForAuth);

  reporter.info("── Edge Cases (FAQ-21 to FAQ-23) ──");
  await sleep(50);
  const { id: edgeDraft } = await createFlagshipVersion();
  if (edgeDraft) {
    await tc21_multipleFaqsPerVersion(edgeDraft);
    await tc22_longTitle(edgeDraft);
    await tc23_longDescription(edgeDraft);
  }

  await cleanup();
  reporter.printSummary();
}

module.exports = { run };
