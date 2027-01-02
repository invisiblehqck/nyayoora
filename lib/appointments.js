const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { db, tx } = require("./db");
const mail = require("./notify");
const saved = () =>
  JSON.parse(
    db.prepare("SELECT value FROM settings WHERE key='availability'").get()
      ?.value || "{}",
  );
const cfg = () => ({
  blocked: [],
  special: [],
  ...JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "config.json"), "utf8"),
  ),
  ...saved(),
});
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
class Fail extends Error {
  constructor(code, msg) {
    super(msg);
    this.code = code;
  }
}
function slots(date, skip = 0) {
  const c = cfg(),
    now = new Date(Date.now() + 19800000),
    today = now.toISOString().slice(0, 10),
    d = new Date(date + "T00:00:00Z");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    isNaN(d) ||
    d.toISOString().slice(0, 10) !== date
  )
    return [];
  const sp = c.special.find((x) => x.date === date);
  if (
    date < today ||
    (d - new Date(today)) / 864e5 > c.daysAhead ||
    c.blocked.includes(date) ||
    (!sp && (!c.days.includes(d.getUTCDay()) || c.holidays.includes(date)))
  )
    return [];
  const { start, end } = sp || c;
  const busy = [
    ...c.breaks.map((b) => b.map(mins)),
    ...db
      .prepare(
        "SELECT appointment_time t,appointment_duration n FROM appointments WHERE appointment_date=? AND booking_status!='Cancelled' AND id!=?",
      )
      .all(date, skip)
      .map((a) => [mins(a.t), mins(a.t) + a.n]),
  ];
  const out = [];
  for (let m = mins(start); m + c.minutes <= mins(end); m += c.minutes) {
    if (date === today && m <= now.getUTCHours() * 60 + now.getUTCMinutes())
      continue;
    if (!busy.some(([s, e]) => m < e && m + c.minutes > s))
      out.push(
        String((m / 60) | 0).padStart(2, "0") +
          ":" +
          String(m % 60).padStart(2, "0"),
      );
  }
  return out;
}
function grid(date) {
  const free = slots(date);
  if (!free.length) return [];
  const c = cfg(),
    { start, end } = c.special.find((x) => x.date === date) || c,
    out = [];
  for (let m = mins(start); m + c.minutes <= mins(end); m += c.minutes) {
    const time =
      String((m / 60) | 0).padStart(2, "0") +
      ":" +
      String(m % 60).padStart(2, "0");
    out.push({ time, free: free.includes(time) });
  }
  return out;
}
const taken = () => new Fail(409, "That time is no longer available.");
const guard = (fn) => {
  try {
    return tx(fn);
  } catch (e) {
    if (/overlap/.test(e.message)) throw taken();
    throw e;
  }
};
const text = (v, max) =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max + 1)
    : "";
function create(b) {
  const c = cfg(),
    f = {
      name: text(b.name, 80),
      phone: text(b.phone, 16),
      email: text(b.email, 120).toLowerCase(),
      mode: text(b.mode, 40),
      visit: text(b.visit, 40),
      contact: text(b.contact, 40),
      area: text(b.area, 60),
      note: text(b.note, 500),
      date: text(b.date, 10),
      time: text(b.time, 5),
      req: text(b.req, 60),
    };
  const ok =
    f.name.length >= 2 &&
    f.name.length <= 80 &&
    /^\+?[\d ]{10,15}$/.test(f.phone) &&
    /^\S+@\S+\.\S+$/.test(f.email) &&
    f.email.length <= 120 &&
    f.note.length <= 500 &&
    c.types.includes(f.mode) &&
    c.visits.includes(f.visit) &&
    c.contact.includes(f.contact) &&
    c.areas.includes(f.area);
  if (!ok) throw new Fail(400, "Please check your details.");
  return guard(() => {
    const old =
      f.req &&
      db
        .prepare(
          "SELECT appointment_reference ref,booking_status status,client_phone p,appointment_date d,appointment_time t FROM appointments WHERE request_id=?",
        )
        .get(f.req);
    if (old) {
      if (old.p === f.phone && old.d === f.date && old.t === f.time)
        return { ref: old.ref, status: old.status };
      f.req = "";
    }
    if (
      db
        .prepare(
          "SELECT 1 FROM appointments WHERE appointment_date=? AND (client_phone=? OR client_email=?) AND booking_status NOT IN('Cancelled','Completed')",
        )
        .get(f.date, f.phone, f.email)
    )
      throw new Fail(
        409,
        "A request with these contact details already exists for that day. Please call to change it.",
      );
    if (!slots(f.date).includes(f.time)) throw taken();
    const ref = "RG-" + crypto.randomBytes(5).toString("hex").toUpperCase();
    db.prepare(
      "INSERT INTO appointments(appointment_reference,client_name,client_email,client_phone,consultation_type,visit_type,preferred_contact,practice_area,appointment_date,appointment_time,appointment_duration,appointment_description,request_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
      ref,
      f.name,
      f.email,
      f.phone,
      f.mode,
      f.visit,
      f.contact,
      f.area,
      f.date,
      f.time,
      c.minutes,
      f.note,
      f.req || null,
    );
    const a = db
      .prepare("SELECT * FROM appointments WHERE appointment_reference=?")
      .get(ref);
    mail.enqueue(a, "advocate");
    mail.enqueue(a, "received");
    return { ref, status: "Pending" };
  });
}
const NEXT = {
  Pending: ["Confirmed", "Cancelled", "Rescheduled"],
  Confirmed: ["Completed", "Cancelled", "Rescheduled"],
  Rescheduled: ["Confirmed", "Completed", "Cancelled", "Rescheduled"],
  Completed: [],
  Cancelled: [],
};
function get(id) {
  const a = db.prepare("SELECT * FROM appointments WHERE id=?").get(id);
  if (!a) throw new Fail(404, "Appointment not found");
  delete a.request_id;
  return a;
}
function change(id, status, when) {
  return guard(() => {
    const a = get(id);
    if (!NEXT[a.booking_status].includes(status))
      throw new Fail(
        409,
        `A ${a.booking_status} appointment cannot become ${status}.`,
      );
    let { appointment_date: d, appointment_time: t } = a;
    if (when) {
      d = text(when.date, 10);
      t = text(when.time, 5);
      if (
        (d === a.appointment_date && t === a.appointment_time) ||
        !slots(d, id).includes(t)
      )
        throw taken();
    }
    db.prepare(
      "UPDATE appointments SET booking_status=?,appointment_date=?,appointment_time=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
    ).run(status, d, t, id);
    const after = get(id);
    if (status !== "Completed") mail.enqueue(after, status.toLowerCase());
    return after;
  });
}
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/,
  DAY = (s) =>
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    !isNaN(new Date(s)) &&
    new Date(s).toISOString().startsWith(s);
