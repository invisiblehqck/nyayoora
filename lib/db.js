const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const span = (t, d) => `(substr(${t},1,2)*60+substr(${t},4,2)+${d})`;
const overlap = `SELECT RAISE(ABORT,'overlap') WHERE EXISTS(SELECT 1 FROM appointments a WHERE a.id IS NOT NEW.id AND a.appointment_date=NEW.appointment_date AND a.booking_status!='Cancelled'
 AND ${span("a.appointment_time", 0)}<${span("NEW.appointment_time", "NEW.appointment_duration")} AND ${span("NEW.appointment_time", 0)}<${span("a.appointment_time", "a.appointment_duration")});`;
const migrations = [
  (db) => {
    db.exec(
      `CREATE TABLE IF NOT EXISTS appt(id INTEGER PRIMARY KEY,ref TEXT UNIQUE,name TEXT,phone TEXT,email TEXT,type TEXT,area TEXT,note TEXT,date TEXT,time TEXT,minutes INT,status TEXT DEFAULT 'Pending',created TEXT DEFAULT CURRENT_TIMESTAMP,updated TEXT)`,
    );
    for (const c of ["visit", "contact", "req"])
      if (
        !db
          .prepare("PRAGMA table_info(appt)")
          .all()
          .some((x) => x.name === c)
      )
        db.exec(`ALTER TABLE appt ADD COLUMN ${c} TEXT`);
  },
  (db) =>
    db.exec(`CREATE TABLE appointments(id INTEGER PRIMARY KEY,appointment_reference TEXT NOT NULL UNIQUE,client_name TEXT NOT NULL,client_email TEXT NOT NULL,client_phone TEXT NOT NULL,consultation_type TEXT NOT NULL,visit_type TEXT,preferred_contact TEXT,practice_area TEXT NOT NULL,appointment_date TEXT NOT NULL,appointment_time TEXT NOT NULL,appointment_duration INTEGER NOT NULL CHECK(appointment_duration>0),appointment_description TEXT NOT NULL DEFAULT '',booking_status TEXT NOT NULL DEFAULT 'Pending' CHECK(booking_status IN('Pending','Confirmed','Completed','Cancelled','Rescheduled')),request_id TEXT UNIQUE,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  INSERT INTO appointments SELECT id,ref,name,email,phone,type,visit,contact,area,date,time,minutes,COALESCE(note,''),status,req,created,COALESCE(updated,created) FROM appt;
  ALTER TABLE appt RENAME TO appt_legacy;
  CREATE INDEX by_date ON appointments(appointment_date,booking_status);
  CREATE TRIGGER no_overlap_insert BEFORE INSERT ON appointments WHEN NEW.booking_status!='Cancelled' BEGIN ${overlap} END;
  CREATE TRIGGER no_overlap_update BEFORE UPDATE ON appointments WHEN NEW.booking_status!='Cancelled' BEGIN ${overlap} END;`),
  (db) =>
    db.exec("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)"),
  (db) =>
    db.exec(
      `CREATE TABLE notifications(id INTEGER PRIMARY KEY,appointment_id INTEGER NOT NULL REFERENCES appointments(id),kind TEXT NOT NULL,recipient TEXT NOT NULL,dedupe TEXT NOT NULL UNIQUE,scheduled_for TEXT NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,next_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,provider_id TEXT,error TEXT,sent_at TEXT)`,
    ),
  (db) =>
    db.exec(
      `CREATE TABLE articles(id INTEGER PRIMARY KEY,title TEXT NOT NULL,summary TEXT NOT NULL DEFAULT '',category TEXT NOT NULL,author TEXT NOT NULL DEFAULT '',published_on TEXT NOT NULL DEFAULT '',reading_minutes INTEGER NOT NULL DEFAULT 1,body TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN('Draft','Published')),cover BLOB,cover_type TEXT,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    ),
];
const file = path.resolve(
  process.env.DB_PATH || path.join(__dirname, "..", "data.db"),
);

fs.mkdirSync(path.dirname(file), {
  recursive: true,
  mode: 0o700,
});

const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout=5000");
try {
  fs.chmodSync(file, 0o600);
} catch {}
function tx(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
tx(() => {
  for (
    let v = db.prepare("PRAGMA user_version").get().user_version;
    v < migrations.length;
    v++
  ) {
    migrations[v](db);
    db.exec("PRAGMA user_version=" + (v + 1));
  }
});
module.exports = { db, tx };
