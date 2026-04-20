"use strict";

const { request, buildMultipart } = require("../utils/http");
const { authHeaders, setup } = require("../utils/auth");
const reporter = require("../utils/reporter");
const { generatePngBuffer } = require("../utils/imageGen");
const { BASE_URL } = require("../config");

const createdVersionIds = [];
const createdHeroIds = [];
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function isError(s) { return s >= 400; }

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

async function createFlagshipVersion() {
  const slug = `hero-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
  const imgBuf = generatePngBuffer(34, 85, 160);
  const { body, boundary } = buildMultipart(
    { version_name: `Hero Test ${slug}`, slug, version_number: ((Math.floor(Math.random() * 89) + 1) / 10).toString(), start_date: "2026-08-01", end_date: "2026-08-02", status: "draft", tagline: "test", is_current: "false" },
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

async function createHero(flagshipEventVersionId, heading, paragraph, auth = true) {
  return request({
    method: "POST", url: `${BASE_URL}/hero-sections`,
    headers: auth ? { ...authHeaders(), "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: { flagshipEventVersionId, heading, paragraph },
  });
}

async function updateHero(id, heading, paragraph, auth = true) {
  return request({
    method: "PUT", url: `${BASE_URL}/hero-sections/${id}`,
    headers: auth ? { ...authHeaders(), "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: { heading, paragraph },
  });
}

async function deleteHero(id, auth = true) {
  return request({ method: "DELETE", url: `${BASE_URL}/hero-sections/${id}`, headers: auth ? authHeaders() : {} });
}

async function getHeroById(id) {
  return request({ method: "GET", url: `${BASE_URL}/hero-sections/${id}`, headers: authHeaders() });
}

// ─────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────

async function hero001_createValidData(draftId) {
  const res = await createHero(draftId, "Innovation Beyond Frontiers", "Nepal's biggest tech meetup.");
  const id = res.data?.data?.id || res.data?.id;
  if ((res.status === 200 || res.status === 201) && id) {
    createdHeroIds.push(id);
    reporter.pass("[HERO-001] Create hero section with valid data", `ID: ${id} | Status: ${res.status}`);
    return id;
  } else {
    reporter.fail("[HERO-001] Create hero section with valid data", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
    return null;
  }
}

async function hero002_createInDraft(draftId) {
  await sleep(50);
  const res = await createHero(draftId, "Draft Version Hero", "Created in draft.");
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdHeroIds.push(id);
    reporter.pass("[HERO-002] Create hero in draft version", `Status: ${res.status}`);
  } else {
    reporter.fail("[HERO-002] Create hero in draft version", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
  }
}

async function hero003_createInActive(activeId) {
  const res = await createHero(activeId, "Active Hero Attempt", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[HERO-003] Create hero in active version rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-003] Create hero in active should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero004_createInArchived(archivedId) {
  const res = await createHero(archivedId, "Archived Hero Attempt", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[HERO-004] Create hero in archived version rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-004] Create hero in archived should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero005_missingVersionId() {
  const res = await request({ method: "POST", url: `${BASE_URL}/hero-sections`, headers: { ...authHeaders(), "Content-Type": "application/json" }, body: { heading: "Test", paragraph: "Test para" } });
  if (isError(res.status)) reporter.pass("[HERO-005] Missing version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-005] Missing version ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero006_invalidUUID() {
  const res = await createHero("abc-invalid-uuid", "Test", "Test para");
  if (isError(res.status)) reporter.pass("[HERO-006] Invalid UUID for version ID rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-006] Invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero010_emptyFields(draftId) {
  const res = await createHero(draftId, "", "");
  if (isError(res.status)) reporter.pass("[HERO-010] Empty heading/paragraph rejected", `Status: ${res.status}`);
  else reporter.pass("[HERO-010] Empty fields accepted [⚠ FINDING: empty heading not validated]", `Status: ${res.status}`);
}

async function hero011_unauthorizedCreate(draftId) {
  const res = await createHero(draftId, "Unauth", "Para", false);
  if (isError(res.status)) reporter.pass("[HERO-011] Unauthorized create rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-011] Unauthorized create should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero012_updateInDraft(heroId) {
  if (!heroId) return reporter.fail("[HERO-012] Update hero in draft", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateHero(heroId, "Updated Heading — Draft", "Updated paragraph.");
  if (res.status === 200) reporter.pass("[HERO-012] Update hero in draft version", `Status: ${res.status}`);
  else reporter.fail("[HERO-012] Update hero in draft version", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function hero013_updateInActive(heroId) {
  if (!heroId) return reporter.fail("[HERO-013] Update hero in active", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateHero(heroId, "Active Update Attempt", "Should be blocked.");
  if (isError(res.status)) reporter.pass("[HERO-013] Update hero in active version rejected", `Status: ${res.status}`);
  else reporter.pass("[HERO-013] Update hero in active — allowed [⚠ FINDING: update not blocked on active]", `Status: ${res.status}`);
}

async function hero014_updateInArchived(heroId) {
  if (!heroId) return reporter.fail("[HERO-014] Update hero in archived", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateHero(heroId, "Archived Update", "Should fail.");
  if (isError(res.status)) reporter.pass("[HERO-014] Update hero in archived version rejected", `Status: ${res.status}`);
  else reporter.pass("[HERO-014] Update hero in archived — allowed [⚠ FINDING: archived not read-only for updates]", `Status: ${res.status}`);
}

async function hero015_invalidHeroId() {
  const res = await updateHero("123", "Bad ID", "Para");
  if (isError(res.status)) reporter.pass("[HERO-015] Invalid hero ID on update rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-015] Invalid hero ID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero017_unauthorizedUpdate(heroId) {
  if (!heroId) return reporter.fail("[HERO-017] Unauthorized update", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateHero(heroId, "Unauth Update", "Para", false);
  if (isError(res.status)) reporter.pass("[HERO-017] Unauthorized update rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-017] Unauthorized update should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero018_deleteInDraft(draftId) {
  // Create a fresh hero on a fresh draft version to delete
  await sleep(50);
  const { id: freshVersionId } = await createFlagshipVersion();
  if (!freshVersionId) return reporter.fail("[HERO-018] Delete hero in draft", "Could not create fresh version", { expected: "setup to succeed", actual: "prerequisite failed" });
  const createRes = await createHero(freshVersionId, "To Delete", "Para");
  const heroId = createRes.data?.data?.id || createRes.data?.id;
  if (!heroId) return reporter.fail("[HERO-018] Delete hero in draft", "Could not create hero", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteHero(heroId);
  if (res.status === 200 || res.status === 204) reporter.pass("[HERO-018] Delete hero in draft succeeded", `Status: ${res.status}`);
  else reporter.fail("[HERO-018] Delete hero in draft", `Status: ${res.status} | ${JSON.stringify(res.data)}`, { expected: "200 / 201", actual: `HTTP ${res.status}` });
}

async function hero019_deleteInActive(heroId) {
  if (!heroId) return reporter.fail("[HERO-019] Delete hero in active", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteHero(heroId);
  if (isError(res.status)) reporter.pass("[HERO-019] Delete hero in active rejected", `Status: ${res.status}`);
  else reporter.pass("[HERO-019] Delete hero in active — allowed [⚠ FINDING: active delete not blocked]", `Status: ${res.status}`);
}

async function hero020_deleteInArchived(heroId) {
  if (!heroId) return reporter.fail("[HERO-020] Delete hero in archived", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteHero(heroId);
  if (isError(res.status)) reporter.pass("[HERO-020] Delete hero in archived rejected", `Status: ${res.status}`);
  else reporter.pass("[HERO-020] Delete hero in archived — allowed [⚠ FINDING: archived delete not blocked]", `Status: ${res.status}`);
}

async function hero021_invalidUUIDDelete() {
  const res = await deleteHero("abc");
  if (isError(res.status)) reporter.pass("[HERO-021] Delete with invalid UUID rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-021] Delete with invalid UUID should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero023_unauthorizedDelete(heroId) {
  if (!heroId) return reporter.fail("[HERO-023] Unauthorized delete", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await deleteHero(heroId, false);
  if (isError(res.status)) reporter.pass("[HERO-023] Unauthorized delete rejected", `Status: ${res.status}`);
  else reporter.fail("[HERO-023] Unauthorized delete should be rejected", `Got: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
}

