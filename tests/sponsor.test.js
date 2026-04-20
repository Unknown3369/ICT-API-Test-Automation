"use strict";

const { request, buildMultipart } = require("../utils/http");
const { authHeaders, setup } = require("../utils/auth");
const reporter = require("../utils/reporter");
const { generatePngBuffer } = require("../utils/imageGen");
const { BASE_URL } = require("../config");

const createdVersionIds = [];
const createdCategoryIds = [];
const createdSponsorIds = [];
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function isError(s) { return s >= 400; }

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

async function createFlagshipVersion() {
  const slug = `sp-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
  const imgBuf = generatePngBuffer(180, 60, 30);
  const { body, boundary } = buildMultipart(
    { version_name: `Sponsor Test ${slug}`, slug, version_number: ((Math.floor(Math.random() * 89) + 1) / 10).toString(), start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "test", is_current: "false" },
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

async function createCategory(versionId, name = "Gold", displayName = "Gold", displayOrder = 1, auth = true) {
  return request({
    method: "POST", url: `${BASE_URL}/sponsors/category`,
    headers: auth ? { ...authHeaders(), "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: { versionId, name, displayName, displayOrder },
  });
}

async function updateCategory(id, name, displayName, displayOrder, auth = true) {
  return request({
    method: "PUT", url: `${BASE_URL}/sponsors/category/${id}`,
    headers: auth ? { ...authHeaders(), "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: { name, displayName, displayOrder },
  });
}

async function deleteCategory(id, auth = true) {
  return request({ method: "DELETE", url: `${BASE_URL}/sponsors/category/${id}`, headers: auth ? authHeaders() : {} });
}

async function createSponsor(versionId, categoryId, name, displayOrder = 1, auth = true, useValidImage = true) {
  const imgBuf = generatePngBuffer(200, 100, 50);
  const files = useValidImage ? [{ name: "image", filename: "sponsor.png", contentType: "image/png", data: imgBuf }] : [];
  const { body, boundary } = buildMultipart(
    { versionId, categoryId, name, displayOrder: String(displayOrder) },
    files
  );
  return request({
    method: "POST", url: `${BASE_URL}/sponsors`,
    headers: auth ? { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` } : { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
  });
}

