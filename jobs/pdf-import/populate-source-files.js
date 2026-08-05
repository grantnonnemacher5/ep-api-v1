

const db = require("../../data/db-config"); // Knex instance
const fs = require("fs").promises; // For async file system operations
const path = require("path"); // For handling file paths
const s3 = require("../../config/s3"); // Your S3 client
const { createObjectCsvWriter } = require("csv-writer");

// Promisify s3.upload for async/await
const { promisify } = require("util");
const uploadS3 = promisify(s3.upload).bind(s3);


async function uploadSourceFile(filePath, utilityBillId, filename) {
  const s3Key = `bill_cache/manual/${utilityBillId}-${filename}`;
  const fileContent = await fs.readFile(filePath);
  const contentType = filename.endsWith(".pdf") ? "application/pdf" : null;

  const uploadParams = {
    Bucket: process.env.S3_BUCKET_NAME || "your-bucket-name",
    Key: s3Key,
    Body: fileContent,
    ContentType: contentType,
  };

  try {
    const data = await uploadS3(uploadParams);
    console.log(`Uploaded ${filename} to S3 at ${s3Key}`, data);
    return data.Location; // S3 URL from the upload response
  } catch (error) {
    console.error(`Error uploading ${filename} to S3:`, error);
    throw error;
  }
}

async function insertBillFile(utilityBillId, filename) {
  const [fileId] = await db("source_bill_files").insert({
    source: "Manual",
    source_bill_id: utilityBillId,
    filename: filename,
    s3_key: `bill_cache/manual/${utilityBillId}-${filename}`,
    created_at: new Date(),
    updated_at: new Date()
  });
  console.log(`Inserted bill file record with ID ${fileId}`);
  return fileId;
}

async function processAccountDir(acctDirPath, account, utility, failedFiles, successfulFiles) {
  const files = await fs.readdir(acctDirPath);

  for (const file of files) {
    const filePath = path.join(acctDirPath, file);
    const match = file.match(/(\d{4}-\d{2}-\d{2})\.pdf$/);
    if (!match) {
      console.log(`Skipping file with invalid format: ${file}`);
      failedFiles.push({
        filePath: filePath,
        reason: "Invalid date format",
        utilityName: utility.name,
        accountNumber: account.acct_num,
        invoiceDate: "N/A"
      });
      continue;
    }

    const invoiceDate = new Date(match[1]);
    // Calculate date range: ±5 days
    const startDate = new Date(invoiceDate);
    startDate.setDate(invoiceDate.getDate() - 3);
    const endDate = new Date(invoiceDate);
    endDate.setDate(invoiceDate.getDate() + 3);

    // Query for bills within the 5-day window
    const existingBills = await db("utility_bills")
      .where({archived: false})
      .where({ utility_account_id: account.id })
      .whereBetween("invoice_date", [
        startDate.toISOString().split("T")[0], // Format as YYYY-MM-DD
        endDate.toISOString().split("T")[0]
      ])

    let utilityBillIds;
    if (existingBills.length) {
      utilityBillIds = existingBills.map(eb => eb.id);
      console.log(`Bills found for ${account.acct_num} near ${match[1]}, using IDs ${utilityBillIds} (actual date: ${existingBills[0].invoice_date})`);
    } else {
      console.log(`No bills found for ${account.acct_num} within 3 days of ${match[1]}`);
      failedFiles.push({
        filePath: filePath,
        reason: "No matching bill within 3 days",
        utilityName: utility.name,
        accountNumber: account.acct_num,
        invoiceDate: match[1]
      });
      continue;
    }

    try {

      // Uncomment these lines when ready to process for real:
      for (let utilityBillId of utilityBillIds) {
        successfulFiles.push({
          filePath: filePath,
          reason: "I'm the best",
          utilityName: utility.name,
          accountNumber: account.acct_num,
          invoiceDate: match[1],
          utility_bill_id: utilityBillId
        });
        await uploadSourceFile(filePath, utilityBillId, file);
        await insertBillFile(utilityBillId, file);
      }
    } catch (error) {
      console.error(`Error processing file ${filePath}:`, error);
      failedFiles.push({
        filePath: filePath,
        reason: `Processing error: ${error.message}`,
        utilityName: utility.name,
        accountNumber: account.acct_num,
        invoiceDate: match[1]
      });
    }
  }
}