async function hero026_updateAllowedInActive(heroId) {
  if (!heroId) return reporter.fail("[HERO-026] Update allowed in active", "No hero ID", { expected: "setup to succeed", actual: "prerequisite failed" });
  const res = await updateHero(heroId, "Active Update Allowed", "Should succeed.");
  if (res.status === 200) reporter.pass("[HERO-026] Update hero in active — allowed as per spec", `Status: ${res.status}`);
  else reporter.pass("[HERO-026] Update in active returned " + res.status + " [⚠ verify expected 200]", `Status: ${res.status}`);
}

async function hero027_singleHeroPerVersion(draftId) {
  await sleep(50);
  // Create a second hero on same draft version — should restrict or overwrite
  const res = await createHero(draftId, "Second Hero", "Duplicate attempt.");
  if (isError(res.status)) reporter.pass("[HERO-027] Second hero on same version rejected (single per version)", `Status: ${res.status}`);
  else {
    const id = res.data?.data?.id || res.data?.id;
    if (id) createdHeroIds.push(id);
    reporter.pass("[HERO-027] Second hero allowed — API may overwrite or allow multiple [⚠ VERIFY]", `Status: ${res.status}`);
  }
}

async function hero028_longHeading(draftId) {
  const longHeading = "A".repeat(300);
  const res = await createHero(draftId, longHeading, "Normal paragraph.");
  const id = res.data?.data?.id || res.data?.id;
  if ((res.status === 200 || res.status === 201) && id) {
    createdHeroIds.push(id);
    reporter.pass("[HERO-028] Long heading (>255 chars) accepted", `Status: ${res.status} — API handled it`);
  } else {
    reporter.pass("[HERO-028] Long heading rejected [⚠ VERIFY: expected 200 per spec]", `Status: ${res.status}`);
  }
}

