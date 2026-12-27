# Oushodh starter: clinic prescribing (Node.js)

A small prescription app on Node.js, without a framework: the prescriber finds a medicine through the Oushodh API, writes
the dose and the directions, and saves. The app lists medicines. The prescriber decides.

## Start in 3 steps

You need Node 22.18 or newer and pnpm. Node 22 prints a warning about its built-in SQLite; Node 24 does not.

1. Get the code. This also installs the packages and makes your `.env` file.

   ```sh
   git clone https://github.com/oushodh/example-clinic-prescribing-node.git
   cd example-clinic-prescribing-node
   pnpm bootstrap
   ```

2. Get a free key at https://app.oushodh.dev/keys and put it in `.env`, after `OUSHODH_API_KEY=`.

3. Start the app, then open http://localhost:3000.

   ```sh
   pnpm start
   ```

The first start adds one prescription. Without a key the app still starts, and its pages say what to do.

## What you get

| Route | What it does |
|---|---|
| `GET /` | The form, with a search box, and the last 20 prescriptions. |
| `POST /prescriptions` | Saves one: `{"patient_ref":"case 1","lines":[{"uuid":"...","product_name":"...","dose":"...","directions":"..."}]}`. |
| `GET /prescriptions/:id` | A page in a browser, with the medicine details read again each time. JSON for a program. |
| `GET /search?q=napa` | Search for the box: 3 letters or more, 10 rows at most. |

## How it works

- **The SDK makes the calls.** The app uses `@oushodh/sdk` (https://oushodh.dev/docs/sdks), with one client in
  `src/client.ts`.
- **The key stays on the server.** The SDK reads `OUSHODH_API_KEY`. The browser talks to this server only.
- **IDs are saved, answers are not.** A prescription is the clinic's own record, so each line keeps the medicine
  `uuid`, the name as it was shown that day, and the prescriber's words. Nothing else from an answer is saved. When two
  records were merged, the API answers with another `uuid`, and the app saves that one.
- **Details are read live**, up to 10 medicines a call. A field that is `null` is left out.
- **The app never shows, suggests or checks a dose.** It keeps the words that the prescriber typed.
- **No real patient data.** `patient_ref` is free text. Use a case number, not a name.
- **Errors.** When the API cannot answer, the page shows the saved prescription. Saving never calls the API. The log has the status, the error code and the
  `X-Request-Id`.
- **A page does not wait long.** The SDK tries again after a `5xx`, a network error or a `429 rate_limited`, and waits the
  whole `Retry-After`, which can be a minute. A person is waiting for the page, so this app sets `timeout: 8_000` and
  `maxRetries: 1`, and gives up at once when `Retry-After` is more than 5 seconds. A used-up month or day is never tried
  again.
- **Every value is escaped** before it goes into HTML, and a request that another site sends is refused.

## Where to change things

| I want to… | File |
|---|---|
| Change the timeout, the retries or the log | `src/client.ts` |
| Add a route, or change what the form checks | `src/server.ts` |
| Add a column, or use another database | `src/db.ts` |
| Change a page | `src/page.ts` |
| Change how a line is added and saved | `public/prescription.js` |
| Change the search box | `public/medicine-search.js` |
| Change the colours and the layout | `public/style.css` |

## Tests

```sh
pnpm test        # no network and no key: a fake stands in for the API
pnpm typecheck
```

## Put it online

Set these variables on the server:

| Variable | Meaning |
|---|---|
| `OUSHODH_API_KEY` | Required. Use the key of a production app for live traffic. |
| `DB_PATH` | The SQLite file, on a disk that is kept when the app restarts. Default `clinic.sqlite` in this folder. |
| `PORT` | Optional. Default `3000`. |
| `OUSHODH_BASE_URL` | Optional. Defaults to `https://api.oushodh.dev`. |

Then run:

```sh
pnpm install --frozen-lockfile --prod
pnpm start
```

Three things to do first:

- This starter has no sign-in. Put your own in front of the whole app, or anyone can read every prescription.
- `/search` spends your requests. Limit how often one visitor can call it.
- Serve it over HTTPS, through a proxy that passes the `Host` header on: the check on `POST` compares it with `Origin`.

## Limits

- How many requests a plan has: https://oushodh.dev/docs/rate-limits
- What you may store: https://oushodh.dev/docs/what-you-may-store

## Links

- This example: https://oushodh.dev/docs/integration/prescribing
- Integration guide: https://oushodh.dev/docs/integration
- The SDK: https://oushodh.dev/docs/sdks
- Error codes: https://oushodh.dev/docs/errors
- Terms of use: https://oushodh.dev/terms-of-use

Not medical advice: the data describes medicines.
