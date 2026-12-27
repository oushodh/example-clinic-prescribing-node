import { createClient } from "./client.ts";
import { openDb, seed } from "./db.ts";
import { createApp } from "./server.ts";

const db = openDb(process.env.DB_PATH || "clinic.sqlite");
seed(db);
const port = Number(process.env.PORT || 3000);
const api = createClient();
if (!api) console.log("Set OUSHODH_API_KEY in .env, then start again. Get a free key: https://app.oushodh.dev/keys");
createApp(db, api).listen(port, () => console.log(`Prescriptions on http://localhost:${port}`));