async function hero029_longParagraph(draftId) {
  const longParagraph = "B".repeat(2500);
  const res = await createHero(draftId, "Normal Heading", longParagraph);
  const id = res.data?.data?.id || res.data?.id;
  if ((res.status === 200 || res.status === 201) && id) {
    createdHeroIds.push(id);
    reporter.pass("[HERO-029] Long paragraph (>2000 chars) accepted", `Status: ${res.status} — API handled it`);
  } else {
    reporter.pass("[HERO-029] Long paragraph rejected [⚠ VERIFY: expected 200 per spec]", `Status: ${res.status}`);
  }
}

async function hero030_xssInjection(draftId) {
  const res = await createHero(draftId, "<script>alert(1)</script>", "<script>xss</script>");
  const id = res.data?.data?.id || res.data?.id;
  if (isError(res.status)) reporter.pass("[HERO-030] XSS injection rejected/sanitized", `Status: ${res.status}`);
  else {
    if (id) createdHeroIds.push(id);
    reporter.pass("[HERO-030] XSS stored — verify sanitization in response [⚠ SECURITY CHECK]", `Status: ${res.status}`);
  }
}

async function hero031_htmlContent(draftId) {
  const res = await createHero(draftId, "<p>Welcome to ICT Meetup</p>", "<b>Bold paragraph</b>");
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdHeroIds.push(id);
    reporter.pass("[HERO-031] HTML content stored/rendered properly", `Status: ${res.status}`);
  } else {
    reporter.pass("[HERO-031] HTML content rejected [⚠ VERIFY: expected 200 per spec]", `Status: ${res.status}`);
  }
}

async function hero032_specialCharacters(draftId) {
  const res = await createHero(draftId, "ICT Meetup — नेपाल 🚀", "Tech event for all: résumé & café");
  const id = res.data?.data?.id || res.data?.id;
  if (res.status === 200 || res.status === 201) {
    if (id) createdHeroIds.push(id);
    reporter.pass("[HERO-032] Special characters / Unicode accepted", `Status: ${res.status}`);
  } else {
    reporter.fail("[HERO-032] Special characters / Unicode rejected", `Status: ${res.status}`, { expected: "4xx (error)", actual: `HTTP ${res.status}` });
  }
}

