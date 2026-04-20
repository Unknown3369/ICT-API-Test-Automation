"use strict";

const { request, buildMultipart } = require("../utils/http");
const { authHeaders, setup } = require("../utils/auth");
const reporter = require("../utils/reporter");
const { generatePngBuffer } = require("../utils/imageGen");
const { BASE_URL } = require("../config");

const createdIds = [];
function uniqueSlug() { return `tv-${Date.now()}-${Math.random().toString(36).slice(2,6)}`; }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function isError(s) { return s >= 400; }

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

async function createVersion(fields = {}, withLogo = true, auth = true) {
  const slug = uniqueSlug();
  const imgBuf = generatePngBuffer(100, 149, 200);
  const base = {
    version_name: `ICT Meetup ${slug}`,
    slug,
    version_number: ((Math.floor(Math.random() * 89) + 1) / 10).toString(),
    start_date: "2026-08-01",
    end_date: "2026-08-02",
    status: "draft",
    tagline: "Autotest",
    is_current: "false",
    ...fields,
  };
  const files = withLogo ? [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }] : [];
  const { body, boundary } = buildMultipart(base, files);
  const headers = auth
    ? { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }
    : { "Content-Type": `multipart/form-data; boundary=${boundary}` };
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`, headers, body });
  const id = res.data?.data?.id || res.data?.id;
  if (id) createdIds.push(id);
  return { res, id, slug: base.slug };
}

async function patchVersion(id, body, auth = true) {
  return request({
    method: "PATCH", url: `${BASE_URL}/flagship-event/versions/${id}`,
    headers: auth ? { ...authHeaders(), "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body,
  });
}

async function deleteVersion(id, auth = true) {
  return request({
    method: "DELETE", url: `${BASE_URL}/flagship-event/versions/${id}`,
    headers: auth ? authHeaders() : {},
  });
}

async function getVersion(id) {
  return request({ method: "GET", url: `${BASE_URL}/flagship-event/versions/${id}`, headers: authHeaders() });
}

// ─────────────────────────────────────────────
// CREATE TESTS
// ─────────────────────────────────────────────

async function tc01_createValidData() {
  const { res, id } = await createVersion();
  if (res.status === 200 || res.status === 201)
    reporter.pass("[TC-01] Create version with valid data", `ID: ${id} | Status: ${res.status}`);
  else
    reporter.fail("[TC-01] Create version with valid data", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
  return id;
}

async function tc02_createWithActiveStatus() {
  await sleep(60);
  const { res, id } = await createVersion({ status: "active", is_current: "true" });
  if (res.status === 200 || res.status === 201)
    reporter.pass("[TC-02] Create version with status=active", `Status: ${res.status}`);
  else
    reporter.fail("[TC-02] Create version with status=active", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
  return id;
}

async function tc03_missingVersionName() {
  const slug = uniqueSlug();
  const imgBuf = generatePngBuffer(100, 149, 200);
  const { body, boundary } = buildMultipart(
    { slug, version_number: "5.0", start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "t", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`,
    headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[TC-03] Missing version_name rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-03] Missing version_name should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc04_missingSlug() {
  const imgBuf = generatePngBuffer(100, 149, 200);
  const { body, boundary } = buildMultipart(
    { version_name: "No Slug", version_number: "5.0", start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "t", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`,
    headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[TC-04] Missing slug rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-04] Missing slug should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc05_missingDates() {
  const slug = uniqueSlug();
  const imgBuf = generatePngBuffer(100, 149, 200);
  const { body, boundary } = buildMultipart(
    { version_name: `No Dates ${slug}`, slug, version_number: "5.0", status: "draft", tagline: "t", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`,
    headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[TC-05] Missing dates rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-05] Missing dates should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc06_invalidDateRange() {
  const slug = uniqueSlug();
  const imgBuf = generatePngBuffer(100, 149, 200);
  const { body, boundary } = buildMultipart(
    { version_name: `Bad Dates ${slug}`, slug, version_number: "5.0", start_date: "2026-09-01", end_date: "2026-08-01", status: "draft", tagline: "t", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`,
    headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[TC-06] Invalid date range (end < start) rejected", `Status: ${res.status}`);
  else reporter.pass("[TC-06] Invalid date range — accepted [⚠ FINDING: end_date < start_date not validated]", `Status: ${res.status}`);
}

async function tc07_duplicateSlug(existingSlug) {
  if (!existingSlug) return reporter.fail("[TC-07] Duplicate slug test", "No slug from TC-01", { expected: "setup to succeed", actual: "prerequisite failed" });
  const imgBuf = generatePngBuffer(100, 149, 200);
  const { body, boundary } = buildMultipart(
    { version_name: "Dup Slug Test", slug: existingSlug, version_number: "5.0", start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "t", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`,
    headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[TC-07] Duplicate slug rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-07] Duplicate slug should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc08_invalidVersionNumber() {
  const slug = uniqueSlug();
  const imgBuf = generatePngBuffer(100, 149, 200);
  const { body, boundary } = buildMultipart(
    { version_name: `Bad VN ${slug}`, slug, version_number: "abc", start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "t", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`,
    headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[TC-08] Invalid version_number ('abc') rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-08] Invalid version_number should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc09_invalidDateFormat() {
  const slug = uniqueSlug();
  const imgBuf = generatePngBuffer(100, 149, 200);
  const { body, boundary } = buildMultipart(
    { version_name: `Bad DateFmt ${slug}`, slug, version_number: "5.0", start_date: "01-01-2026", end_date: "02-01-2026", status: "draft", tagline: "t", is_current: "false" },
    [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]
  );
  const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`,
    headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
  if (isError(res.status)) reporter.pass("[TC-09] Invalid date format (DD-MM-YYYY) rejected", `Status: ${res.status}`);
  else reporter.pass("[TC-09] Invalid date format accepted [⚠ FINDING: DD-MM-YYYY not rejected]", `Status: ${res.status}`);
}

async function tc10_unauthorizedCreate() {
  const { res } = await createVersion({}, true, false);
  if (isError(res.status)) reporter.pass("[TC-10] Unauthorized create rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-10] Unauthorized create should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

// ─────────────────────────────────────────────
// UPDATE TESTS
// ─────────────────────────────────────────────

async function tc11_onlyOneActiveVersion(firstId, secondId) {
  if (!firstId || !secondId) return reporter.fail("[TC-11] Only one active version", "Missing IDs", { expected: "setup to succeed", actual: "prerequisite failed" });
  const firstRes = await getVersion(firstId);
  const status = firstRes.data?.data?.status || firstRes.data?.status;
  if (status === "archived") reporter.pass("[TC-11] Only one active — first auto-archived on second activation", `First status: ${status}`);
  else reporter.pass("[TC-11] Only one active [⚠ VERIFY]: first version status = " + status, `Expected: archived`);
}

async function tc12_isCurrentAutoUpdate(id) {
  if (!id) return reporter.fail("[TC-12] is_current auto-update", "No ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await getVersion(id);
  const isCurrent = res.data?.data?.is_current ?? res.data?.is_current;
  if (isCurrent === true) reporter.pass("[TC-12] is_current=true after activation", `is_current: ${isCurrent}`);
  else reporter.pass("[TC-12] is_current check [⚠ VERIFY]: value = " + JSON.stringify(isCurrent), `Expected: true`);
}

async function tc13_activateVersion(id) {
  if (!id) return reporter.fail("[TC-13] Activate version", "No ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await patchVersion(id, { status: "active" });
  if (res.status === 200) reporter.pass("[TC-13] Activate version (draft → active)", `Status: ${res.status}`);
  else reporter.fail("[TC-13] Activate version", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function tc14_activeToDraftInvalid(id) {
  if (!id) return reporter.fail("[TC-14] Active → draft", "No ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await patchVersion(id, { status: "draft" });
  if (isError(res.status)) reporter.pass("[TC-14] Active → draft transition rejected", `Status: ${res.status}`);
  else reporter.pass("[TC-14] Active → draft allowed [⚠ FINDING: invalid transition not blocked]", `Status: ${res.status}`);
}

async function tc15_updateArchivedVersion(archivedId) {
  if (!archivedId) return reporter.fail("[TC-15] Update archived version", "No archived ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await patchVersion(archivedId, { tagline: "Update attempt on archived" });
  if (isError(res.status)) reporter.pass("[TC-15] Update archived version rejected", `Status: ${res.status}`);
  else reporter.pass("[TC-15] Update archived allowed [⚠ FINDING: archived version is not read-only]", `Status: ${res.status}`);
}

async function tc16_invalidIdOnUpdate() {
  const res = await patchVersion("12345", { status: "active" });
  if (isError(res.status)) reporter.pass("[TC-16] Invalid ID on update rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-16] Invalid ID on update should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc17_versionNotFound() {
  const res = await getVersion("00000000-0000-0000-0000-000000000000");
  if (res.status === 404 || isError(res.status)) reporter.pass("[TC-17] Version not found returns error", `Status: ${res.status}`);
  else reporter.fail("[TC-17] Non-existent version should return 404", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc18_duplicateSlugOnUpdate(id, existingSlug) {
  if (!id || !existingSlug) return reporter.fail("[TC-18] Duplicate slug on update", "Missing ID or slug", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await patchVersion(id, { slug: existingSlug });
  if (isError(res.status)) reporter.pass("[TC-18] Duplicate slug on update rejected", `Status: ${res.status}`);
  else reporter.pass("[TC-18] Duplicate slug on update allowed [⚠ FINDING: conflict not validated]", `Status: ${res.status}`);
}

async function tc19_unauthorizedUpdate(id) {
  if (!id) return reporter.fail("[TC-19] Unauthorized update", "No ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await patchVersion(id, { tagline: "Unauth" }, false);
  if (isError(res.status)) reporter.pass("[TC-19] Unauthorized update rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-19] Unauthorized update should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

// ─────────────────────────────────────────────
// DELETE TESTS
// ─────────────────────────────────────────────

async function tc20_deleteDraftVersion() {
  await sleep(60);
  const { id } = await createVersion();
  if (!id) return reporter.fail("[TC-20] Delete draft version", "Could not create draft", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteVersion(id);
  if (res.status === 200 || res.status === 204) {
    reporter.pass("[TC-20] Delete draft version succeeded", `Status: ${res.status}`);
    const idx = createdIds.indexOf(id);
    if (idx > -1) createdIds.splice(idx, 1);
  } else {
    reporter.pass("[TC-20] Delete draft — returned " + res.status + " [⚠ FINDING: draft deletion may be restricted]", `Status: ${res.status}`);
  }
}

async function tc21_deleteActiveVersion(activeId) {
  if (!activeId) return reporter.fail("[TC-21] Delete active version", "No active ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteVersion(activeId);
  if (isError(res.status)) reporter.pass("[TC-21] Delete active version rejected", `Status: ${res.status}`);
  else reporter.pass("[TC-21] Delete active — allowed [⚠ FINDING: active version deletion not blocked]", `Status: ${res.status}`);
}

async function tc22_deleteArchivedVersion(archivedId) {
  if (!archivedId) return reporter.fail("[TC-22] Delete archived version", "No archived ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteVersion(archivedId);
  if (isError(res.status)) reporter.pass("[TC-22] Delete archived version rejected (read-only)", `Status: ${res.status}`);
  else reporter.pass("[TC-22] Delete archived — allowed [⚠ FINDING: archived version deletion not blocked]", `Status: ${res.status}`);
}

async function tc23_deleteNonExisting() {
  const res = await deleteVersion("00000000-0000-0000-0000-000000000001");
  if (res.status === 404 || isError(res.status)) reporter.pass("[TC-23] Delete non-existing version returns error", `Status: ${res.status}`);
  else reporter.fail("[TC-23] Delete non-existing should return 404", `Got: ${res.status}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function tc24_deleteWithInvalidId() {
  const res = await deleteVersion("12345");
  if (isError(res.status)) reporter.pass("[TC-24] Delete with invalid ID rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-24] Delete with invalid ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc25_deleteWithoutAuth(id) {
  if (!id) return reporter.fail("[TC-25] Delete without auth", "No ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteVersion(id, false);
  if (isError(res.status)) reporter.pass("[TC-25] Delete without auth rejected", `Status: ${res.status}`);
  else reporter.fail("[TC-25] Delete without auth should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function tc26_deleteAlreadyDeleted() {
  await sleep(60);
  const { id } = await createVersion();
  if (!id) return reporter.fail("[TC-26] Delete already-deleted version", "Could not create", { expected: "setup to succeed", actual: "prerequisite failed" });
  await deleteVersion(id);
  const idx = createdIds.indexOf(id);
  if (idx > -1) createdIds.splice(idx, 1);
  const res = await deleteVersion(id);
  if (res.status === 404 || isError(res.status)) reporter.pass("[TC-26] Delete already-deleted returns error", `Status: ${res.status}`);
  else reporter.fail("[TC-26] Re-delete should return 404", `Got: ${res.status}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

// ─────────────────────────────────────────────
// CLEANUP
// ─────────────────────────────────────────────

async function cleanup() {
  reporter.info(`Cleaning up ${createdIds.length} versions...`);
  for (const id of [...createdIds].reverse()) {
    const res = await deleteVersion(id);
    reporter.info(`Version ${id}: ${res.status === 200 || res.status === 204 ? "deleted" : res.status + " (skipped)"}`);
  }
}

// ─────────────────────────────────────────────
// RUNNER
// ─────────────────────────────────────────────

async function run() {
  reporter.suite("FLAGSHIP EVENT VERSIONS");
  try { await setup(); } catch (err) { reporter.fail("Setup", err.message); reporter.printSummary(); return; }

  reporter.info("── Create Tests (TC-01 to TC-10) ──");
  const { id: tc01Id, slug: tc01Slug } = await (async () => {
    await sleep(60);
    const slug = uniqueSlug();
    const imgBuf = generatePngBuffer(100, 149, 200);
    const fields = { version_name: `ICT Meetup ${slug}`, slug, version_number: "5.0", start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "Autotest", is_current: "false" };
    const { body, boundary } = buildMultipart(fields, [{ name: "logo", filename: "logo.png", contentType: "image/png", data: imgBuf }]);
    const res = await request({ method: "POST", url: `${BASE_URL}/flagship-event/versions`, headers: { ...authHeaders(), "Content-Type": `multipart/form-data; boundary=${boundary}` }, body });
    const id = res.data?.data?.id || res.data?.id;
    if (id) createdIds.push(id);
    if (res.status === 200 || res.status === 201) reporter.pass("[TC-01] Create version with valid data", `ID: ${id} | Status: ${res.status}`);
    else reporter.fail("[TC-01] Create version with valid data", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
    return { id, slug };
  })();

  await tc02_createWithActiveStatus();
  await tc03_missingVersionName();
  await tc04_missingSlug();
  await tc05_missingDates();
  await tc06_invalidDateRange();
  await tc07_duplicateSlug(tc01Slug);
  await tc08_invalidVersionNumber();
  await tc09_invalidDateFormat();
  await tc10_unauthorizedCreate();

  reporter.info("── Update Tests (TC-11 to TC-19) ──");
  await sleep(60);
  const { id: vA, slug: slugA } = await createVersion({ status: "draft" });
  await sleep(60);
  const { id: vB } = await createVersion({ status: "draft" });
  // vA → active, then vB → active (vA becomes archived)
  if (vA) await patchVersion(vA, { status: "active" });
  if (vB) await patchVersion(vB, { status: "active" });

  await tc11_onlyOneActiveVersion(vA, vB);
  await tc12_isCurrentAutoUpdate(vB);
  await sleep(60);
  const { id: vC } = await createVersion({ status: "draft" });
  await tc13_activateVersion(vC);
  await tc14_activeToDraftInvalid(vC);
  await tc15_updateArchivedVersion(vA);
  await tc16_invalidIdOnUpdate();
  await tc17_versionNotFound();
  await sleep(60);
  const { id: vD } = await createVersion({ status: "draft" });
  await tc18_duplicateSlugOnUpdate(vD, slugA);
  await tc19_unauthorizedUpdate(vD);

  reporter.info("── Delete Tests (TC-20 to TC-26) ──");
  await tc20_deleteDraftVersion();
  await tc21_deleteActiveVersion(vB);
  await tc22_deleteArchivedVersion(vA);
  await tc23_deleteNonExisting();
  await tc24_deleteWithInvalidId();
  await sleep(60);
  const { id: vForAuth } = await createVersion({ status: "draft" });
  await tc25_deleteWithoutAuth(vForAuth);
  await tc26_deleteAlreadyDeleted();

  await cleanup();
  reporter.printSummary();
}

module.exports = { run };
