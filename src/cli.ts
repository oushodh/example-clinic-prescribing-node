import { createClient } from "./client.ts";
import { openDb } from "./db.ts";
import { createApp } from "./server.ts";

const db = openDb(process.env.DB_PATH || "clinic.sqlite");
const port = Number(process.env.PORT || 3000);
createApp(db, createClient()).listen(port, () => console.log(`Prescribing example on http://localhost:${port}`));
