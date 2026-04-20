# ICT Meetup — API Test Suite

Automated API test suite for the ICT Meetup platform. Built with **zero external dependencies** — pure Node.js built-ins only.

---

## Requirements

- Node.js v16+ (no npm install needed)

---

## Setup

```bash
# No install needed — zero dependencies
node run.js
```

---

## Running Tests

### Run all suites

```bash
node run.js
# or
npm test
```

### Run a specific suite

```bash
node run.js flagship
node run.js hero
node run.js faq
node run.js about
node run.js sponsor
```

### Run multiple specific suites

```bash
node run.js flagship faq sponsor
```

### npm shortcuts

```bash
npm run test:flagship
npm run test:hero
npm run test:faq
npm run test:about
npm run test:sponsor
```

---

## Test Coverage

Each suite independently:

1. **Logs in** → captures `access_token` cookie
2. **Seeds** the database (`/seeds/init`)
3. **Creates a fresh flagship version** for that suite's tests
4. Runs all tests across **draft → active → archived** status lifecycle
5. **Cleans up** all created resources in reverse order

### Suites

| Suite      | Tests Covered                                                             |
| ---------- | ------------------------------------------------------------------------- |
| `flagship` | Create, GET, Activate, Auto-archive, Status validation, Delete            |
| `hero`     | Create, GET, Update, Status lifecycle, Delete                             |
| `faq`      | Create, GET, Update (PUT), Multiple FAQs, Status lifecycle, Delete        |
| `about`    | Create, GET, Update (PUT), One-per-version rule, Status lifecycle, Delete |
| `sponsor`  | Category CRUD + Sponsor CRUD, Status lifecycle, Delete                    |

### Status Lifecycle Tests (all suites)

- ✅ Create on **DRAFT** → allowed
- ✅ Update on **DRAFT** → allowed
- ✅ Create on **ACTIVE** → rejected (4xx)
- ✅ Update on **ACTIVE** → allowed
- ✅ Create on **ARCHIVED** → rejected (4xx)
- ✅ Update on **ARCHIVED** → rejected (4xx)
- ✅ Missing required fields → rejected (4xx)

---

## Configuration

Edit `config.js` to change the base URL or credentials:

```js
const config = {
  BASE_URL: "http://ict-meetup-dev.primeitclub.com/api",
  CREDENTIALS: {
    email: "USER EMAIL",
    password: "USER PASSWORD",
  },
};
```

---

## Output Example

```
════════════════════════════════════════════════════════════
  ICT MEETUP — API TEST RUNNER
  4/16/2026, 10:30:00 AM
════════════════════════════════════════════════════════════

◆ FLAGSHIP EVENT VERSIONS
────────────────────────────────────────────────────────────
  ℹ Logging in as creativehub@ictmeetup.com...
  ℹ Login successful. Token captured.
  ℹ Running seed initialization...
  ℹ ── Draft Status Tests ──
  ✔ Create flagship version (draft)  → ID: abc-123 | Status: 201
  ✔ GET flagship version by ID  → Status: 200
  ...

════════════════════════════════════════════════════════════
  TEST SUMMARY
════════════════════════════════════════════════════════════
  Total Tests  : 42
  Passed       : 40  (95.2%)
  Failed       : 2   (4.8%)
────────────────────────────────────────────────────────────

  FAILED TESTS:
  1. [FLAGSHIP EVENT VERSIONS] Update archived version should be rejected
     Got status: 200 instead of 4xx
```

---

## File Structure

```
ict-api-tests/
├── run.js                  # Main runner — entry point
├── config.js               # Base URL + credentials
├── package.json
├── README.md
├── utils/
│   ├── http.js             # Native HTTP client + multipart builder
│   ├── auth.js             # Login, seed, cookie extraction
│   ├── reporter.js         # Console pass/fail reporter
│   └── imageGen.js         # PNG image generator (no deps)
└── tests/
    ├── flagship.test.js
    ├── hero.test.js
    ├── faq.test.js
    ├── about.test.js
    └── sponsor.test.js
```
