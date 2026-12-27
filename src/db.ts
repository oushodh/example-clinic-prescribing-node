import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

export interface Line {
  uuid: string;
  product_name: string;
  dose: string;
  directions: string;
}

export interface Prescription {
  id: number;
  patient_ref: string;
  created_at: string;
}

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

export const listPrescriptions = (db: Db) =>
  db.prepare("SELECT id, patient_ref, created_at FROM prescriptions ORDER BY id DESC LIMIT 20").all() as unknown as Prescription[];

export function findPrescription(db: Db, id: number): (Prescription & { lines: Line[] }) | null {
  const p = db.prepare("SELECT id, patient_ref, created_at FROM prescriptions WHERE id = ?").get(id) as unknown as Prescription | undefined;
  if (!p) return null;
  const lines = db
    .prepare("SELECT oushodh_uuid AS uuid, product_name, dose, directions FROM prescription_lines WHERE prescription_id = ? ORDER BY rowid")
    .all(id) as unknown as Line[];
  return { ...p, lines };
}

export function addPrescription(db: Db, patientRef: string, lines: Line[]): number {
  db.exec("BEGIN");
  try {
    const { lastInsertRowid } = db.prepare("INSERT INTO prescriptions (patient_ref, created_at) VALUES (?, ?)").run(patientRef, new Date().toISOString());
    const insert = db.prepare("INSERT INTO prescription_lines (prescription_id, oushodh_uuid, product_name, dose, directions) VALUES (?, ?, ?, ?, ?)");
    for (const l of lines) insert.run(lastInsertRowid, l.uuid, l.product_name, l.dose, l.directions);
    db.exec("COMMIT");
    return Number(lastInsertRowid);
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export const saveUuid = (db: Db, id: number, from: string, to: string) => {
  db.prepare("UPDATE prescription_lines SET oushodh_uuid = ? WHERE prescription_id = ? AND oushodh_uuid = ?").run(to, id, from);
};

/** One prescription, so the first page is not empty. Its dose has no amount: this app never suggests one. */
export function seed(db: Db): void {
  if (listPrescriptions(db).length > 0) return;
  const words = { dose: "In the prescriber's words", directions: "In the prescriber's words" };
  addPrescription(db, "case 1", [
    { uuid: "01a1ba6f-f4d6-7143-ac84-9376f520eef8", product_name: "Napa 500 mg Tablet", ...words },
    { uuid: "01a1ba6f-f71d-74e9-9b5d-7078fe508a55", product_name: "Seclo 20 mg Capsule", ...words },
  ]);
}
