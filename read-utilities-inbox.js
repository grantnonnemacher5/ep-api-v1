/**
 * read-utilities-inbox.js
 *
 * Reads recent messages from one or more shared Exchange Online mailboxes
 * via Microsoft Graph, using delegated OAuth2 (device code flow + cached
 * refresh token).
 *
 * Default mailboxes:
 *   - utilities@energyprint.com
 *   - requests@energyprint.com
 *   - anastasia.gilday@energyprint.com
 *
 * First run: prints a URL and a user_code. Sign in there once as a user who
 *            can see the target mailbox(es) in Outlook.
 * After that: silently refreshes via cached refresh_token.
 *
 * Entra app registration requirements:
 *   - Authentication: "Allow public client flows" = Yes
 *   - API permissions (Microsoft Graph, Delegated, admin-consented):
 *       Mail.Read
 *       Mail.Read.Shared
 *       offline_access
 *
 * Env vars (in .env):
 *   AZURE_TENANT_ID   (required)
 *   AZURE_CLIENT_ID   (required)
 *   IMAP_MAILBOX      (optional; comma-separated list to override the
 *                      default set of mailboxes)
 *
 * Dependencies (install from ep-api-v1/):
 *     npm install axios
 *
 * All mailboxes are merged into a single output JSON file (default:
 * inbox-utilities_energyprint_com.json). Each message entry carries a
 * `sourceMailbox` field so the origin mailbox is still traceable. Messages
 * are sorted newest-first across all mailboxes, and any messages older
 * than ~24 hours (by receivedDateTime) are dropped before writing.
 *
 * Usage:
 *     node read-utilities-inbox.js
 *     node read-utilities-inbox.js --mailbox someone@energyprint.com --limit 50
 *     node read-utilities-inbox.js --mailbox a@ep.com,b@ep.com,c@ep.com
 *     node read-utilities-inbox.js --mailbox a@ep.com --mailbox b@ep.com
 *     node read-utilities-inbox.js --out ./combined-inbox.json
 *     node read-utilities-inbox.js --folder "Sent Items"
 *     node read-utilities-inbox.js --saveAttachments ./downloads
 *     node read-utilities-inbox.js --reauth        # forget cached token
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const axios = require("axios");

// ---- CLI args ---------------------------------------------------------------
const args = process.argv.slice(2);
function getArg(name, fallback) {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
}
function getArgAll(name) {
    // Collect every --name VALUE occurrence (supports repeating the flag).
    const out = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === `--${name}` && i + 1 < args.length) {
            out.push(args[i + 1]);
        }
    }
    return out;
}
function hasFlag(name) { return args.includes(`--${name}`); }

const DEFAULT_MAILBOXES = [
    "utilities@energyprint.com",
    "requests@energyprint.com",
    "anastasia.gilday@energyprint.com",
];

// Mailboxes can be supplied by:
//   - One or more --mailbox flags (each value may itself be comma-separated)
//   - IMAP_MAILBOX env var (comma-separated)
//   - Otherwise, the DEFAULT_MAILBOXES list above.
function resolveMailboxes() {
    const fromFlags = getArgAll("mailbox");
    const fromEnv = process.env.IMAP_MAILBOX ? [process.env.IMAP_MAILBOX] : [];
    const raw = fromFlags.length > 0
        ? fromFlags
        : (fromEnv.length > 0 ? fromEnv : DEFAULT_MAILBOXES);

    const seen = new Set();
    const flat = [];
    for (const item of raw) {
        for (const part of String(item).split(",")) {
            const mbx = part.trim();
            if (mbx && !seen.has(mbx.toLowerCase())) {
                seen.add(mbx.toLowerCase());
                flat.push(mbx);
            }
        }
    }
    return flat;
}

const MAILBOXES = resolveMailboxes();
const LIMIT = parseInt(getArg("limit", "20"), 10);
const FOLDER = getArg("folder", null); // null = default Inbox via /messages endpoint
// All mailboxes are combined into a single output file.
const OUTPUT_FILE = getArg(
    "out",
    path.join(__dirname, "inbox-utilities_energyprint_com.json")
);
const TOKEN_CACHE = getArg(
    "tokenCache",
    path.join(__dirname, ".graph-token-cache.json")
);
const SAVE_ATTACHMENTS_DIR = getArg("saveAttachments", null);

const TENANT_ID = process.env.AZURE_TENANT_ID;
const CLIENT_ID = process.env.AZURE_CLIENT_ID;
if (!TENANT_ID || !CLIENT_ID) {
    console.error("Missing AZURE_TENANT_ID or AZURE_CLIENT_ID in env.");
    process.exit(1);
}

const SCOPES = [
    "https://graph.microsoft.com/Mail.Read",
    "https://graph.microsoft.com/Mail.Read.Shared",
    "offline_access",
].join(" ");
const TOKEN_URL = `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/token`;
const DEVICECODE_URL = `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/devicecode`;
const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

// ---- Token cache ------------------------------------------------------------
function loadCache() {
    try { return JSON.parse(fs.readFileSync(TOKEN_CACHE, "utf8")); } catch { return null; }
}
function saveCache(obj) {
    fs.writeFileSync(TOKEN_CACHE, JSON.stringify(obj, null, 2), { mode: 0o600 });
}
function clearCache() {
    try { fs.unlinkSync(TOKEN_CACHE); } catch {}
}

// ---- Device code + refresh flows --------------------------------------------
async function deviceCodeFlow() {
    const startRes = await axios.post(
        DEVICECODE_URL,
        new URLSearchParams({ client_id: CLIENT_ID, scope: SCOPES }).toString(),
        { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );
    const { device_code, user_code, verification_uri, interval, expires_in, message } = startRes.data;

    console.log("\n==============================================================");
    console.log(message || `To sign in, visit ${verification_uri} and enter code ${user_code}`);
    console.log("==============================================================\n");

    const deadline = Date.now() + (expires_in * 1000);
    const pollInterval = (interval || 5) * 1000;

    while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, pollInterval));
        try {
            const tokRes = await axios.post(
                TOKEN_URL,
                new URLSearchParams({
                    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
                    client_id: CLIENT_ID,
                    device_code,
                }).toString(),
                { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
            );
            return tokRes.data;
        } catch (err) {
            const data = err.response && err.response.data;
            if (data && data.error === "authorization_pending") continue;
            if (data && data.error === "slow_down") { await new Promise((r) => setTimeout(r, 5000)); continue; }
            throw err;
        }
    }
    throw new Error("Device code expired before user completed sign-in.");
}

async function refreshTokenFlow(refreshToken) {
    const res = await axios.post(
        TOKEN_URL,
        new URLSearchParams({
            grant_type: "refresh_token",
            client_id: CLIENT_ID,
            refresh_token: refreshToken,
            scope: SCOPES,
        }).toString(),
        { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );
    return res.data;
}

async function getAccessToken() {
    if (hasFlag("reauth")) clearCache();

    const cache = loadCache();
    if (cache && cache.access_token && cache.expires_at && cache.expires_at - 60_000 > Date.now()) {
        return { accessToken: cache.access_token, signedInAs: cache.signed_in_as };
    }

    if (cache && cache.refresh_token) {
        try {
            const tok = await refreshTokenFlow(cache.refresh_token);
            const merged = {
                access_token: tok.access_token,
                refresh_token: tok.refresh_token || cache.refresh_token,
                expires_at: Date.now() + (tok.expires_in * 1000),
                signed_in_as: cache.signed_in_as,
            };
            saveCache(merged);
            return { accessToken: merged.access_token, signedInAs: merged.signed_in_as };
        } catch (e) {
            console.warn(
                "Refresh failed, falling back to device code flow:",
                e.response && e.response.data ? e.response.data.error : e.message
            );
        }
    }

    const tok = await deviceCodeFlow();
    let upn = null;
    try {
        const payload = JSON.parse(
            Buffer.from(tok.access_token.split(".")[1], "base64").toString("utf8")
        );
        upn = payload.upn || payload.preferred_username || payload.unique_name;
    } catch {}

    const cacheObj = {
        access_token: tok.access_token,
        refresh_token: tok.refresh_token,
        expires_at: Date.now() + (tok.expires_in * 1000),
        signed_in_as: upn,
    };
    saveCache(cacheObj);
    console.log(`Signed in as ${upn || "(unknown)"}. Refresh token cached at ${TOKEN_CACHE}.`);
    return { accessToken: tok.access_token, signedInAs: upn };
}

// ---- Graph calls ------------------------------------------------------------
async function graphGet(pathAndQuery, accessToken) {
    const url = pathAndQuery.startsWith("http")
        ? pathAndQuery
        : `${GRAPH_BASE}${pathAndQuery}`;
    const res = await axios.get(url, {
        headers: {
            Authorization: `Bearer ${accessToken}`,
            // Asking for text body instead of HTML is simpler to persist.
            Prefer: 'outlook.body-content-type="text"',
        },
    });
    return res.data;
}

async function resolveFolderId(mailbox, folderName, accessToken) {
    // Walk /mailFolders at the top level; Graph also supports well-known names
    // like "Inbox", "SentItems", "Drafts" directly as the id segment.
    const wellKnown = {
        inbox: "inbox",
        "sent items": "sentitems",
        sentitems: "sentitems",
        drafts: "drafts",
        "deleted items": "deleteditems",
        deleteditems: "deleteditems",
        junk: "junkemail",
        "junk email": "junkemail",
        archive: "archive",
    };
    const key = folderName.toLowerCase().trim();
    if (wellKnown[key]) return wellKnown[key];

    // Otherwise, search by displayName.
    const encodedMbx = encodeURIComponent(mailbox);
    const data = await graphGet(
        `/users/${encodedMbx}/mailFolders?$filter=${encodeURIComponent(`displayName eq '${folderName.replace(/'/g, "''")}'`)}&$top=1`,
        accessToken
    );
    if (!data.value || !data.value.length) {
        throw new Error(`Folder "${folderName}" not found on ${mailbox}`);
    }
    return data.value[0].id;
}

async function fetchAttachments(mailbox, messageId, accessToken) {
    const encodedMbx = encodeURIComponent(mailbox);
    const encodedMsg = encodeURIComponent(messageId);
    const data = await graphGet(
        `/users/${encodedMbx}/messages/${encodedMsg}/attachments`,
        accessToken
    );
    return data.value || [];
}

async function downloadFileAttachment(mailbox, messageId, attachmentId, accessToken) {
    const encodedMbx = encodeURIComponent(mailbox);
    const encodedMsg = encodeURIComponent(messageId);
    const encodedAtt = encodeURIComponent(attachmentId);
    const url = `${GRAPH_BASE}/users/${encodedMbx}/messages/${encodedMsg}/attachments/${encodedAtt}/$value`;
    const res = await axios.get(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
        responseType: "arraybuffer",
    });
    return Buffer.from(res.data);
}

function sanitizeFilename(name) {
    return (name || "attachment")
        .replace(/[\\/:*?"<>|]+/g, "_")
        .replace(/\.+$/, "")
        .slice(0, 200);
}

async function fetchMessages(mailbox, folderName, limit, accessToken, sinceIso) {
    const encodedMbx = encodeURIComponent(mailbox);
    const select = [
        "id", "subject", "from", "toRecipients", "ccRecipients",
        "receivedDateTime", "sentDateTime", "hasAttachments",
        "internetMessageId", "conversationId", "isRead", "bodyPreview", "body",
    ].join(",");

    const base = folderName
        ? `/users/${encodedMbx}/mailFolders/${await resolveFolderId(mailbox, folderName, accessToken)}/messages`
        : `/users/${encodedMbx}/mailFolders/inbox/messages`;

    // Push the 24h cutoff server-side when we can — avoids pulling bodies
    // and attachments for messages we're going to throw away anyway.
    const filterParam = sinceIso
        ? `&$filter=${encodeURIComponent(`receivedDateTime ge ${sinceIso}`)}`
        : "";
    const query = `?$top=${limit}&$orderby=receivedDateTime desc&$select=${select}${filterParam}`;
    const data = await graphGet(base + query, accessToken);

    const rawMessages = data.value || [];
    const out = [];
    for (const m of rawMessages) {
        const entry = {
            id: m.id,
            receivedDateTime: m.receivedDateTime,
            sentDateTime: m.sentDateTime,
            from: m.from && m.from.emailAddress
                ? `${m.from.emailAddress.name || ""} <${m.from.emailAddress.address}>`.trim()
                : null,
            to: (m.toRecipients || []).map((r) => r.emailAddress && r.emailAddress.address).filter(Boolean),
            cc: (m.ccRecipients || []).map((r) => r.emailAddress && r.emailAddress.address).filter(Boolean),
            subject: m.subject,
            bodyPreview: m.bodyPreview,
            bodyText: m.body && m.body.contentType === "text" ? m.body.content : null,
            bodyHtml: m.body && m.body.contentType === "html" ? m.body.content : null,
            hasAttachments: m.hasAttachments,
            internetMessageId: m.internetMessageId,
            conversationId: m.conversationId,
            isRead: m.isRead,
            attachments: [],
        };

        if (m.hasAttachments) {
            try {
                const atts = await fetchAttachments(mailbox, m.id, accessToken);
                for (const a of atts) {
                    const meta = {
                        id: a.id,
                        type: a["@odata.type"],    // e.g. #microsoft.graph.fileAttachment
                        name: a.name,
                        contentType: a.contentType,
                        size: a.size,
                        isInline: a.isInline,
                        contentId: a.contentId,
                    };

                    // Save file attachments to disk if requested.
                    if (SAVE_ATTACHMENTS_DIR && a["@odata.type"] === "#microsoft.graph.fileAttachment") {
                        if (!fs.existsSync(SAVE_ATTACHMENTS_DIR)) {
                            fs.mkdirSync(SAVE_ATTACHMENTS_DIR, { recursive: true });
                        }
                        const subdir = path.join(SAVE_ATTACHMENTS_DIR, sanitizeFilename(m.id));
                        if (!fs.existsSync(subdir)) fs.mkdirSync(subdir, { recursive: true });
                        const outPath = path.join(subdir, sanitizeFilename(a.name));
                        try {
                            const buf = await downloadFileAttachment(mailbox, m.id, a.id, accessToken);
                            fs.writeFileSync(outPath, buf);
                            meta.savedTo = outPath;
                        } catch (e) {
                            meta.downloadError = e.message;
                        }
                    }

                    entry.attachments.push(meta);
                }
            } catch (e) {
                entry.attachmentsError = (e.response && e.response.data) || e.message;
            }
        }

        out.push(entry);
    }
    return out;
}

// ---- Main -------------------------------------------------------------------
(async () => {
    if (!MAILBOXES.length) {
        console.error("No mailboxes resolved. Provide --mailbox or set IMAP_MAILBOX.");
        process.exit(1);
    }

    let accessToken, signedInAs;
    try {
        ({ accessToken, signedInAs } = await getAccessToken());
    } catch (err) {
        console.error("Failed to acquire access token:");
        console.error((err && err.response && err.response.data) || err);
        process.exit(1);
    }

    // Skip anything older than ~2 hours. We push this cutoff to Graph as a
    // $filter so we don't waste bandwidth pulling bodies for stale mail, and
    // we also enforce it client-side as a belt-and-suspenders check.
    const CUTOFF_MS = Date.now() - 2 * 60 * 60 * 1000;
    const sinceIso = new Date(CUTOFF_MS).toISOString();

    console.log(
        `Signed in as ${signedInAs || "(unknown user)"}. ` +
        `Reading ${MAILBOXES.length} mailbox(es)${FOLDER ? ` / folder "${FOLDER}"` : ""} ` +
        `since ${sinceIso}: ${MAILBOXES.join(", ")}`
    );

    let failures = 0;
    const combined = [];
    for (const mailbox of MAILBOXES) {
        try {
            console.log(`\n--- ${mailbox} ---`);
            const messages = await fetchMessages(mailbox, FOLDER, LIMIT, accessToken, sinceIso);
            // Tag each message with its source mailbox so the combined file is
            // still traceable back to where each message came from.
            for (const m of messages) m.sourceMailbox = mailbox;
            combined.push(...messages);
            console.log(`Read ${messages.length} message(s) from ${mailbox}`);
        } catch (err) {
            failures += 1;
            console.error(`Failed to read ${mailbox}:`);
            const data = err && err.response && err.response.data;
            console.error(data || err);
            if (data && data.error && data.error.code === "ErrorAccessDenied") {
                console.error(
                    `Access denied on ${mailbox}. The signed-in user may not have ` +
                    "permission. Grant at least Reviewer/Read access in Exchange and retry."
                );
            }
            if (data && data.error && data.error.code === "ErrorItemNotFound") {
                console.error(`Mailbox or folder not found: ${mailbox}${FOLDER ? " / " + FOLDER : ""}`);
            }
            // Continue with the remaining mailboxes rather than aborting the run.
        }
    }

    // Client-side safety net against anything older than 24h that slipped
    // through (e.g. clock skew, missing/invalid receivedDateTime).
    const fresh = combined.filter((m) => {
        const t = m.receivedDateTime ? Date.parse(m.receivedDateTime) : NaN;
        return Number.isFinite(t) && t >= CUTOFF_MS;
    });

    // Sort newest-first across all mailboxes so the combined file reads
    // chronologically the same way a single-mailbox dump did.
    fresh.sort((a, b) => {
        const ta = a.receivedDateTime ? Date.parse(a.receivedDateTime) : 0;
        const tb = b.receivedDateTime ? Date.parse(b.receivedDateTime) : 0;
        return tb - ta;
    });

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(fresh, null, 2));
    console.log(
        `\nSaved ${fresh.length} message(s) from the last 24h ` +
        `(across ${MAILBOXES.length} mailbox(es)) to ${OUTPUT_FILE}`
    );
    const dropped = combined.length - fresh.length;
    if (dropped > 0) {
        console.log(`(Skipped ${dropped} older message(s) returned by the server.)`);
    }

    if (failures > 0) {
        console.error(`Completed with ${failures} failure(s) out of ${MAILBOXES.length} mailbox(es).`);
        process.exit(1);
    }
})();