const range = (s, e) => TIME.test(s) && TIME.test(e) && s < e;
function availability() {
  const { days, start, end, minutes, breaks, holidays, blocked, special } =
    cfg();
  return { days, start, end, minutes, breaks, holidays, blocked, special };
}
function saveAvailability(b) {
  const list = (v, ok) => Array.isArray(v) && v.length <= 200 && v.every(ok);
  if (
    !(
      list(b.days, (n) => Number.isInteger(n) && n >= 0 && n < 7) &&
      range(b.start, b.end) &&
      Number.isInteger(b.minutes) &&
      b.minutes >= 10 &&
      b.minutes <= 240 &&
      list(
        b.breaks,
        (x) => Array.isArray(x) && x.length === 2 && range(...x),
      ) &&
      list(b.holidays, DAY) &&
      list(b.blocked, DAY) &&
      list(b.special, (x) => x && DAY(x.date) && range(x.start, x.end))
    )
  )
    throw new Fail(
      400,
      "Check the days, times (start before end), duration (10 to 240) and dates.",
    );
  const v = {
    days: b.days,
    start: b.start,
    end: b.end,
    minutes: b.minutes,
    breaks: b.breaks,
    holidays: b.holidays,
    blocked: b.blocked,
    special: b.special.map(({ date, start, end }) => ({ date, start, end })),
  };
  db.prepare(
    "INSERT INTO settings VALUES('availability',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
  ).run(JSON.stringify(v));
  return availability();
}
function stats() {
  const n = new Date(Date.now() + 19800000).toISOString(),
    today = n.slice(0, 10),
    now = n.slice(11, 16);
  return db
    .prepare(
      `SELECT COUNT(*) total,COALESCE(SUM(appointment_date=?1 AND booking_status!='Cancelled'),0) today,${["Pending", "Confirmed", "Completed", "Cancelled"].map((s) => `COALESCE(SUM(booking_status='${s}'),0) ${s.toLowerCase()}`)},
  COALESCE(SUM(booking_status NOT IN('Cancelled','Completed') AND (appointment_date>?1 OR (appointment_date=?1 AND appointment_time>?2))),0) upcoming FROM appointments`,
    )
    .get(today, now);
}
const list = () =>
  db
    .prepare(
      "SELECT * FROM appointments ORDER BY appointment_date,appointment_time",
    )
    .all()
    .map(({ request_id, ...a }) => a);
const lookup = (ref, phone) => {
  const a = db
    .prepare(
      "SELECT appointment_reference ref,booking_status status,appointment_date date,appointment_time time,consultation_type type FROM appointments WHERE appointment_reference=? AND client_phone=?",
    )
    .get(text(ref, 20), text(phone, 16));
  if (!a) throw new Fail(404, "No matching appointment");
  return a;
};
module.exports = {
  cfg,
  slots,
  grid,
  create,
  change,
  get,
  list,
  lookup,
  stats,
  availability,
  saveAvailability,
  Fail,
};