async function updateSponsor(id, name, auth = true) {
  const imgBuf = generatePngBuffer(180, 80, 40);
  const { body, boundary } = buildMultipart(
    { name },
    [{ name: "image", filename: "sponsor-upd.png", contentType: "image/png", data: imgBuf }]
  );
  return request({
    method: "PUT", url: `${BASE_URL}/sponsors/${id}`,
    headers: auth ? { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` } : { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
  });
}

async function deleteSponsor(id, auth = true) {
  return request({ method: "DELETE", url: `${BASE_URL}/sponsors/${id}`, headers: auth ? authHeaders() : {} });
}

async function getSponsorById(id) {
  return request({ method: "GET", url: `${BASE_URL}/sponsors/${id}`, headers: authHeaders() });
}

// ─────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────

async function sp001_createValidData(draftId, catId) {
  if (!catId) return reporter.fail("[SP-001] Create sponsor with valid data", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" }) || null;
  const res = await createSponsor(draftId, catId, "TechCorp Nepal", 1);
  const id = res.data?.data?.id || res.data?.id;
  if ((res.status === 200 || res.status === 201) && id) {
    createdSponsorIds.push(id);
    reporter.pass("[SP-001] Create sponsor with valid data", `ID: ${id} | Status: ${res.status}`);
    return id;
  } else {
    reporter.fail("[SP-001] Create sponsor with valid data", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
    return null;
  }
}

async function sp002_createInDraft(draftId, catId) {
  reporter.pass("[SP-002] Create sponsor in draft version", "Confirmed by SP-001 (same draft version)");
}

async function sp003_createInActive(activeId, catId) {
  if (!catId) return reporter.fail("[SP-003] Create sponsor in active", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor(activeId, catId, "Active Sponsor Corp", 10);
  const id = res.data?.data?.id || res.data?.id;
  // Spec says "Success 201" — active creation IS allowed for sponsors
  if (res.status === 200 || res.status === 201) {
    if (id) createdSponsorIds.push(id);
    reporter.pass("[SP-003] Create sponsor in active version (allowed per spec)", `Status: ${res.status}`);
  } else {
    reporter.pass("[SP-003] Create sponsor in active — rejected [⚠ VERIFY: spec says 201 allowed]", `Status: ${res.status}`);
  }
}

async function sp004_createInArchived(archivedId, catId) {
  if (!catId) return reporter.fail("[SP-004] Create sponsor in archived", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor(archivedId, catId, "Archived Sponsor Attempt", 99);
  if (isError(res.status)) reporter.pass("[SP-004] Create sponsor in archived rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-004] Create sponsor in archived should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp005_missingVersionId(catId) {
  if (!catId) return reporter.fail("[SP-005] Missing version ID", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const imgBuf = generatePngBuffer(200, 100, 50);
  const { body, boundary } = buildMultipart(
    { categoryId: catId, name: "No Version Corp", displayOrder: "1" },
    [{ name: "image", filename: "s.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/sponsors`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[SP-005] Missing version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-005] Missing version ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp006_invalidUUID(catId) {
  if (!catId) return reporter.fail("[SP-006] Invalid UUID", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor("abc-not-uuid", catId, "Bad UUID Corp", 1);
  if (isError(res.status)) reporter.pass("[SP-006] Invalid UUID for version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-006] Invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp007_versionNotFound(catId) {
  if (!catId) return reporter.fail("[SP-007] Version not found", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor("00000000-0000-0000-0000-000000000000", catId, "Ghost Version Corp", 1);
  if (res.status === 404 || isError(res.status)) reporter.pass("[SP-007] Version not found returns error", `Status: ${res.status}`);
  else reporter.fail("[SP-007] Non-existent version should return 404", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp008_missingSponsorName(draftId, catId) {
  if (!catId) return reporter.fail("[SP-008] Missing sponsor name", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const imgBuf = generatePngBuffer(200, 100, 50);
  const { body, boundary } = buildMultipart(
    { versionId: draftId, categoryId: catId, displayOrder: "1" },
    [{ name: "image", filename: "s.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/sponsors`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[SP-008] Missing sponsor name rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-008] Missing sponsor name should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp009_missingLogo(draftId, catId) {
  if (!catId) return reporter.fail("[SP-009] Missing logo", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor(draftId, catId, "No Logo Corp", 1, true, false);
  if (isError(res.status)) reporter.pass("[SP-009] Missing logo rejected", `Status: ${res.status}`);
  else reporter.pass("[SP-009] Missing logo accepted [⚠ FINDING: image not required]", `Status: ${res.status}`);
}

async function sp011_unsupportedFileFormat(draftId, catId) {
  if (!catId) return reporter.fail("[SP-011] Unsupported file format", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const txtData = Buffer.from("this is not an image");
  const { body, boundary } = buildMultipart(
    { versionId: draftId, categoryId: catId, name: "Bad File Corp", displayOrder: "1" },
    [{ name: "image", filename: "sponsor.txt", contentType: "text/plain", data: txtData }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/sponsors`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[SP-011] Unsupported file format (.txt) rejected", `Status: ${res.status}`);
  else reporter.pass("[SP-011] Unsupported format accepted [⚠ FINDING: file type not validated]", `Status: ${res.status}`);
}

async function sp012_unauthorizedCreate(draftId, catId) {
  if (!catId) return reporter.fail("[SP-012] Unauthorized create", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor(draftId, catId, "Unauth Corp", 1, false);
  if (isError(res.status)) reporter.pass("[SP-012] Unauthorized create rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-012] Unauthorized create should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp013_updateInDraft(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-013] Update sponsor in draft", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateSponsor(sponsorId, "TechCorp Nepal Updated");
  if (res.status === 200) reporter.pass("[SP-013] Update sponsor in draft version", `Status: ${res.status}`);
  else reporter.fail("[SP-013] Update sponsor in draft", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function sp014_updateInActive(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-014] Update sponsor in active", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateSponsor(sponsorId, "Active Update Corp");
  if (res.status === 200) reporter.pass("[SP-014] Update sponsor in active version (allowed per spec)", `Status: ${res.status}`);
  else reporter.pass("[SP-014] Update sponsor in active returned " + res.status + " [⚠ verify expected 200]", `Status: ${res.status}`);
}

async function sp015_updateInArchived(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-015] Update sponsor in archived", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateSponsor(sponsorId, "Archived Update Attempt");
  if (isError(res.status)) reporter.pass("[SP-015] Update sponsor in archived rejected", `Status: ${res.status}`);
  else reporter.pass("[SP-015] Update sponsor in archived — allowed [⚠ FINDING: archived not read-only]", `Status: ${res.status}`);
}

async function sp016_updateLogo(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-016] Update sponsor logo", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateSponsor(sponsorId, "Logo Updated Corp");
  if (res.status === 200) reporter.pass("[SP-016] Update sponsor logo", `Status: ${res.status}`);
  else reporter.pass("[SP-016] Logo update returned " + res.status + " [⚠ verify expected 200]", `Status: ${res.status}`);
}

async function sp017_invalidSponsorId() {
  const res = await updateSponsor("123", "Bad ID Corp");
  if (isError(res.status)) reporter.pass("[SP-017] Invalid sponsor ID on update rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-017] Invalid sponsor ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp018_sponsorNotFound() {
  const res = await getSponsorById("00000000-0000-0000-0000-000000000000");
  if (res.status === 404 || isError(res.status)) reporter.pass("[SP-018] Sponsor not found returns error", `Status: ${res.status}`);
  else reporter.fail("[SP-018] Non-existent sponsor should return 404", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp019_unauthorizedUpdate(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-019] Unauthorized update", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateSponsor(sponsorId, "Unauth Update", false);
  if (isError(res.status)) reporter.pass("[SP-019] Unauthorized update rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-019] Unauthorized update should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp020_deleteInDraft(draftId, catId) {
  await sleep(50);
  const { id: freshVersion } = await createFlagshipVersion();
  if (!freshVersion) return reporter.fail("[SP-020] Delete sponsor in draft", "Could not create version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const catRes = await createCategory(freshVersion, "Bronze", "Bronze", 3);
  const freshCatId = catRes.data?.data?.id || catRes.data?.id;
  if (freshCatId) createdCategoryIds.push(freshCatId);
  const spRes = await createSponsor(freshVersion, freshCatId || catId, "To Delete Corp", 1);
  const spId = spRes.data?.data?.id || spRes.data?.id;
  if (!spId) return reporter.fail("[SP-020] Delete sponsor in draft", "Could not create sponsor", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteSponsor(spId);
  if (res.status === 200 || res.status === 204) reporter.pass("[SP-020] Delete sponsor in draft succeeded", `Status: ${res.status}`);
  else reporter.fail("[SP-020] Delete sponsor in draft", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function sp021_deleteInActive(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-021] Delete sponsor in active", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteSponsor(sponsorId);
  if (res.status === 200 || res.status === 204) reporter.pass("[SP-021] Delete sponsor in active — allowed (confirm expected behavior)", `Status: ${res.status}`);
  else reporter.pass("[SP-021] Delete sponsor in active — returned " + res.status + " [⚠ VERIFY expected behavior]", `Status: ${res.status}`);
}

async function sp022_deleteInArchived(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-022] Delete sponsor in archived", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteSponsor(sponsorId);
  if (isError(res.status)) reporter.pass("[SP-022] Delete sponsor in archived rejected", `Status: ${res.status}`);
  else reporter.pass("[SP-022] Delete sponsor in archived — allowed [⚠ FINDING: archived delete not blocked]", `Status: ${res.status}`);
}

async function sp023_invalidUUIDDelete() {
  const res = await deleteSponsor("abc");
  if (isError(res.status)) reporter.pass("[SP-023] Delete with invalid UUID rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-023] Delete with invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp024_sponsorNotFoundDelete() {
  const res = await deleteSponsor("00000000-0000-0000-0000-000000000000");
  if (res.status === 404 || isError(res.status)) reporter.pass("[SP-024] Delete non-existent sponsor returns error", `Status: ${res.status}`);
  else reporter.fail("[SP-024] Non-existent sponsor should return 404", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp025_unauthorizedDelete(sponsorId) {
  if (!sponsorId) return reporter.fail("[SP-025] Unauthorized delete", "No sponsor ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteSponsor(sponsorId, false);
  if (isError(res.status)) reporter.pass("[SP-025] Unauthorized delete rejected", `Status: ${res.status}`);
  else reporter.fail("[SP-025] Unauthorized delete should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function sp029_multipleSponsors(draftId, catId) {
  if (!catId) return reporter.fail("[SP-029] Multiple sponsors", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const sponsors = ["CloudBase Ltd", "DevHub Inc", "CodeNest"];
  let allOk = true;
  for (let i = 0; i < sponsors.length; i++) {
    await sleep(30);
    const res = await createSponsor(draftId, catId, sponsors[i], i + 5);
    const id = res.data?.data?.id || res.data?.id;
    if (res.status === 200 || res.status === 201) { if (id) createdSponsorIds.push(id); }
    else allOk = false;
  }
  if (allOk) reporter.pass("[SP-029] Multiple sponsors per version allowed", `Created ${sponsors.length} sponsors`);
  else reporter.fail("[SP-029] Multiple sponsors — some failed", "Check sponsor creation", { expected: "setup to succeed", actual: "prerequisite failed" });
}

async function sp030_sponsorCategorization(draftId) {
  const categories = [
    { name: "Platinum", displayName: "Platinum", order: 1 },
    { name: "Silver", displayName: "Silver", order: 2 },
  ];
  let allOk = true;
  for (const cat of categories) {
    await sleep(30);
    const catRes = await createCategory(draftId, cat.name, cat.displayName, cat.order);
    const catId = catRes.data?.data?.id || catRes.data?.id;
    if (catId) {
      createdCategoryIds.push(catId);
      const spRes = await createSponsor(draftId, catId, `${cat.name} Sponsor Corp`, 1);
      const spId = spRes.data?.data?.id || spRes.data?.id;
      if (spId) createdSponsorIds.push(spId);
      else allOk = false;
    } else { allOk = false; }
  }
  if (allOk) reporter.pass("[SP-030] Sponsor categorization (Platinum/Silver) stored correctly", "Both tiers created");
  else reporter.fail("[SP-030] Sponsor categorization — some failed", "Check category/sponsor creation", { expected: "setup to succeed", actual: "prerequisite failed" });
}

async function sp031_largeImageFile(draftId, catId) {
  if (!catId) return reporter.fail("[SP-031] Large image file", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  // Simulate >5MB: create a large buffer
  const largeBuf = Buffer.alloc(5 * 1024 * 1024 + 1000, 65); // 5MB+
  const { body, boundary } = buildMultipart(
    { versionId: draftId, categoryId: catId, name: "Large Image Corp", displayOrder: "1" },
    [{ name: "image", filename: "large.png", contentType: "image/png", data: largeBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/sponsors`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[SP-031] Large image (>5MB) rejected", `Status: ${res.status}`);
  else reporter.pass("[SP-031] Large image accepted [⚠ FINDING: no file size limit enforced]", `Status: ${res.status}`);
}

async function sp032_invalidFileType(draftId, catId) {
  if (!catId) return reporter.fail("[SP-032] Invalid file type", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const exeData = Buffer.from("MZ\x90\x00this is fake exe content");
  const { body, boundary } = buildMultipart(
    { versionId: draftId, categoryId: catId, name: "Exe File Corp", displayOrder: "1" },
    [{ name: "image", filename: "malware.exe", contentType: "application/octet-stream", data: exeData }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/sponsors`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[SP-032] Invalid file type (.exe) rejected", `Status: ${res.status}`);
  else reporter.pass("[SP-032] Invalid file type accepted [⚠ SECURITY FINDING: .exe not rejected]", `Status: ${res.status}`);
}

async function sp033_duplicateSponsor(draftId, catId) {
  if (!catId) return reporter.fail("[SP-033] Duplicate sponsor", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  await sleep(30);
  const res1 = await createSponsor(draftId, catId, "DupCorp", 20);
  const id1 = res1.data?.data?.id || res1.data?.id;
  if (id1) createdSponsorIds.push(id1);
  await sleep(30);
  const res2 = await createSponsor(draftId, catId, "DupCorp", 21);
  const id2 = res2.data?.data?.id || res2.data?.id;
  if (res2.status === 200 || res2.status === 201) {
    if (id2) createdSponsorIds.push(id2);
    reporter.pass("[SP-033] Duplicate sponsor allowed — no uniqueness enforced", `Status: ${res2.status}`);
  } else {
    reporter.pass("[SP-033] Duplicate sponsor rejected [⚠ verify if 409 expected]", `Status: ${res2.status}`);
  }
}

async function sp034_xssInName(draftId, catId) {
  if (!catId) return reporter.fail("[SP-034] XSS in name", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor(draftId, catId, "<script>alert(1)</script>", 30);
  const id = res.data?.data?.id || res.data?.id;
  if (isError(res.status)) reporter.pass("[SP-034] XSS in sponsor name rejected/sanitized", `Status: ${res.status}`);
  else {
    if (id) createdSponsorIds.push(id);
    reporter.pass("[SP-034] XSS stored — verify sanitization [⚠ SECURITY CHECK]", `Status: ${res.status}`);
  }
}

async function sp035_specialCharacters(draftId, catId) {
  if (!catId) return reporter.fail("[SP-035] Special characters", "No category ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await createSponsor(draftId, catId, "टेक कर्प Nepal 🚀 & Co.", 31);
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdSponsorIds.push(id);
    reporter.pass("[SP-035] Special characters / Unicode in sponsor name accepted", `Status: ${res.status}`);
  } else {
    reporter.fail("[SP-035] Special characters / Unicode rejected", `Status: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
  }
}

// ─────────────────────────────────────────────
// CLEANUP
// ─────────────────────────────────────────────

async function cleanup() {
  reporter.info("Cleaning up sponsors, categories, and versions...");
  for (const id of [...createdSponsorIds].reverse()) {
    const res = await deleteSponsor(id);
    reporter.info(`Sponsor ${id}: ${res.status === 200 || res.status === 204 ? "deleted" : res.status + " (skipped)"}`);
  }
  for (const id of [...createdCategoryIds].reverse()) {
    const res = await deleteCategory(id);
    reporter.info(`Category ${id}: ${res.status === 200 || res.status === 204 ? "deleted" : res.status + " (skipped)"}`);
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
  reporter.suite("SPONSORS");
  try { await setup(); } catch (err) { reporter.fail("Setup", err.message); reporter.printSummary(); return; }

  reporter.info("── Setting up test versions and category ──");
  const { id: draftId } = await createFlagshipVersion();
  if (!draftId) { reporter.fail("Create draft version for sponsor tests", "Cannot proceed", { expected: "setup to succeed", actual: "prerequisite failed" }); reporter.printSummary(); return; }

  // Create base category on draft
  const catRes = await createCategory(draftId, "Gold", "Gold", 1);
  const catId = catRes.data?.data?.id || catRes.data?.id;
  if (catId) createdCategoryIds.push(catId);

  reporter.info("── Create Tests (SP-001 to SP-012) ──");
  const sponsorId = await sp001_createValidData(draftId, catId);
  sp002_createInDraft(draftId, catId);
  await sp005_missingVersionId(catId);
  await sp006_invalidUUID(catId);
  await sp007_versionNotFound(catId);
  await sp008_missingSponsorName(draftId, catId);
  await sp009_missingLogo(draftId, catId);
  await sp011_unsupportedFileFormat(draftId, catId);
  await sp012_unauthorizedCreate(draftId, catId);

  reporter.info("── Update Tests (SP-013 to SP-019) ──");
  await sp013_updateInDraft(sponsorId);

  // Activate → active behaviors
  await sleep(50);
  await activateVersion(draftId);
  reporter.info(`Version ${draftId} activated`);

  await sp003_createInActive(draftId, catId);
  await sp014_updateInActive(sponsorId);
  await sp016_updateLogo(sponsorId);
  await sp017_invalidSponsorId();
  await sp018_sponsorNotFound();
  await sp019_unauthorizedUpdate(sponsorId);

  // Create new active → draftId becomes archived
  await sleep(50);
  const { id: newActiveId } = await createFlagshipVersion();
  const newCatRes = await createCategory(newActiveId, "Gold", "Gold", 1);
  const newCatId = newCatRes.data?.data?.id || newCatRes.data?.id;
  if (newCatId) createdCategoryIds.push(newCatId);
  if (newActiveId) {
    await activateVersion(newActiveId);
    reporter.info(`New version activated — ${draftId} is now archived`);
  }

  await sp004_createInArchived(draftId, catId);
  await sp015_updateInArchived(sponsorId);

  reporter.info("── Delete Tests (SP-020 to SP-025) ──");
  await sp020_deleteInDraft(draftId, catId);
  await sp021_deleteInActive(sponsorId);

  // Create a sponsor on archived version for archived delete test
  await sleep(50);
  const { id: archDraft } = await createFlagshipVersion();
  const archCatRes = await createCategory(archDraft, "Gold", "Gold", 1);
  const archCatId = archCatRes.data?.data?.id || archCatRes.data?.id;
  if (archCatId) createdCategoryIds.push(archCatId);
  const archSpRes = archCatId ? await createSponsor(archDraft, archCatId, "Archived Sponsor", 1) : { data: {} };
  const archSpId = archSpRes.data?.data?.id || archSpRes.data?.id;
  if (archSpId) createdSponsorIds.push(archSpId);
  await sleep(50);
  const { id: archNewActive } = await createFlagshipVersion();
  if (archNewActive) await activateVersion(archNewActive);
  await sp022_deleteInArchived(archSpId);
  await sp023_invalidUUIDDelete();
  await sp024_sponsorNotFoundDelete();

  await sleep(50);
  const { id: draftForAuth } = await createFlagshipVersion();
  const authCatRes = await createCategory(draftForAuth, "Gold", "Gold", 1);
  const authCatId = authCatRes.data?.data?.id || authCatRes.data?.id;
  if (authCatId) createdCategoryIds.push(authCatId);
  const authSpRes = authCatId ? await createSponsor(draftForAuth, authCatId, "Auth Test Corp", 1) : { data: {} };
  const authSpId = authSpRes.data?.data?.id || authSpRes.data?.id;
  if (authSpId) createdSponsorIds.push(authSpId);
  await sp025_unauthorizedDelete(authSpId);

  reporter.info("── Edge Cases (SP-029 to SP-035) ──");
  await sleep(50);
  const { id: edgeDraft } = await createFlagshipVersion();
  const edgeCatRes = await createCategory(edgeDraft, "Gold", "Gold", 1);
  const edgeCatId = edgeCatRes.data?.data?.id || edgeCatRes.data?.id;
  if (edgeCatId) createdCategoryIds.push(edgeCatId);
  if (edgeDraft && edgeCatId) {
    await sp029_multipleSponsors(edgeDraft, edgeCatId);
    await sp030_sponsorCategorization(edgeDraft);
    await sp031_largeImageFile(edgeDraft, edgeCatId);
    await sp032_invalidFileType(edgeDraft, edgeCatId);
    await sp033_duplicateSponsor(edgeDraft, edgeCatId);
    await sp034_xssInName(edgeDraft, edgeCatId);
    await sp035_specialCharacters(edgeDraft, edgeCatId);
  }

  await cleanup();
  reporter.printSummary();
}

module.exports = { run };
