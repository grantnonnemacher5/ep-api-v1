const fs = require("fs").promises;
const readline = require("readline");
const { google } = require("googleapis");
const db = require("../data/db-config");
const { sleep } = require("../helpers/appHelpers");

// Migrates ownership of every companies.google_sheet_id from the current
// owner (the account behind sheets-token.json) to NEW_OWNER_EMAIL.
//
// Consumer Gmail -> consumer Gmail requires a two-phase transfer:
//   1. old owner invites the new owner with pendingOwner: true
//   2. new owner accepts with transferOwnership: true
// Both phases run here, so this script needs a token for BOTH accounts.
// On first run it will walk you through authorizing energyprintdata@gmail.com
// (make sure that account is added as a test user on the OAuth consent screen).
//
// Usage (from repo root, same as the other sheet jobs):
//   node google-sheets/migrate-sheet-ownership.js --audit
//   node google-sheets/migrate-sheet-ownership.js --migrate --limit 5
//   node google-sheets/migrate-sheet-ownership.js --migrate
//   node google-sheets/migrate-sheet-ownership.js --migrate --ids internal-sheet-ids.txt
//
// Sheet IDs never change during an ownership transfer, so no DB updates are
// needed. The old owner is left as a writer, so existing jobs keep working.

const NEW_OWNER_EMAIL = "energyprintdata@gmail.com";

const CREDENTIALS_PATH = "credentials.json";
const OLD_TOKEN_PATH = "sheets-token.json"; // current owner (same token the jobs use)
const NEW_TOKEN_PATH = "company-token.json"; // energyprintdata@gmail.com
const LOG_PATH = "ownership-migration-log.jsonl";
const AUDIT_REPORT_PATH = "ownership-audit-report.csv";

// Same scopes as sheetsApiPromise.js so company-token.json can become the
// jobs' token at cutover.
const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive",
];

// Drive API write quota is 1000 requests / 100s / user (~10/sec).
const PERMISSION_SLEEP_MS = 1500;
const READ_SLEEP_MS = 200;

async function authorize(tokenPath) {
  const credentials = JSON.parse(await fs.readFile(CREDENTIALS_PATH));
  const { client_secret, client_id, redirect_uris } = credentials.installed;
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

  try {
    const token = JSON.parse(await fs.readFile(tokenPath));
    oAuth2Client.setCredentials(token);
    if (oAuth2Client.isTokenExpiring()) {
      const refreshed = await oAuth2Client.refreshAccessToken();
      await fs.writeFile(tokenPath, JSON.stringify(refreshed.credentials));
      oAuth2Client.setCredentials(refreshed.credentials);
    }
    return oAuth2Client;
  } catch (error) {
    return getNewToken(oAuth2Client, tokenPath);
  }
}