async function main(dirName) {
  const failedFiles = []; // Array to track failed PDFs
  const successfulFiles = []; // Array to track saved PDFs

  try {
    // Fetch active utility companies
    const utilities = await db("utility_companies")
      .where({ status: "Active" })
      .select("id", "name");

    if (!utilities.length) {
      console.log("No active utility companies found.");
      return;
    }

    // Fetch active/onboarding account numbers
    const acctNums = await db("utility_accounts")
      .whereIn("status", ["Active", "Onboarding"])
      .pluck("acct_num");

    if (!acctNums.length) {
      console.log("No active or onboarding accounts found.");
      return;
    }

    const baseDir = path.resolve(dirName);
    const clientEntries = await fs.readdir(baseDir, { withFileTypes: true });

    // Level 1: Client directories (e.g., "Bellin Health")
    for (const clientEntry of clientEntries) {
      if (!clientEntry.isDirectory()) continue;

      const clientDirPath = path.join(baseDir, clientEntry.name);
      const locationEntries = await fs.readdir(clientDirPath, { withFileTypes: true });

      // Level 2: Location directories (e.g., "Bellin College")
      for (const locationEntry of locationEntries) {
        if (!locationEntry.isDirectory()) continue;

        const locationDirPath = path.join(clientDirPath, locationEntry.name);
        const historyEntries = await fs.readdir(locationDirPath, { withFileTypes: true });

        // Level 3: Histories directory
        const historiesEntry = historyEntries.find(
          (entry) => entry.isDirectory() && entry.name === "Histories"
        );
        let utilityEntries, historiesDirPath;
        if (!historiesEntry) {
          console.log(`No "Histories" folder found in ${locationDirPath}`);
          utilityEntries = await fs.readdir(locationDirPath, { withFileTypes: true });;
        } else {
          historiesDirPath = path.join(locationDirPath, "Histories");
          utilityEntries = await fs.readdir(historiesDirPath, { withFileTypes: true });

        }


        // Level 4: Utility directories (e.g., "Wisconsin Public Service")
        for (const utilityEntry of utilityEntries) {
          if (!utilityEntry.isDirectory()) continue;

          const utilityName = utilityEntry.name;
          const utility = utilities.find((u) => u.name === utilityName);

          if (!utility) {
            console.log(`No matching utility found for directory: ${utilityName}`);
            continue;
          }

          const utilityDirPath = path.join(historiesDirPath || locationDirPath, utilityName);
          const acctEntries = await fs.readdir(utilityDirPath, { withFileTypes: true });

          // Level 5: Account directories (e.g., "0418523270-00001")
          for (const acctEntry of acctEntries) {
            if (!acctEntry.isDirectory()) continue;

            const acctNum = acctEntry.name;
            const account = await db("utility_accounts")
              .where({ utility_company_id: utility.id, acct_num: acctNum })
              .first();

            if (!account) {
              console.log(`No matching account found for ${acctNum} under ${utilityName}`);
              continue;
            }

            const acctDirPath = path.join(utilityDirPath, acctNum);
            await processAccountDir(acctDirPath, account, utility, failedFiles, successfulFiles);
          }
        }
      }
    }

    console.log("Processing complete.");
  } catch (error) {
    console.error("Error in main:", error);
  }

  if (failedFiles.length > 0) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const csvFilePath = `failed_uploads_${timestamp}.csv`;
    const csvWriter = createObjectCsvWriter({
      path: csvFilePath,
      header: [
        { id: "filePath", title: "File Path" },
        { id: "reason", title: "Reason" },
        { id: "utilityName", title: "Utility Name" },
        { id: "accountNumber", title: "Account Number" },
        { id: "invoiceDate", title: "Invoice Date" }  // Add new header
      ],
    });
    await csvWriter.writeRecords(failedFiles);
    console.log(`Wrote failed uploads to ${csvFilePath}`);
  }
  if (successfulFiles.length > 0) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const csvFilePath = `successful_uploads_${timestamp}.csv`;
    const csvWriter = createObjectCsvWriter({
      path: csvFilePath,
      header: [
        { id: "filePath", title: "File Path" },
        { id: "reason", title: "Reason" },
        { id: "utilityName", title: "Utility Name" },
        { id: "accountNumber", title: "Account Number" },
        { id: "invoiceDate", title: "Invoice Date" },
        { id: "utility_bill_id", title: "Utility Bill Id" }  // Add new header
      ],
    });
    await csvWriter.writeRecords(successfulFiles);
    console.log(`Wrote successful uploads to ${csvFilePath}`);
  }
}



main(process.argv[2]).catch(console.error);