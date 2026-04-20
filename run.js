#!/usr/bin/env node
"use strict";

const flagship = require("./tests/flagship.test");
const hero     = require("./tests/hero.test");
const faq      = require("./tests/faq.test");
const about    = require("./tests/about.test");
const sponsor  = require("./tests/sponsor.test");
const reporter = require("./utils/reporter");

const COLORS = {
  reset: "\x1b[0m", bold: "\x1b[1m", cyan: "\x1b[36m",
  yellow: "\x1b[33m", gray: "\x1b[90m",
};
const c = (color, text) => `${COLORS[color]}${text}${COLORS.reset}`;

const SUITE_MAP = { flagship, hero, faq, about, sponsor };
const ALL_SUITES = Object.keys(SUITE_MAP);

function printBanner() {
  console.log("\n" + "═".repeat(60));
  console.log(c("bold", c("cyan", "  ICT MEETUP — API TEST RUNNER")));
  console.log(c("gray", `  ${new Date().toLocaleString()}`));
  console.log("═".repeat(60));
}

async function main() {
  printBanner();
  const args = process.argv.slice(2).filter((a) => SUITE_MAP[a]);
  const suitesToRun = args.length > 0 ? args : ALL_SUITES;
  console.log(c("yellow", `\n  Running suites: ${suitesToRun.join(", ")}`));

  for (const name of suitesToRun) {
    try {
      console.log(`\n${"─".repeat(60)}`);
      await SUITE_MAP[name].run();
    } catch (err) {
      console.error(`\n  ✘ Unhandled error in suite "${name}":`, err.message);
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  // Grand summary across all suites that ran
  reporter.printGrandSummary();
}

main().catch((err) => { console.error("Fatal error:", err); process.exit(1); });
