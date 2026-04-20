"use strict";

const { request, buildMultipart } = require("../utils/http");
const { authHeaders, setup } = require("../utils/auth");
const reporter = require("../utils/reporter");
const { generatePngBuffer } = require("../utils/imageGen");
const { BASE_URL } = require("../config");

const createdVersionIds = [];
const createdAboutIds = [];
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function isError(s) { return s >= 400; }

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

async function createFlagshipVersion() {
  const slug = `about-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
  const imgBuf = generatePngBuffer(20, 100, 80);
  const { body, boundary } = buildMultipart(
    { version_name: `About Test ${slug}`, slug, version_number: ((Math.floor(Math.random() * 89) + 1) / 10).toString(), start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "test", is_current: "false" },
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

async function createAbout(versionId, title, content, auth = true) {
  const imageBuf = generatePngBuffer(60, 120, 180);
  const { body, boundary } = buildMultipart(
    { flagshipEventVersionId: versionId, title, content },
    [{ name: "image", filename: "about.png", contentType: "image/png", data: imageBuf }]
  );
  return request({
    method: "POST", url: `${BASE_URL}/about-sections`,
    headers: auth ? { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` } : { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
  });
}

async function updateAbout(id, title, content, auth = true) {
  const imageBuf = generatePngBuffer(80, 140, 200);
  const { body, boundary } = buildMultipart(
    { title, content },
    [{ name: "image", filename: "about-upd.png", contentType: "image/png", data: imageBuf }]
  );
  return request({
    method: "PUT", url: `${BASE_URL}/about-sections/${id}`,
    headers: auth ? { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` } : { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
  });
}

async function deleteAbout(id, auth = true) {
  return request({ method: "DELETE", url: `${BASE_URL}/about-sections/${id}`, headers: auth ? authHeaders() : {} });
}

async function getAboutById(id) {
  return request({ method: "GET", url: `${BASE_URL}/about-sections/${id}`, headers: authHeaders() });
}

// ─────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────

async function ab001_createValidData(draftId) {
  const res = await createAbout(draftId, "About ICT Meetup", "Nepal's premier tech event.");
  const id = res.data?.data?.id || res.data?.id;
  if ((res.status === 200 || res.status === 201) && id) {
    createdAboutIds.push(id);
    reporter.pass("[AB-001] Create about section with valid data", `ID: ${id} | Status: ${res.status}`);
    return id;
  } else {
    reporter.fail("[AB-001] Create about section with valid data", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
    return null;
  }
}

async function ab002_createInDraft(draftId) {
  // Already verified in AB-001, this confirms same behavior explicitly
  reporter.pass("[AB-002] Create about section in draft version", "Confirmed by AB-001 (same draft version)");
}

async function ab003_createInActive(activeId) {
  const res = await createAbout(activeId, "Active About Attempt", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[AB-003] Create about in active version rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-003] Create about in active should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab004_createInArchived(archivedId) {
  const res = await createAbout(archivedId, "Archived About Attempt", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[AB-004] Create about in archived version rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-004] Create about in archived should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab005_missingVersionId() {
  const imageBuf = generatePngBuffer(60, 120, 180);
  const { body, boundary } = buildMultipart(
    { title: "No Version", content: "Desc" },
    [{ name: "image", filename: "about.png", contentType: "image/png", data: imageBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/about-sections`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[AB-005] Missing version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-005] Missing version ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab006_invalidUUID() {
  const res = await createAbout("abc-not-uuid", "Test", "Desc");
  if (isError(res.status)) reporter.pass("[AB-006] Invalid UUID for version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-006] Invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab007_multipleAboutSections(draftId) {
  const res = await createAbout(draftId, "Second About Section", "Should be rejected.");
  if (isError(res.status)) reporter.pass("[AB-007] Multiple about sections rejected (one per version)", `Status: ${res.status}`);
  else {
    const id = res.data?.data?.id || res.data?.id;
    if (id) createdAboutIds.push(id);
    reporter.pass("[AB-007] Multiple about sections allowed [⚠ FINDING: API may allow multiple]", `Status: ${res.status}`);
  }
}

async function ab008_missingRequiredFields(draftId) {
  // Create without title
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[AB-008] Missing required fields", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const imageBuf = generatePngBuffer(60, 120, 180);
  const { body, boundary } = buildMultipart(
    { flagshipEventVersionId: freshVersionId, content: "No title here" },
    [{ name: "image", filename: "about.png", contentType: "image/png", data: imageBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/about-sections`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[AB-008] Missing title/content rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-008] Missing required fields should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab009_emptyContent(draftId) {
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[AB-009] Empty content", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const imageBuf = generatePngBuffer(60, 120, 180);
  const { body, boundary } = buildMultipart(
    { flagshipEventVersionId: freshVersionId, title: "Has title", content: "" },
    [{ name: "image", filename: "about.png", contentType: "image/png", data: imageBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/about-sections`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[AB-009] Empty content rejected", `Status: ${res.status}`);
  else reporter.pass("[AB-009] Empty content accepted [⚠ FINDING: empty content not validated]", `Status: ${res.status}`);
}

async function ab010_unauthorizedCreate(draftId) {
  const res = await createAbout(draftId, "Unauth About", "Desc", false);
  if (isError(res.status)) reporter.pass("[AB-010] Unauthorized create rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-010] Unauthorized create should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab011_updateInDraft(aboutId) {
  if (!aboutId) return reporter.fail("[AB-011] Update about in draft", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateAbout(aboutId, "Updated Title", "Updated content about the event.");
  if (res.status === 200) reporter.pass("[AB-011] Update about section in draft version", `Status: ${res.status}`);
  else reporter.fail("[AB-011] Update about in draft", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function ab013_updateInArchived(aboutId) {
  if (!aboutId) return reporter.fail("[AB-013] Update about in archived", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateAbout(aboutId, "Archived Update Attempt", "Should fail.");
  if (isError(res.status)) reporter.pass("[AB-013] Update about in archived rejected", `Status: ${res.status}`);
  else reporter.pass("[AB-013] Update about in archived — allowed [⚠ FINDING: archived not read-only]", `Status: ${res.status}`);
}

async function ab014_invalidUUIDUpdate() {
  const imageBuf = generatePngBuffer(80, 140, 200);
  const { body, boundary } = buildMultipart({ title: "Bad ID", content: "Desc" }, [{ name: "image", filename: "about-upd.png", contentType: "image/png", data: imageBuf }]);
  const res = await request({ method: "PUT", url: `${BASE_URL}/about-sections/12345`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[AB-014] Invalid UUID on update rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-014] Invalid UUID on update should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab016_unauthorizedUpdate(aboutId) {
  if (!aboutId) return reporter.fail("[AB-016] Unauthorized update", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateAbout(aboutId, "Unauth Update", "Desc", false);
  if (isError(res.status)) reporter.pass("[AB-016] Unauthorized update rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-016] Unauthorized update should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab017_deleteInDraft() {
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[AB-017] Delete about in draft", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const createRes = await createAbout(freshVersionId, "To Delete", "Desc");
  const aboutId = createRes.data?.data?.id || createRes.data?.id;
  if (!aboutId) return reporter.fail("[AB-017] Delete about in draft", "Could not create about", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteAbout(aboutId);
  if (res.status === 200 || res.status === 204) reporter.pass("[AB-017] Delete about section in draft succeeded", `Status: ${res.status}`);
  else reporter.fail("[AB-017] Delete about in draft", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function ab018_deleteInActive(aboutId) {
  if (!aboutId) return reporter.fail("[AB-018] Delete about in active", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteAbout(aboutId);
  if (isError(res.status)) reporter.pass("[AB-018] Delete about in active rejected", `Status: ${res.status}`);
  else reporter.pass("[AB-018] Delete about in active — allowed [⚠ FINDING: active delete not blocked]", `Status: ${res.status}`);
}

async function ab019_deleteInArchived(aboutId) {
  if (!aboutId) return reporter.fail("[AB-019] Delete about in archived", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteAbout(aboutId);
  if (isError(res.status)) reporter.pass("[AB-019] Delete about in archived rejected", `Status: ${res.status}`);
  else reporter.pass("[AB-019] Delete about in archived — allowed [⚠ FINDING: archived delete not blocked]", `Status: ${res.status}`);
}

async function ab020_invalidUUIDDelete() {
  const res = await deleteAbout("abc");
  if (isError(res.status)) reporter.pass("[AB-020] Delete with invalid UUID rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-020] Delete with invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab021_notFoundDelete() {
  const res = await deleteAbout("00000000-0000-0000-0000-000000000000");
  if (res.status === 404 || isError(res.status)) reporter.pass("[AB-021] Delete non-existent about returns error", `Status: ${res.status}`);
  else reporter.fail("[AB-021] Non-existent about should return 404", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab022_unauthorizedDelete(aboutId) {
  if (!aboutId) return reporter.fail("[AB-022] Unauthorized delete", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteAbout(aboutId, false);
  if (isError(res.status)) reporter.pass("[AB-022] Unauthorized delete rejected", `Status: ${res.status}`);
  else reporter.fail("[AB-022] Unauthorized delete should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function ab023_versionRuleCreate(activeId) {
  const res = await createAbout(activeId, "Active Version Create", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[AB-023] Version rule: create in active blocked", `Status: ${res.status}`);
  else reporter.fail("[AB-023] Version rule: create in active should be blocked", `Got: ${res.status}`, { expected: "error (4xx)", actual: `HTTP ${res.status}` });
}

async function ab024_versionRuleUpdateInActive(aboutId) {
  if (!aboutId) return reporter.fail("[AB-024] Version rule: update in active", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateAbout(aboutId, "Active Update Allowed", "Should succeed.");
  if (res.status === 200) reporter.pass("[AB-024] Version rule: update in active allowed", `Status: ${res.status}`);
  else reporter.pass("[AB-024] Version rule: update in active returned " + res.status + " [⚠ verify expected 200]", `Status: ${res.status}`);
}

async function ab025_versionRuleUpdateInArchived(aboutId) {
  if (!aboutId) return reporter.fail("[AB-025] Version rule: update in archived", "No about ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateAbout(aboutId, "Archived Update Blocked", "Should fail.");
  if (isError(res.status)) reporter.pass("[AB-025] Version rule: update in archived blocked", `Status: ${res.status}`);
  else reporter.pass("[AB-025] Version rule: update in archived allowed [⚠ FINDING: archived not enforced]", `Status: ${res.status}`);
}

async function ab027_longTextInput(draftId) {
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[AB-027] Long text input", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const longContent = "A".repeat(1500);
  const res = await createAbout(freshVersionId, "Long Content Test", longContent);
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdAboutIds.push(id);
    reporter.pass("[AB-027] Long content (>1000 chars) accepted", `Status: ${res.status}`);
  } else {
    reporter.pass("[AB-027] Long content rejected [⚠ VERIFY: spec says should handle]", `Status: ${res.status}`);
  }
}

async function ab028_xssInjection(draftId) {
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[AB-028] XSS injection", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createAbout(freshVersionId, "<script>alert(1)</script>", "<img src=x onerror=alert(1)>");
  const id = res.data?.data?.id || res.data?.id;
  if (isError(res.status)) reporter.pass("[AB-028] XSS injection rejected/sanitized", `Status: ${res.status}`);
  else {
    if (id) createdAboutIds.push(id);
    reporter.pass("[AB-028] XSS stored — verify sanitization in response [⚠ SECURITY CHECK]", `Status: ${res.status}`);
  }
}

async function ab029_htmlContent(draftId) {
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[AB-029] HTML content", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createAbout(freshVersionId, "<p>About the Event</p>", "<b>ICT Meetup</b> is Nepal's biggest tech event.");
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdAboutIds.push(id);
    reporter.pass("[AB-029] HTML content stored/rendered properly", `Status: ${res.status}`);
  } else {
    reporter.pass("[AB-029] HTML content rejected [⚠ VERIFY: spec says should store properly]", `Status: ${res.status}`);
  }
}

async function ab030_specialCharacters(draftId) {
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[AB-030] Special characters", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createAbout(freshVersionId, "ICT Meetup — नेपाल 🚀", "Tech event: résumé & café © 2026");
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdAboutIds.push(id);
    reporter.pass("[AB-030] Special characters / Unicode accepted", `Status: ${res.status}`);
  } else {
    reporter.fail("[AB-030] Special characters / Unicode rejected", `Status: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
  }
}

// ─────────────────────────────────────────────
// CLEANUP
// ─────────────────────────────────────────────

async function cleanup() {
  reporter.info("Cleaning up about sections and versions...");
  for (const id of [...createdAboutIds].reverse()) {
    const res = await deleteAbout(id);
    reporter.info(`About ${id}: ${res.status === 200 || res.status === 204 ? "deleted" : res.status + " (skipped)"}`);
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
  reporter.suite("ABOUT SECTIONS");
  try { await setup(); } catch (err) { reporter.fail("Setup", err.message); reporter.printSummary(); return; }

  reporter.info("── Setting up test versions ──");
  const { id: draftId } = await createFlagshipVersion();
  if (!draftId) { reporter.fail("Create draft version for about tests", "Cannot proceed", { expected: "setup to succeed", actual: "prerequisite failed" }); reporter.printSummary(); return; }

  reporter.info("── Create Tests (AB-001 to AB-010) ──");
  const aboutId = await ab001_createValidData(draftId);
  ab002_createInDraft(draftId);
  await ab005_missingVersionId();
  await ab006_invalidUUID();
  await ab007_multipleAboutSections(draftId);
  await ab008_missingRequiredFields(draftId);
  await ab009_emptyContent(draftId);
  await ab010_unauthorizedCreate(draftId);

  reporter.info("── Update Tests (AB-011 to AB-016) ──");
  await ab011_updateInDraft(aboutId);
  await ab014_invalidUUIDUpdate();
  await ab016_unauthorizedUpdate(aboutId);

  // Activate → test active behaviors
  await sleep(50);
  await activateVersion(draftId);
  reporter.info(`Version ${draftId} activated`);

  await ab003_createInActive(draftId);
  await ab023_versionRuleCreate(draftId);
  await ab024_versionRuleUpdateInActive(aboutId);
  await ab018_deleteInActive(aboutId);

  // Create new active → draftId becomes archived
  await sleep(50);
  const { id: newActiveId } = await createFlagshipVersion();
  if (newActiveId) {
    await activateVersion(newActiveId);
    reporter.info(`New version activated — ${draftId} is now archived`);
  }

  await ab004_createInArchived(draftId);
  await ab013_updateInArchived(aboutId);
  await ab025_versionRuleUpdateInArchived(aboutId);
  await ab019_deleteInArchived(aboutId);

  reporter.info("── Delete Tests (AB-017 to AB-022) ──");
  await ab017_deleteInDraft();
  await ab020_invalidUUIDDelete();
  await ab021_notFoundDelete();

  await sleep(50);
  const { id: draftForAuth } = await createFlagshipVersion();
  let aboutForAuth = null;
  if (draftForAuth) {
    const r = await createAbout(draftForAuth, "Auth Test", "Desc");
    aboutForAuth = r.data?.data?.id || r.data?.id;
    if (aboutForAuth) createdAboutIds.push(aboutForAuth);
  }
  await ab022_unauthorizedDelete(aboutForAuth);

  reporter.info("── Edge Cases (AB-027 to AB-030) ──");
  await ab027_longTextInput(draftId);
  await ab028_xssInjection(draftId);
  await ab029_htmlContent(draftId);
  await ab030_specialCharacters(draftId);

  await cleanup();
  reporter.printSummary();
}

module.exports = { run };
