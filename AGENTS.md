# Rules for AI tools

A Node.js starter prescription app for the Oushodh medicine API: TypeScript run directly, no framework. Read `README.md` first.

- Call the API with the official SDK, `@oushodh/sdk` (https://oushodh.dev/docs/sdks), through `src/client.ts`. No own client.
- `OUSHODH_API_KEY` stays on the server. Never send it to the browser, never log it.
- The browser calls this server only.
- A prescription line keeps `oushodh_uuid`, the name as shown that day and the prescriber's words. Never store or cache anything else from an answer.
- If an answer has another `uuid` than the one asked for, save the returned one.
- Leave out a `null`. Never show it as 0 or "N/A".
- Never compute, check or suggest a dose, and never show the one from the API. The prescriber types it.
- A page must open when the API is down. Keep the timeout and the retry rules in `src/client.ts`.
- Search: from 3 letters, 250 ms after the last one, 10 rows at most. Never page through the whole list: no `medicines()` or `manufacturers()`.
- Every value goes through `esc()` before it goes into HTML. The browser files use `textContent`, never `innerHTML`.
- Write "manufacturer". Fields are listed at https://oushodh.dev/docs/get-a-medicine: do not invent one.

Commands: `pnpm bootstrap`, `pnpm start`, `pnpm test` (no network), `pnpm typecheck`.
