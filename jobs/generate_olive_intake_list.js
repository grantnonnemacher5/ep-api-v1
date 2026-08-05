require("dotenv").config();

const axios = require("axios");
const path = require("path");
const { createObjectCsvWriter } = require("csv-writer");

EXCLUDED_WEBSITE_REGEXES = [
    /capturis/i,
    /consumersenergy\.com/i
]

// ── axiosAuth ────────────────────────────────────────────────────────────────
const baseUrl = "https://api.energyprint.com/";

const axiosAuth = () => {
    const token = process.env.ADMIN_JWT;
    return axios.create({
        baseURL: baseUrl,
        timeout: 300000,
        headers: {
            Accept: "application/json",
            Authorization: token,
        },
    });
};

// ── Throttle filter ──────────────────────────────────────────────────────────
// Returns true if the account should be INCLUDED in the output.
function passesThrottle(daysPastEstimate) {
    const d = daysPastEstimate;

    // Drop anything below -1
    if (d < -1) return false;

    // Apply throttle tiers from most-restrictive to least-restrictive
    if (d > 100) return d % 30 === 0;
    if (d > 60)  return d % 15 === 0;
    if (d > 30)  return d % 7  === 0;
    if (d > 10)  return d % 3  === 0;

    return true; // -1 through 10 inclusive — always include
}

// ── Date helper ──────────────────────────────────────────────────────────────
function todayAsYYYYMMDD() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm   = String(now.getMonth() + 1).padStart(2, "0");
    const dd   = String(now.getDate()).padStart(2, "0");
    return `${yyyy}${mm}${dd}`;
}

// ── CLI / env parsing ────────────────────────────────────────────────────────
// Supports both --flag value style CLI args and env vars (CLI takes precedence).
//
// Examples:
//   node generate_olive_intake_list.js \
//       --sources "EP Manual,EP Olive" --filter all --order priority \
//       --title manual_run --skip-throttle
//
//   SOURCES="EP Manual,EP Olive" FILTER=all ORDER=priority TITLE=manual_run \
//       SKIP_THROTTLE=1 node generate_olive_intake_list.js
//
function parseCliArgs(argv) {
    const out = {};
    for (let i = 2; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith("--")) continue;
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
            out[key] = next;
            i++;
        } else {
            out[key] = true;
        }
    }
    return out;
}

function resolveConfig() {
    const cli = parseCliArgs(process.argv);

    const sourcesRaw = cli.sources ?? process.env.SOURCES;
    const sources = sourcesRaw
        ? sourcesRaw.split(",").map((s) => s.trim()).filter(Boolean)
        : ["EP Manual", "EP Olive"];

    const filter = cli.filter ?? process.env.FILTER ?? "all";
    const order  = cli.order  ?? process.env.ORDER  ?? undefined;
    const title  = cli.title  ?? process.env.TITLE  ?? undefined;

    const skipThrottleRaw = cli["skip-throttle"] ?? process.env.SKIP_THROTTLE;
    const skipThrottle = skipThrottleRaw === true
        || /^(1|true|yes|on)$/i.test(String(skipThrottleRaw ?? ""));

    return { sources, filter, order, title, skipThrottle };
}

// Make a filename-safe slug for the optional title suffix
function slugifyTitle(t) {
    return String(t)
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
    const api = axiosAuth();

    const { sources, filter, order, title, skipThrottle } = resolveConfig();

    const requestBody = { sources, filter };
    if (order !== undefined) requestBody.order = order;

    console.log("Fetching scraped bill queue with params:", JSON.stringify(requestBody));
    if (title) console.log(`Filename title suffix: "${title}"`);
    if (skipThrottle) console.log("Throttle filter: SKIPPED (passesThrottle bypassed)");

    const r = await api.post("/admin/scraped_bill_queue", requestBody);

    const accounts = r.data.results;
    console.log(`Received ${accounts.length} accounts.`);

    // Filter
    const filtered = accounts.filter((acct) =>
        (skipThrottle || passesThrottle(acct["Days Past Estimate"]))
        && !EXCLUDED_WEBSITE_REGEXES.some(rgx => rgx.test(acct["online_access_url"]))
    );
    console.log(`${filtered.length} accounts remain after filtering${skipThrottle ? "" : "/throttling"}.`);

    // Build output path
    const dateStr     = todayAsYYYYMMDD();
    const titleSuffix = title ? `_${slugifyTitle(title)}` : "";
    const fileName    = `olive_intake_list_${dateStr}${titleSuffix}.csv`;
    const outputDir   = path.resolve(__dirname, "../olive_intake_lists");
    const outputPath  = path.join(outputDir, fileName);

    // CSV columns — mirror the fields in the returned objects, plus a Status column
    const csvWriter = createObjectCsvWriter({
        path: outputPath,
        header: [
            { id: "Days Past Estimate",              title: "Days Past Estimate" },
            { id: "acct_num",                        title: "acct_num" },
            { id: "meter_nums",                      title: "meter_nums" },
            { id: "Utility",                         title: "Utility" },
            { id: "utility_company_id",              title: "utility_company_id" },
            { id: "online_access_url",               title: "online_access_url" },
            { id: "online_access_username",          title: "online_access_username" },
            { id: "online_access_password",          title: "online_access_password" },
            { id: "2-Factor Notes",                  title: "2-Factor Notes" },
            { id: "Locating Instructions",           title: "Locating Instructions" },
            { id: "online_follow_up_date",           title: "online_follow_up_date" },
            { id: "last_online_check_at",            title: "last_online_check_at" },
            { id: "auto_process_in_invoyage",        title: "auto_process_in_invoyage" },
            { id: "invoice_requires_manual_processing", title: "invoice_requires_manual_processing" },
            { id: "history_complete",                title: "history_complete" },
            { id: "utility_account_id",              title: "utility_account_id" },
            { id: "data_start_date",                 title: "data_start_date" },
            { id: "id",                              title: "id" },
            { id: "utility_meter_id",                title: "utility_meter_id" },
            { id: "latest_utility_bill_id",          title: "latest_utility_bill_id" },
            { id: "latest_invoice_date",             title: "latest_invoice_date" },
            { id: "delivery_method",                 title: "delivery_method" },
            { id: "billing_status",                  title: "billing_status" },
            { id: "Estimated Next Invoice Date",     title: "Estimated Next Invoice Date" },
            { id: "Energy Type",                     title: "Energy Type" },
            { id: "Status",                          title: "Status" },
        ],
    });

    // Add empty Status field to each record
    const records = filtered.map((acct) => ({ ...acct, Status: "" }));

    if (!records.length) return

    await csvWriter.writeRecords(records);
    console.log(`CSV written to: ${outputPath}`);
}

main().catch((err) => {
    console.error("Error:", err.message || err);
    process.exit(1);
});