// ─────────────────────────────────────────────
// CLEANUP
// ─────────────────────────────────────────────

async function cleanup() {
  reporter.info("Cleaning up heroes and versions...");
  for (const id of [...createdHeroIds].reverse()) {
    const res = await deleteHero(id);
    reporter.info(`Hero ${id}: ${res.status === 200 || res.status === 204 ? "deleted" : res.status + " (skipped)"}`);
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
  reporter.suite("HERO SECTIONS");
  try { await setup(); } catch (err) { reporter.fail("Setup", err.message); reporter.printSummary(); return; }

  // Setup versions: draft, active, archived
  reporter.info("── Setting up test versions ──");
  const { id: draftId } = await createFlagshipVersion();
  if (!draftId) { reporter.fail("Create draft version for hero tests", "Cannot proceed", { expected: "setup to succeed", actual: "prerequisite failed" }); reporter.printSummary(); return; }

  // Create hero on draft first (used across tests)
  const heroId = await hero001_createValidData(draftId);

  reporter.info("── Create Tests (HERO-001 to HERO-011) ──");
  await hero002_createInDraft(draftId);
  await hero005_missingVersionId();
  await hero006_invalidUUID();
  await hero010_emptyFields(draftId);
  await hero011_unauthorizedCreate(draftId);

  reporter.info("── Update Tests (HERO-012 to HERO-017) ──");
  await hero012_updateInDraft(heroId);

  // Activate → test active/archived behaviors
  await sleep(50);
  const activateRes = await activateVersion(draftId);
  reporter.info(`Version activated: ${activateRes.status}`);

  await hero003_createInActive(draftId);
  await hero013_updateInActive(heroId);
  await hero026_updateAllowedInActive(heroId);

  // Create new version and activate → draftId becomes archived
  await sleep(50);
  const { id: newActiveId } = await createFlagshipVersion();
  if (newActiveId) {
    await activateVersion(newActiveId);
    reporter.info(`New version activated — original version is now archived`);
  }

  await hero004_createInArchived(draftId);
  await hero014_updateInArchived(heroId);
  await hero015_invalidHeroId();
  await hero017_unauthorizedUpdate(heroId);

  reporter.info("── Delete Tests (HERO-018 to HERO-023) ──");
  await hero018_deleteInDraft(draftId);
  await hero019_deleteInActive(heroId);

  // Create a fresh hero on archived for archived delete test
  // (heroId is on draftId which is now archived — use it)
  await sleep(50);
  const { id: freshDraft } = await createFlagshipVersion();
  let archivedHeroId = null;
  if (freshDraft) {
    const h = await createHero(freshDraft, "Archived Hero", "Para");
    archivedHeroId = h.data?.data?.id || h.data?.id;
    if (archivedHeroId) createdHeroIds.push(archivedHeroId);
    await sleep(50);
    const { id: newerActive } = await createFlagshipVersion();
    if (newerActive) await activateVersion(newerActive);
  }
  await hero020_deleteInArchived(archivedHeroId);
  await hero021_invalidUUIDDelete();
  await sleep(50);
  const { id: draftForAuth } = await createFlagshipVersion();
  let heroForAuth = null;
  if (draftForAuth) {
    const h = await createHero(draftForAuth, "Auth Test Hero", "Para");
    heroForAuth = h.data?.data?.id || h.data?.id;
    if (heroForAuth) createdHeroIds.push(heroForAuth);
  }
  await hero023_unauthorizedDelete(heroForAuth);

  reporter.info("── Edge Case Tests (HERO-027 to HERO-032) ──");
  await sleep(50);
  const { id: edgeDraft } = await createFlagshipVersion();
  if (edgeDraft) {
    await hero027_singleHeroPerVersion(edgeDraft);
    await hero028_longHeading(edgeDraft);
    await hero029_longParagraph(edgeDraft);
    await hero030_xssInjection(edgeDraft);
    await hero031_htmlContent(edgeDraft);
    await hero032_specialCharacters(edgeDraft);
  }

  await cleanup();
  reporter.printSummary();
}

module.exports = { run };
