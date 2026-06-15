// Serves Ridge Trail progress as JSON for the tracker frontend.
// Deployed as a web app that runs as the deploying user (appsscript.json →
// webapp.executeAs = USER_DEPLOYING), so it reads the PRIVATE spreadsheet by ID
// without the sheet ever being shared. Only this /exec endpoint is public.

const SHEET_ID = '1EhslvKXURwG5_85FPwgGOBk6LVpf3k10CiKb0dRLBEE';
const SHEET_NAME = 'Section Tracker';

// 0-based column indexes within a row from getValues():
//  0 done (checkbox → Boolean)  1 #  2 Region  3 County  4 Section Name
//  5 DedicationYr  6 LastUpdatedYr  7 Map  8 AllTrails  9 HikeMiles
// 10 BikeMiles  11 EquestrianMiles  12 MileageNotes
// 13 MilesCompleted  14 Date (→ Date object)  15 Notes
const COL = { done: 0, num: 1, hikeMiles: 9, milesCompleted: 13, date: 14, notes: 15 };

function doGet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
  const rows = sheet.getDataRange().getValues();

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

  const d = row[COL.date];
  if (d instanceof Date) {
    value.dates = [Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd')];
  }

  const notes = String(row[COL.notes] || '').trim();
  if (notes) value.notes = notes;

  return { key: String(num), value: value };
}
