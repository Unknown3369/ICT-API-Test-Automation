"use strict";

const { request } = require("./http");
const { BASE_URL, CREDENTIALS } = require("../config");
const reporter = require("./reporter");

let accessToken = null;

/**
 * Login and capture the access_token cookie
 */
async function login() {
  reporter.info(`Logging in as ${CREDENTIALS.email}...`);
  const res = await request({
    method: "POST",
    url: `${BASE_URL}/auth/login`,
    headers: { "Content-Type": "application/json" },
    body: {
      email: CREDENTIALS.email,
      password: CREDENTIALS.password,
      ipAddress: "127.0.0.1",
      userAgent: "ICT-API-Test-Runner/1.0",
    },
  });

  if (res.status !== 200) {
    throw new Error(
      `Login failed with status ${res.status}: ${JSON.stringify(res.data)}`
    );
  }

  // Extract cookie from Set-Cookie header
  const setCookie = res.headers["set-cookie"];
  if (!setCookie) {
    throw new Error("No Set-Cookie header in login response");
  }

  const cookieStr = Array.isArray(setCookie) ? setCookie.join("; ") : setCookie;
  const match = cookieStr.match(/access_token=([^;]+)/);
  if (!match) {
    throw new Error(`Could not find access_token in cookies: ${cookieStr}`);
  }

  accessToken = match[1];
  reporter.info("Login successful. Token captured.");
  return accessToken;
}

/**
 * Initialize seed data
 */
async function seedInit() {
  reporter.info("Running seed initialization...");
  const res = await request({
    method: "POST",
    url: `${BASE_URL}/seeds/init`,
    headers: authHeaders(),
  });

  if (res.status !== 200 && res.status !== 201) {
    reporter.info(`Seed warning: status ${res.status} — continuing anyway`);
  } else {
    reporter.info("Seed initialized.");
  }
}

/**
 * Returns auth headers with cookie
 */
function authHeaders(extra = {}) {
  if (!accessToken) throw new Error("Not authenticated. Call login() first.");
  return {
    Cookie: `access_token=${accessToken}`,
    ...extra,
  };
}

/**
 * Setup: login + seed. Call at the start of every test file.
 */
async function setup() {
  await login();
  await seedInit();
}

module.exports = { login, seedInit, setup, authHeaders };
