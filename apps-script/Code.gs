// Serves Ridge Trail progress as JSON for the tracker frontend.
// Reads the PRIVATE spreadsheet via the Sheets advanced service (v4) with the
// READ-ONLY scope, running as the deploying user (appsscript.json →
// webapp.executeAs = USER_DEPLOYING). Only this /exec endpoint is public.

const SHEET_ID = '1EhslvKXURwG5_85FPwgGOBk6LVpf3k10CiKb0dRLBEE';
const RANGE = "'Section Tracker'!A:P";

// 0-based column indexes:
//  0 done  1 #  2 Region  3 County  4 Section Name  5 DedicationYr
//  6 LastUpdatedYr  7 Map  8 AllTrails  9 HikeMiles  10 BikeMiles
// 11 EquestrianMiles  12 MileageNotes  13 MilesCompleted  14 Date  15 Notes
const COL = { done: 0, num: 1, hikeMiles: 9, milesCompleted: 13, date: 14, notes: 15 };

function doGet() {
  // Sheets API v4 via the advanced service — read-only scope.
  const resp = Sheets.Spreadsheets.Values.get(SHEET_ID, RANGE, {
    valueRenderOption: 'UNFORMATTED_VALUE',     // keep numbers/booleans typed (not strings)
    dateTimeRenderOption: 'FORMATTED_STRING'    // real date cells -> strings (text cells already are)
  });
  const rows = resp.values || [];

  const segments = {};
  for (const row of rows) {
    const seg = rowToSegment(row);
    if (seg) segments[seg.key] = seg.value;
  }

  return ContentService
    .createTextOutput(JSON.stringify({ segments: segments }))
    .setMimeType(ContentService.MimeType.JSON);
}

// One spreadsheet row -> a progress entry (or null to skip the row).
function rowToSegment(row) {
  const num = row[COL.num];
  if (typeof num !== 'number') return null;   // skip title row, "NORTH BAY" banners, "GAP" rows

  const done = row[COL.done] === true;
  const miles = row[COL.milesCompleted];
  const hasMiles = typeof miles === 'number' && miles > 0;

  let status;
  if (done) status = 'hiked';
  else if (hasMiles) status = 'partial';
  else return null;                           // not started -> frontend defaults to not_hiked

  const value = { status: status };
  if (hasMiles) value.miles_completed = miles;

  const iso = isoDate(row[COL.date]);
  if (iso) value.dates = [iso];

  const notes = String(row[COL.notes] || '').trim();
  if (notes) value.notes = notes;

  return { key: String(num), value: value };
}

// "03/15/2026" (text) or a real Date -> "2026-03-15"; null if unparseable.
function isoDate(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  return m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
}
