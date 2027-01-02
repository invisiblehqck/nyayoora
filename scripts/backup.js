const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const ROOT = path.resolve(__dirname, "..");

const src = path.resolve(process.env.DB_PATH || path.join(ROOT, "data.db"));

const dir = path.resolve(process.env.BACKUP_DIR || path.join(ROOT, "backups"));

if (!fs.existsSync(src)) {
  console.error("No database at " + src);
  process.exit(1);
}

fs.mkdirSync(dir, {
  recursive: true,
  mode: 0o700,
});

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

const out = path.join(dir, `data-${timestamp}.db`);

let source;
let backup;

try {
  source = new DatabaseSync(src);

  source.prepare("VACUUM INTO ?").run(out);

  fs.chmodSync(out, 0o600);

  backup = new DatabaseSync(out);

  const check = backup.prepare("PRAGMA integrity_check").get();

  const result = Object.values(check)[0];

  if (result !== "ok") {
    throw new Error("Backup integrity check failed: " + result);
  }

  console.log("Backup successful:", out);
  console.log("Integrity check:", result);
} catch (error) {
  if (fs.existsSync(out)) {
    fs.unlinkSync(out);
  }

  console.error("Backup failed:", error.message);
  process.exitCode = 1;
} finally {
  if (backup) backup.close();
  if (source) source.close();
}
