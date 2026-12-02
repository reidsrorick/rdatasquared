# Timesheet — R Data Squared

A local-first timesheet in plain HTML, CSS and JavaScript (no build step, no accounts, no server).
Log project hours and PTO, add notes, and see your utilization. Styled to match rdatasquared.com
(same tokens, dark/light themes).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell |
| `styles.css` | Theme (tokens copied from rdatasquared.com) |
| `app.js` | All logic: data model, utilization math, charts, file saving |

Your data is **not** in this repo. It lives in a JSON file you choose (e.g. in OneDrive). `.gitignore`
blocks `timesheet*.json` so it can't be pushed by accident.

## First-time setup

1. Open the page in **Chrome or Edge** on desktop (GitHub Pages, `localhost`, or the local file).
2. Click **Open file…** and pick your JSON file in OneDrive — or **Create new file…** to make a new
   `timesheet.json`. An empty file (or `{}`) is fine; the app fills it in.
3. Allow read/write access when the browser asks. Every change auto-saves to that file.

The browser remembers the link. After restarting it you may see a **Reconnect** button — one click
re-grants access. If the file changes while you're away (OneDrive sync from another device) the page
reloads it when you come back to the tab; if you also have unsaved edits it asks which version to keep.

Firefox / Safari can't write to files directly: data stays in the browser, and Settings has
**Download JSON** / **Import JSON** for moving it around.

## How the numbers work

* **Available hours** = working days × hours per day − holidays − PTO.
* **Utilization** = billable hours ÷ available hours. Only days up to today count for the current period.
* A project is **billable** or **non-billable**; non-billable time (admin, training) counts as hours
  worked but not toward utilization.
* PTO is logged like a project (the *PTO* row in the weekly grid) and tracked against an annual
  allowance + carryover on the **Time off** tab. Holidays are managed there too.

## Data format

```jsonc
{
  "app": "rds-timesheet", "version": 1,
  "settings": { "hoursPerDay": 8, "workDays": [1,2,3,4,5], "weekStart": 1, "targetUtilization": 80, "ptoAllowance": 120 },
  "pto":       { "2026": { "allowance": 120, "carryover": 8 } },
  "projects":  [{ "id": "p_x", "name": "ERP Rollout", "client": "Acme", "color": "#ffb300", "billable": true, "budgetHours": 400, "active": true }],
  "entries":   [{ "date": "2026-12-01", "project": "p_x", "hours": 6, "notes": "Config workshops" }],  // project "pto" = time off
  "holidays":  [{ "date": "2026-12-25", "name": "Christmas Day" }],
  "weekNotes": { "2026-11-30": "Week summary…" }
}
```

## Hosting

It's static, so it works on GitHub Pages from `rdatasquared/timesheet2/`. All asset paths are relative.
