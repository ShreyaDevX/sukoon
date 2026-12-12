// Check-ins are one per calendar day. The app serves patients in India, so a
// "day" follows India time rather than the server's (UTC on Vercel).
export const APP_TIME_ZONE = "Asia/Kolkata";

/** Today's date as YYYY-MM-DD in the app time zone. */
export function todayInAppTz() {
  return new Date().toLocaleDateString("en-CA", { timeZone: APP_TIME_ZONE });
}

/** Shift a YYYY-MM-DD date by a number of days. */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
