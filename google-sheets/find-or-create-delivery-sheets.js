const deliveries = require("../companies/deliveries");
const db = require("../data/db-config");
const { sleep } = require("../helpers/appHelpers");
const { getCompanyProperties } = require("../utility-account-meters/utility-account-meter-model");
const { getApiClients } = require("./sheetsApiPromise"); // Adjust path to auth.js

const templateSheetId = "10NnULXLM6is-hT6-6cxw0Z3Jq0KN8Qhvd9DHinj6Rbo";

async function copyTemplateSheet(driveApi, newTitle) {
  try {
    const copyResponse = await driveApi.files.copy({
      fileId: templateSheetId,
      requestBody: {
        name: newTitle,
      },
      fields: 'id',
    });
    return copyResponse.data.id;
  } catch (error) {
    console.error(`Error copying template sheet: ${error.message}`, error);
    throw error;
  }
}

// Drive API write quota is 1000 requests / 100s / user (~10/sec).
// Keep a small buffer between permission writes to avoid 403 rate-limit errors.
const PERMISSION_SLEEP_MS = 1500;

async function hasAnyoneWithLinkPermission(driveApi, fileId) {
  try {
    const res = await driveApi.permissions.list({
      fileId,
      fields: 'permissions(id,type,role)',
    });
    const perms = res.data.permissions || [];
    return perms.some(p => p.type === 'anyone' && (p.role === 'reader' || p.role === 'writer' || p.role === 'commenter'));
  } catch (error) {
    console.error(`Error listing permissions for ${fileId}: ${error.message}`);
    throw error;
  }
}

async function setAnyoneWithLinkCanView(driveApi, fileId) {
  try {
    await driveApi.permissions.create({
      fileId,
      requestBody: {
        role: 'reader',
        type: 'anyone',
        allowFileDiscovery: false,
      },
    });
  } catch (error) {
    // If a similar "anyone" permission already exists, Drive may reject duplicates.
    // Treat that as success; otherwise rethrow.
    const reason = error?.errors?.[0]?.reason || '';
    if (reason === 'duplicate' || /already exists/i.test(error.message || '')) {
      return;
    }
    console.error(`Error setting "Anyone with link" on ${fileId}: ${error.message}`, error);
    throw error;
  }
}

async function backfillExistingSheetPermissions(driveApi) {
  const companies = await db("companies")
    .whereNotNull("google_sheet_id")
    .where({ status: "Active" });

  if (!companies.length) {
    console.log("No existing sheets to backfill permissions for.");
    return;
  }

  console.log(`Backfilling "Anyone with link can view" on ${companies.length} existing sheet(s)...`);

  for (const company of companies) {
    const fileId = company.google_sheet_id;
    try {
      const alreadySet = await hasAnyoneWithLinkPermission(driveApi, fileId);
      await sleep(PERMISSION_SLEEP_MS);

      if (alreadySet) {
        console.log(`✓ ${company.name} (${fileId}) already shared with anyone-with-link.`);
        continue;
      }

      await setAnyoneWithLinkCanView(driveApi, fileId);
      console.log(`✓ Updated permission for ${company.name} (${fileId}).`);
      await sleep(PERMISSION_SLEEP_MS);
    } catch (error) {
      console.error(`✗ Failed permission backfill for ${company.name} (${fileId}): ${error.message}`);
      // Continue with the rest rather than aborting the whole job.
      await sleep(PERMISSION_SLEEP_MS);
    }
  }

  console.log("Permission backfill complete.");
}

async function updateSheetProperties(sheetsApi, spreadsheetId, newTitle) {
  try {
    await sheetsApi.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [
          {
            updateSpreadsheetProperties: {
              properties: { title: newTitle },
              fields: 'title',
            },
          },
        ],
      },
    });
  } catch (error) {
    console.error(`Error updating sheet properties for ${spreadsheetId}: ${error.message}`, error);
    throw error;
  }
}

async function main() {
  try {
    // Get authenticated API clients
    const { sheetsApi, driveApi } = await getApiClients();

    // First pass: ensure every existing sheet is shared "Anyone with link can view".
    await backfillExistingSheetPermissions(driveApi);

    // Fetch active companies without a Google Sheet ID
    const companies = await db("companies")
      .whereNull("google_sheet_id")
      .where({ status: "Active" });

    if (!companies.length) {
      console.log("No active companies without Google Sheet IDs found.");
      return;
    }

    for (let company of companies) {
      
      const properties = await getCompanyProperties(company.id);
      if (!properties.filter(p => ["Onboarding", "Active", "Static"].includes(p.status)).length) {
        console.log(`No properties found for company ${company.name} (ID: ${company.id}). Skipping.`);
        continue;
      }

      await sleep(20000)

      const newSheetTitle = `${company.name} Data Delivery`;

      // Copy the template sheet
      const newSheetId = await copyTemplateSheet(driveApi, newSheetTitle);

      // Update sheet title
      await updateSheetProperties(sheetsApi, newSheetId, newSheetTitle);

      // Share "Anyone with the link can view" (template's permissions are NOT copied by drive.files.copy)
      await setAnyoneWithLinkCanView(driveApi, newSheetId);

      // Update database
      await db("companies")
        .where({ id: company.id })
        .update({ google_sheet_id: newSheetId });

      console.log(`Created sheet "${newSheetTitle}" with ID ${newSheetId} for company ${company.name} (ID: ${company.id})`);
    }
    console.log("Completed processing all companies.");
  } catch (error) {
    if (error.message.includes("No token found")) {
      console.log(`Authorization required: ${error.message}`);
    } else {
      console.error(`Error in main function: ${error.message}`, error);
    }
    throw error;
  }
  process.exit();
}

main();