async function getNewToken(oAuth2Client, tokenPath) {
  const authUrl = oAuth2Client.generateAuthUrl({ access_type: "offline", scope: SCOPES });
  console.log(`No token at ${tokenPath}. Authorize by visiting this URL:`, authUrl);

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve, reject) => {
    rl.question("Enter the code from that page here: ", async (code) => {
      rl.close();
      try {
        const { tokens } = await oAuth2Client.getToken(code);
        oAuth2Client.setCredentials(tokens);
        await fs.writeFile(tokenPath, JSON.stringify(tokens));
        console.log(`Token stored to ${tokenPath}`);
        resolve(oAuth2Client);
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function whoAmI(driveApi) {
  const res = await driveApi.about.get({ fields: "user(emailAddress)" });
  return res.data.user.emailAddress.toLowerCase();
}

// Retry on rate-limit / transient errors; rethrow anything else.
async function withRetry(fn, label) {
  const delays = [2000, 8000, 30000];
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const status = error.code || error.response?.status;
      const reason = error.errors?.[0]?.reason || "";
      // 403 is only retryable when it's a rate limit, not a real permission error.
      const retryable =
        status === 429 || status >= 500 || (status === 403 && /ratelimit/i.test(reason));
      if (!retryable || attempt >= delays.length) throw error;
      console.log(`Retrying ${label} after ${status} (attempt ${attempt + 1})...`);
      await sleep(delays[attempt]);
    }
  }
}

// Returns { bucket, ownerEmail, fileName } for a sheet.
// Buckets: migratable | done | review | trashed | missing
async function classify(driveApi, fileId, oldOwnerEmail) {
  let file;
  try {
    const res = await withRetry(
      () => driveApi.files.get({ fileId, fields: "id,name,trashed,owners(emailAddress)" }),
      `files.get ${fileId}`
    );
    file = res.data;
  } catch (error) {
    if ((error.code || error.response?.status) === 404) {
      return { bucket: "missing", ownerEmail: "", fileName: "" };
    }
    throw error;
  }

  const ownerEmail = (file.owners?.[0]?.emailAddress || "").toLowerCase();
  let bucket;
  if (file.trashed) bucket = "trashed";
  else if (ownerEmail === NEW_OWNER_EMAIL) bucket = "done";
  else if (ownerEmail === oldOwnerEmail) bucket = "migratable";
  else bucket = "review";

  return { bucket, ownerEmail, fileName: file.name || "" };
}

async function getSheetRows(idsFile) {
  if (idsFile) {
    const lines = (await fs.readFile(idsFile, "utf8")).split("\n");
    return lines
      .map((l) => l.trim())
      .filter(Boolean)
      .map((google_sheet_id) => ({ id: "", name: "(ids file)", google_sheet_id }));
  }
  return db("companies")
    .whereNotNull("google_sheet_id")
    .select("id", "name", "google_sheet_id");
}

async function appendLog(entry) {
  await fs.appendFile(LOG_PATH, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
}

async function loadMigratedIds() {
  try {
    const lines = (await fs.readFile(LOG_PATH, "utf8")).split("\n").filter(Boolean);
    const done = new Set();
    for (const line of lines) {
      const entry = JSON.parse(line);
      if (entry.status === "transferred" || entry.status === "already-owned") {
        done.add(entry.sheetId);
      }
    }
    return done;
  } catch (error) {
    return new Set();
  }
}

function csvField(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

async function audit(oldDrive, oldOwnerEmail, rows) {
  const counts = {};
  const csvLines = ["company_id,company_name,sheet_id,bucket,owner_email,file_name"];

  for (const row of rows) {
    const { bucket, ownerEmail, fileName } = await classify(oldDrive, row.google_sheet_id, oldOwnerEmail);
    counts[bucket] = (counts[bucket] || 0) + 1;
    csvLines.push(
      [row.id, csvField(row.name), row.google_sheet_id, bucket, ownerEmail, csvField(fileName)].join(",")
    );
    console.log(`${bucket.padEnd(10)} ${row.google_sheet_id} ${row.name}`);
    await sleep(READ_SLEEP_MS);
  }

  await fs.writeFile(AUDIT_REPORT_PATH, csvLines.join("\n"));
  console.log(`\nAudit complete: ${JSON.stringify(counts)}. Report written to ${AUDIT_REPORT_PATH}`);
}

async function transferOne(oldDrive, newDrive, fileId) {
  // Consumer-account transfers must be done in three steps. Setting
  // pendingOwner directly on permissions.create triggers "Consent is
  // required to transfer ownership" — share as writer first, THEN flip
  // pendingOwner via permissions.update, then accept as the new account.
  let step = "permissions.list";
  try {
    const listRes = await withRetry(
      () => oldDrive.permissions.list({ fileId, fields: "permissions(id,emailAddress,role,pendingOwner)" }),
      `permissions.list ${fileId}`
    );
    let perm = (listRes.data.permissions || []).find(
      (p) => (p.emailAddress || "").toLowerCase() === NEW_OWNER_EMAIL
    );

    // Step 1: plain writer share (no pendingOwner).
    if (!perm) {
      step = "share-as-writer";
      const createRes = await withRetry(
        () =>
          oldDrive.permissions.create({
            fileId,
            requestBody: { type: "user", role: "writer", emailAddress: NEW_OWNER_EMAIL },
            fields: "id,pendingOwner",
          }),
        `permissions.create ${fileId}`
      );
      perm = createRes.data;
      await sleep(PERMISSION_SLEEP_MS);
    }

    // Step 2: flip pendingOwner on via update.
    if (!perm.pendingOwner) {
      step = "set-pending-owner";
      await withRetry(
        () =>
          oldDrive.permissions.update({
            fileId,
            permissionId: perm.id,
            requestBody: { role: "writer", pendingOwner: true },
          }),
        `permissions.update(invite) ${fileId}`
      );
      await sleep(PERMISSION_SLEEP_MS);
    }

    // Step 3: accept as the new account. A consent error here can be
    // propagation lag on the pendingOwner flag — retry a couple of times.
    step = "accept";
    for (let attempt = 0; ; attempt++) {
      try {
        await withRetry(
          () =>
            newDrive.permissions.update({
              fileId,
              permissionId: perm.id,
              transferOwnership: true,
              requestBody: { role: "owner" },
            }),
          `permissions.update(accept) ${fileId}`
        );
        break;
      } catch (error) {
        if (attempt < 2 && /consent is required/i.test(error.message)) {
          await sleep(5000);
          continue;
        }
        throw error;
      }
    }
    await sleep(PERMISSION_SLEEP_MS);
  } catch (error) {
    error.message = `[${step}] ${error.message}`;
    throw error;
  }
}

async function migrate(oldDrive, newDrive, oldOwnerEmail, rows, limit) {
  const alreadyMigrated = await loadMigratedIds();
  const counts = { transferred: 0, skipped: 0, failed: 0 };
  let attempts = 0;

  for (const row of rows) {
    const sheetId = row.google_sheet_id;

    if (alreadyMigrated.has(sheetId)) {
      counts.skipped++;
      continue;
    }
    if (limit && attempts >= limit) break;

    try {
      const { bucket, ownerEmail } = await classify(oldDrive, sheetId, oldOwnerEmail);

      if (bucket === "done") {
        await appendLog({ sheetId, companyId: row.id, status: "already-owned" });
        counts.skipped++;
        continue;
      }
      if (bucket !== "migratable") {
        await appendLog({ sheetId, companyId: row.id, status: bucket, ownerEmail });
        console.log(`✗ Skipping ${sheetId} (${row.name}): ${bucket} (owner: ${ownerEmail || "n/a"})`);
        counts.skipped++;
        continue;
      }

      attempts++;
      await transferOne(oldDrive, newDrive, sheetId);

      // Verify the new owner actually took effect before logging success.
      const after = await classify(oldDrive, sheetId, oldOwnerEmail);
      if (after.bucket !== "done") {
        throw new Error(`transfer not confirmed, owner is ${after.ownerEmail}`);
      }

      await appendLog({ sheetId, companyId: row.id, status: "transferred" });
      counts.transferred++;
      console.log(`✓ Transferred ${sheetId} (${row.name}) [${counts.transferred}]`);
    } catch (error) {
      counts.failed++;
      await appendLog({ sheetId, companyId: row.id, status: "failed", error: error.message });
      console.error(`✗ Failed ${sheetId} (${row.name}): ${error.message}`);
      await sleep(PERMISSION_SLEEP_MS);
    }
  }

  console.log(`\nMigration run complete: ${JSON.stringify(counts)}. Log: ${LOG_PATH}`);
}

function getArg(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? null : process.argv[index + 1];
}

async function main() {
  const mode = process.argv.includes("--audit") ? "audit" : process.argv.includes("--migrate") ? "migrate" : null;
  if (!mode) {
    console.log("Usage: node google-sheets/migrate-sheet-ownership.js --audit | --migrate [--limit N] [--ids file]");
    process.exit(1);
  }

  const oldAuth = await authorize(OLD_TOKEN_PATH);
  const oldDrive = google.drive({ version: "v3", auth: oldAuth });
  const oldOwnerEmail = await whoAmI(oldDrive);
  console.log(`Old owner: ${oldOwnerEmail}`);

  if (oldOwnerEmail === NEW_OWNER_EMAIL) {
    throw new Error(`${OLD_TOKEN_PATH} belongs to ${NEW_OWNER_EMAIL} — expected the current owner's token.`);
  }

  let newDrive = null;
  if (mode === "migrate") {
    const newAuth = await authorize(NEW_TOKEN_PATH);
    newDrive = google.drive({ version: "v3", auth: newAuth });
    const newOwnerEmail = await whoAmI(newDrive);
    console.log(`New owner: ${newOwnerEmail}`);
    if (newOwnerEmail !== NEW_OWNER_EMAIL) {
      throw new Error(`${NEW_TOKEN_PATH} belongs to ${newOwnerEmail} — expected ${NEW_OWNER_EMAIL}.`);
    }
  }

  const rows = await getSheetRows(getArg("--ids"));
  console.log(`${rows.length} sheet(s) to process.\n`);

  if (mode === "audit") {
    await audit(oldDrive, oldOwnerEmail, rows);
  } else {
    const limit = parseInt(getArg("--limit"), 10) || 0;
    await migrate(oldDrive, newDrive, oldOwnerEmail, rows, limit);
  }
}

main()
  .catch((error) => {
    console.error(`Error in main function: ${error.message}`, error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
