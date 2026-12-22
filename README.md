# Oushodh example: clinic prescribing (Node.js)

A small HTTP server with one HTML page and SQLite. A doctor types a medicine name, picks one row (one brand in one
strength and form), adds their own dose and directions, and saves. The app only lists medicines. The prescriber
decides. It is an example, not production software, and not medical advice.

## Rules it shows

- **The key stays on the server.** Read from `OUSHODH_API_KEY`. The page calls this server's `GET /search`, never the
  API.
- **Store IDs, not API answers.** A prescription is the clinic's own record, so each line keeps the medicine `uuid`,
  the `product_name` as it was shown that day, and the doctor's words. Nothing else from an answer is stored.
- **Search as the doctor types.** The page waits about 250 ms after typing stops and needs 2 or more letters. The
  server asks the SDK for 10 rows.
- **No bulk collection.** One search per pause in typing. The medicine list is never paged through.
- **Errors.** If search fails, the page says so and the doctor can try again. Saving a prescription does not call the
  API. The SDK retries `429 rate_limited` (waiting for `Retry-After`), `5xx` and network errors itself. A used-up
  daily or monthly limit is not retried.
- **No real patient data.** `patient_ref` is free text. Use a case number, not a name.

## Setup

Node 22.18 or newer and pnpm. It uses `node:sqlite` (Node 22 prints an experimental warning; Node 24 does not).

```sh
pnpm install
cp .env.example .env     # then put your key after OUSHODH_API_KEY=
```

| Variable | Meaning |
|---|---|
| `OUSHODH_API_KEY` | Your API key (starts with `oush_`). Required. |
| `OUSHODH_BASE_URL` | Optional. Defaults to `https://api.oushodh.dev`. |
| `PORT` | Optional. Default `3000`. |
| `DB_PATH` | Optional. Default `clinic.sqlite` in this folder. |

To use a test key, put it in `.env` (git ignores that file) and set `OUSHODH_BASE_URL` if the test API has its own
address.

## Run

```sh
pnpm start
```

Open http://localhost:3000.

| Route | What it does |
|---|---|
| `GET /` | The prescription page. |
| `GET /search?q=napa` | Searches the API (2 letters or more, limit 10). Rows are answered, not stored. |
| `POST /prescriptions` | Body `{"patient_ref":"case 1","lines":[{"uuid":"...","product_name":"...","dose":"...","directions":"..."}]}`. Returns `{"id": 1}`. |
| `GET /prescriptions/:id` | The saved prescription as JSON. |

## Test and check

```sh
pnpm test        # no network: a fake client stands in for the SDK
pnpm typecheck
```

## Links

- Integration guide: https://oushodh.dev/docs/integration
- This example: https://oushodh.dev/docs/integration/prescribing
- Terms of use: https://oushodh.dev/terms-of-use

Not medical advice: the data describes medicines.
