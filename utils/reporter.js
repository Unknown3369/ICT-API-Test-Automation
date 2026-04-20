"use strict";

const results = [];

const COLORS = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  white: "\x1b[37m",
  magenta: "\x1b[35m",
};

const c = (color, text) => `${COLORS[color]}${text}${COLORS.reset}`;

let currentSuite = "";

function suite(name) {
  currentSuite = name;
  console.log(`\n${c("bold", c("cyan", `◆ ${name}`))}`);
  console.log(c("gray", "─".repeat(60)));
}

/**
 * @param {string} testName
 * @param {string} [detail]
 */
function pass(testName, detail = "") {
  const entry = { suite: currentSuite, test: testName, status: "PASS", detail };
  results.push(entry);
  const detailStr = detail ? c("gray", `  → ${detail}`) : "";
  console.log(`  ${c("green", "✔")} ${testName}${detailStr}`);
}

/**
 * @param {string} testName
 * @param {string} reason        - human readable reason
 * @param {object} [meta]        - { expected, actual } — both are strings/numbers
 */
function fail(testName, reason = "", meta = {}) {
  const entry = { suite: currentSuite, test: testName, status: "FAIL", reason, meta };
  results.push(entry);
  console.log(`  ${c("red", "✘")} ${c("bold", testName)}`);
  if (reason) console.log(`    ${c("red", `↳ ${reason}`)}`);
  if (meta.expected !== undefined || meta.actual !== undefined) {
    console.log(`    ${c("gray", `Expected: ${c("green", String(meta.expected))}  |  Actual: ${c("red", String(meta.actual))}`)}` );
  }
}

function info(msg) {
  console.log(`  ${c("yellow", "ℹ")} ${c("gray", msg)}`);
}

/**
 * Print per-suite summary (called at end of each suite's run())
 */
function printSummary() {
  // Only count results added in this suite run
  const suiteResults = results.filter((r) => r.suite === currentSuite);
  const allPassed   = results.filter((r) => r.status === "PASS");
  const allFailed   = results.filter((r) => r.status === "FAIL");
  const total       = results.length;
  const passRate    = total > 0 ? ((allPassed.length / total) * 100).toFixed(1) : "0.0";
  const failRate    = total > 0 ? ((allFailed.length / total) * 100).toFixed(1) : "0.0";

  console.log("\n" + "═".repeat(60));
  console.log(c("bold", c("white", "  TEST SUMMARY")));
  console.log("═".repeat(60));
  console.log(`  Total Tests  : ${c("bold", total)}`);
  console.log(`  ${c("green", "Passed")}       : ${c("bold", c("green", allPassed.length))}  (${passRate}%)`);
  console.log(`  ${c("red", "Failed")}       : ${c("bold", c("red", allFailed.length))}  (${failRate}%)`);

  if (allFailed.length > 0) {
    console.log("\n" + "─".repeat(60));
    console.log(c("bold", c("red", "  FAILED TEST DETAILS:")));
    console.log("─".repeat(60));

    // Group by suite
    const bySuite = {};
    allFailed.forEach((f) => {
      if (!bySuite[f.suite]) bySuite[f.suite] = [];
      bySuite[f.suite].push(f);
    });

    Object.entries(bySuite).forEach(([suiteName, failures]) => {
      console.log(`\n  ${c("bold", c("cyan", suiteName))} —`);
      failures.forEach((f, i) => {
        console.log(`    ${c("red", `${i + 1}.`)} ${c("bold", f.test)}`);
        if (f.reason) {
          console.log(`       ${c("gray", "Reason  :")} ${c("red", f.reason)}`);
        }
        if (f.meta && (f.meta.expected !== undefined || f.meta.actual !== undefined)) {
          console.log(`       ${c("gray", "Expected:")} ${c("green", String(f.meta.expected))}`);
          console.log(`       ${c("gray", "Actual  :")} ${c("red",   String(f.meta.actual))}`);
        }
      });
    });
  }

  console.log("\n" + "═".repeat(60));
  if (allFailed.length === 0) {
    console.log(c("bold", c("green", "  ✔ ALL TESTS PASSED")));
  } else {
    console.log(c("bold", c("red", `  ✘ ${allFailed.length} TEST(S) FAILED`)));
  }
  console.log("═".repeat(60) + "\n");
}

/**
 * Print a grand summary across ALL suites — call this from run.js after all suites finish.
 */
function printGrandSummary() {
  const allPassed = results.filter((r) => r.status === "PASS");
  const allFailed = results.filter((r) => r.status === "FAIL");
  const total     = results.length;
  const passRate  = total > 0 ? ((allPassed.length / total) * 100).toFixed(1) : "0.0";
  const failRate  = total > 0 ? ((allFailed.length / total) * 100).toFixed(1) : "0.0";

  console.log("\n" + "█".repeat(60));
  console.log(c("bold", c("white", "  GRAND TOTAL — ALL SUITES")));
  console.log("█".repeat(60));
  console.log(`  Total Tests  : ${c("bold", total)}`);
  console.log(`  ${c("green", "Passed")}       : ${c("bold", c("green", allPassed.length))}  (${passRate}%)`);
  console.log(`  ${c("red", "Failed")}       : ${c("bold", c("red", allFailed.length))}  (${failRate}%)`);

  if (allFailed.length > 0) {
    console.log("\n" + "─".repeat(60));
    console.log(c("bold", c("red", "  ALL FAILED TESTS BY SUITE:")));
    console.log("─".repeat(60));

    const bySuite = {};
    allFailed.forEach((f) => {
      if (!bySuite[f.suite]) bySuite[f.suite] = [];
      bySuite[f.suite].push(f);
    });

    Object.entries(bySuite).forEach(([suiteName, failures]) => {
      console.log(`\n  ${c("bold", c("cyan", suiteName))} — ${c("red", failures.length + " failed")}`);
      failures.forEach((f, i) => {
        console.log(`    ${c("red", `${i + 1}.`)} ${c("bold", f.test)}`);
        if (f.reason) {
          console.log(`       ${c("gray", "Reason  :")} ${c("red", f.reason)}`);
        }
        if (f.meta && (f.meta.expected !== undefined || f.meta.actual !== undefined)) {
          console.log(`       ${c("gray", "Expected:")} ${c("green", String(f.meta.expected))}`);
          console.log(`       ${c("gray", "Actual  :")} ${c("red",   String(f.meta.actual))}`);
        }
      });
    });
  }

  console.log("\n" + "█".repeat(60));
  if (allFailed.length === 0) {
    console.log(c("bold", c("green", "  ✔ ALL SUITES PASSED")));
  } else {
    console.log(c("bold", c("red", `  ✘ ${allFailed.length} TOTAL FAILURE(S) ACROSS ALL SUITES`)));
  }
  console.log("█".repeat(60) + "\n");
}

module.exports = { suite, pass, fail, info, printSummary, printGrandSummary };
