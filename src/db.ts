import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

// A prescription is the clinic's own record, so each line keeps the product name as it was shown that day.
export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_ref TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS prescription_lines (
      prescription_id INTEGER NOT NULL REFERENCES prescriptions(id),
      oushodh_uuid TEXT NOT NULL,
      product_name TEXT NOT NULL,
      dose TEXT NOT NULL,
      directions TEXT NOT NULL
    );
  `);
  return db;
}
