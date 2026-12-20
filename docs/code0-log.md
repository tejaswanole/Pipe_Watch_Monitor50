# Code0 Usage Log

Documenting 3–5 specific tasks where the **Code0 VS Code extension** was used during PipeWatch development, what was verified manually, and the outcome.

---

## Entry 1: Express App vs Server Entrypoint & `rawBody` Capture
- **Task:** Review `server/src/app.js` and `server/src/server.js` separation and `express.json({ verify })` raw buffer capture.
- **What Code0 did:** *(Record what Code0 explained or suggested here)*
- **What I verified myself:** *(e.g., Confirmed `app.js` exports `app` without calling `listen()` so Supertest can test endpoints directly, and verified `req.rawBody` is a `Buffer` before JSON parsing.)*
- **Outcome:** *(Record outcome)*

---

## Entry 2: GitHub Webhook HMAC Verification & Out-of-Order Idempotency
- **Task:** Review `verifyGithubSignature.js` (`crypto.timingSafeEqual`) and `webhookService.js` stale-event guards.
- **What Code0 did:** *(Record what Code0 explained or suggested here)*
- **What I verified myself:** *(e.g., Checked buffer length check before `timingSafeEqual` and ran Jest webhook tests for duplicate and delayed `in_progress` deliveries.)*
- **Outcome:** *(Record outcome)*

---

## Entry 3: Flaky-Job Scoring & Slowdown Detection Logic
- **Task:** Inspect `statsPure.js` flakiness score `(flips / (n - 1)) * 100` and `mean + 2 * stddev` slowdown threshold.
- **What Code0 did:** *(Record what Code0 explained or suggested here)*
- **What I verified myself:** *(e.g., Verified edge cases for `n < 2` runs, `< 5` baseline samples, and rule (a) vs rule (b) unit tests in `statsPure.test.js`.)*
- **Outcome:** *(Record outcome)*

---

## Entry 4: React Dashboard / Jest `mongodb-memory-server` Setup
- **Task:** *(Record task — e.g., reviewing `DashboardPage.jsx` parallel fetches or `tests/setupDb.js` Mongoose `runtimeAdapters` fix)*
- **What Code0 did:** *(Record what Code0 explained or suggested here)*
- **What I verified myself:** *(Record what you tested/verified yourself)*
- **Outcome:** *(Record outcome)*
