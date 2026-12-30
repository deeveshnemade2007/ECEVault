require("dotenv").config();
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const BUCKET = "ecevault-files";
const COOKIE = "ecevault_session";
const SESSION_MS = 8 * 60 * 60 * 1000;
const MAX_FILE_SIZE = 50 * 1024 * 1024;

let cachedDb = null;

function getConfig() {
    const supabaseUrl = process.env.SUPABASE_URL || "";
    const supabaseKey = process.env.SUPABASE_SECRET_KEY || "";
    const password = process.env.ADMIN_PASSWORD || "";
    const sessionSecret = process.env.SESSION_SECRET || `${password}:${supabaseKey}`;
    return { supabaseUrl, supabaseKey, password, sessionSecret };
}

function getDb() {
    if (cachedDb) return cachedDb;

    const { supabaseUrl, supabaseKey } = getConfig();
    if (!supabaseUrl || !supabaseKey) {
        throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY environment variable.");
    }

    const parsedUrl = new globalThis.URL(supabaseUrl);
    if (parsedUrl.protocol !== "https:") {
        throw new Error("Supabase URL must use HTTPS.");
    }

    cachedDb = createClient(supabaseUrl, supabaseKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    });
    return cachedDb;
}

function json(res, data, status = 200, headers = {}) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
        "Cache-Control": "no-store",
        ...headers
    });
    res.end(body);
}

function readBody(req, limit = MAX_FILE_SIZE) {
    if (req.body !== undefined) {
        if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
        if (typeof req.body === "string") return Promise.resolve(Buffer.from(req.body, "utf8"));
        if (typeof req.body === "object") return Promise.resolve(Buffer.from(JSON.stringify(req.body), "utf8"));
    }

    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        let failed = false;

        req.on("data", chunk => {
            size += chunk.length;
            if (size > limit) {
                failed = true;
                reject(Object.assign(new Error("Request too large"), { statusCode: 413 }));
                req.destroy();
            } else {
                chunks.push(chunk);
            }
        });

        req.on("end", () => {
            if (!failed) resolve(Buffer.concat(chunks));
        });

        req.on("error", error => {
            if (!failed) reject(error);
        });
    });
}

function getCookies(req) {
    const result = {};
    for (const item of (req.headers.cookie || "").split(";")) {
        const index = item.indexOf("=");
        if (index < 0) continue;
        try {
            result[item.slice(0, index).trim()] = decodeURIComponent(item.slice(index + 1).trim());
        } catch {}
    }
    return result;
}

function signToken(exp, secret) {
    const payload = String(exp);
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    return `${payload}.${sig}`;
}

function verifyToken(token, secret) {
    if (!token || !secret) return false;
    const parts = token.split(".");
    if (parts.length !== 2) return false;

    const [payload, sig] = parts;
    const exp = Number(payload);
    if (!Number.isFinite(exp) || exp <= Date.now()) return false;

    const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isAdmin(req) {
    const { sessionSecret } = getConfig();
    const token = getCookies(req)[COOKIE];
    return verifyToken(token, sessionSecret);
}

function requireAdmin(req, res) {
    if (isAdmin(req)) return true;
    json(res, { error: "Admin login required" }, 401);
    return false;
}

function cookieFlags(req) {
    const isHttps =
        req.headers["x-forwarded-proto"] === "https" ||
        process.env.VERCEL === "1";
    return `HttpOnly; ${isHttps ? "Secure; " : ""}SameSite=Lax; Path=/`;
}

function fileForFrontend(file) {
    return {
        id: file.id,
        name: file.name,
        semId: file.sem_id,
        subject: file.subject,
        category: file.category,
        size: Number(file.size || 0),
        mimeType: file.mime_type || "application/octet-stream",
        date: file.created_at,
        desc: file.description || ""
    };
}

async function removeStoredFiles(db, paths) {
    if (!paths.length) return;
    const { error } = await db.storage.from(BUCKET).remove(paths);
    if (error) throw error;
}

async function handleApi(req, res) {
    let url;
    try {
        url = new URL(req.url, "http://localhost");
    } catch {
        return json(res, { error: "Invalid URL" }, 400);
    }

    const route = url.pathname;
    const method = req.method;

    if (method === "OPTIONS") {
        res.writeHead(204);
        return res.end();
    }

    try {
        const db = getDb();
        const { password, sessionSecret } = getConfig();

        // Return subjects and file metadata.
        if (route === "/api/data" && method === "GET") {
            const [subjectsResult, filesResult] = await Promise.all([
                db.from("subjects").select("sem_id,name").order("sem_id").order("name"),
                db.from("files").select("*").order("created_at", { ascending: false })
            ]);

            if (subjectsResult.error) throw subjectsResult.error;
            if (filesResult.error) throw filesResult.error;

            const subjects = {};
            for (const row of subjectsResult.data || []) {
                if (!subjects[row.sem_id]) subjects[row.sem_id] = [];
                subjects[row.sem_id].push(row.name);
            }

            const files = [];
            const syllabi = {};
            for (const row of filesResult.data || []) {
                const formatted = fileForFrontend(row);
                if (row.subject === "__SYLLABUS__") {
                    if (!syllabi[row.sem_id]) {
                        syllabi[row.sem_id] = formatted;
                    }
                } else {
                    files.push(formatted);
                }
            }

            return json(res, {
                subjects,
                files,
                syllabi
            });
        }

        // Admin login.
        if (route === "/api/admin/login" && method === "POST") {
            if (!password) {
                return json(res, { error: "ADMIN_PASSWORD is not configured on the server" }, 500);
            }

            const body = JSON.parse((await readBody(req, 16384)).toString("utf8") || "{}");
            const supplied = Buffer.from(String(body.password || ""));
            const expected = Buffer.from(password);

            const valid = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
            if (!valid) {
                return json(res, { error: "Incorrect password" }, 401);
            }

            const token = signToken(Date.now() + SESSION_MS, sessionSecret);
            return json(res, { success: true }, 200, {
                "Set-Cookie": `${COOKIE}=${token}; ${cookieFlags(req)}; Max-Age=28800`
            });
        }

        // Admin logout.
        if (route === "/api/admin/logout" && method === "POST") {
            return json(res, { success: true }, 200, {
                "Set-Cookie": `${COOKIE}=; ${cookieFlags(req)}; Max-Age=0`
            });
        }

        if (route === "/api/admin/session" && method === "GET") {
            return json(res, { authenticated: isAdmin(req) });
        }

        // Step 1 of direct upload: generate a signed upload URL for Supabase Storage.
        if (route === "/api/upload/init" && method === "POST") {
            if (!requireAdmin(req, res)) return;

            const body = JSON.parse((await readBody(req, 65536)).toString("utf8") || "{}");
            const name = String(body.name || "").trim();
            const subject = String(body.subject || "").trim();
            const semId = String(body.semId || "").trim();
            const size = Number(body.size || 0);

            if (!name || !subject || !semId) {
                return json(res, { error: "Missing filename, subject, or semester" }, 400);
            }
            if (size > MAX_FILE_SIZE) {
                return json(res, { error: "File too large. Maximum upload size is 50 MB." }, 413);
            }

            const id = Date.now().toString(36) + "-" + crypto.randomBytes(12).toString("hex");
            const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(id);
            if (error) throw error;

            return json(res, {
                id,
                signedUrl: data.signedUrl,
                token: data.token,
                path: data.path
            });
        }

        // Step 2 of direct upload: save file metadata after uploading to Supabase Storage.
        if (route === "/api/upload/complete" && method === "POST") {
            if (!requireAdmin(req, res)) return;

            const body = JSON.parse((await readBody(req, 65536)).toString("utf8") || "{}");
            const id = String(body.id || "").trim();
            const name = String(body.name || "file").trim();
            const semId = String(body.semId || "").trim();
            const subject = String(body.subject || "").trim();
            const category = String(body.category || "Other").trim();
            const description = String(body.desc || "");
            const mimeType = String(body.mimeType || "application/octet-stream");
            const size = Number(body.size || 0);

            if (!id || !name || !subject || !semId) {
                return json(res, { error: "Missing required file metadata" }, 400);
            }

            if (subject === "__SYLLABUS__") {
                const { data: oldSyllabi } = await db
                    .from("files")
                    .select("id,storage_path")
                    .eq("sem_id", semId)
                    .eq("subject", "__SYLLABUS__");

                if (oldSyllabi && oldSyllabi.length > 0) {
                    await removeStoredFiles(db, oldSyllabi.map(s => s.storage_path)).catch(() => {});
                    await db.from("files").delete().eq("sem_id", semId).eq("subject", "__SYLLABUS__");
                }
            }

            const { error: insertError } = await db.from("files").insert({
                id,
                name,
                sem_id: semId,
                subject,
                category,
                description,
                mime_type: mimeType,
                size,
                storage_path: id
            });

            if (insertError) {
                await db.storage.from(BUCKET).remove([id]).catch(() => {});
                throw insertError;
            }

            return json(res, { success: true, id });
        }

        // Legacy direct upload endpoint (works for files <= 4.5 MB on Vercel).
        if (route === "/api/upload" && method === "POST") {
            if (!requireAdmin(req, res)) return;

            const name = decodeURIComponent(req.headers["x-file-name"] || "file");
            const subject = decodeURIComponent(req.headers["x-subject"] || "");
            const semId = String(req.headers["x-semid"] || "");
            const category = decodeURIComponent(req.headers["x-category"] || "Other");
            const description = decodeURIComponent(req.headers["x-desc"] || "");
            const mimeType = String(req.headers["x-mime"] || "application/octet-stream");
            const declaredSize = Number.parseInt(req.headers["x-size"] || "0", 10) || 0;

            if (!name || !subject || !semId) {
                return json(res, { error: "Missing filename, subject, or semester" }, 400);
            }

            const buffer = await readBody(req);
            if (!buffer.length) {
                return json(res, { error: "Empty file" }, 400);
            }

            const id = Date.now().toString(36) + "-" + crypto.randomBytes(12).toString("hex");
            const { error: uploadError } = await db.storage.from(BUCKET).upload(id, buffer, {
                contentType: mimeType,
                upsert: false
            });
            if (uploadError) throw uploadError;

            const { error: insertError } = await db.from("files").insert({
                id,
                name,
                sem_id: semId,
                subject,
                category,
                description,
                mime_type: mimeType,
                size: declaredSize || buffer.length,
                storage_path: id
            });

            if (insertError) {
                await db.storage.from(BUCKET).remove([id]);
                throw insertError;
            }

            return json(res, { success: true, id });
        }

        // Return a short-lived signed URL JSON for in-app document/Office viewers.
        const viewUrlMatch = route.match(/^\/api\/view-url\/([^/]+)$/);
        if (viewUrlMatch && method === "GET") {
            const id = decodeURIComponent(viewUrlMatch[1]);

            const { data: file, error } = await db.from("files").select("*").eq("id", id).maybeSingle();
            if (error) throw error;
            if (!file) return json(res, { error: "File not found" }, 404);

            const { data: signed, error: signError } = await db.storage
                .from(BUCKET)
                .createSignedUrl(file.storage_path, 600);

            if (signError) throw signError;

            return json(res, {
                url: signed.signedUrl,
                name: file.name,
                mimeType: file.mime_type || "application/octet-stream"
            });
        }

        // View or download a file via short-lived signed URL (bypasses Vercel 4.5 MB limit).
        const fileActionMatch = route.match(/^\/api\/(view|download)\/([^/]+)$/);
        if (fileActionMatch && method === "GET") {
            const action = fileActionMatch[1];
            const id = decodeURIComponent(fileActionMatch[2]);

            const { data: file, error } = await db.from("files").select("*").eq("id", id).maybeSingle();
            if (error) throw error;
            if (!file) return json(res, { error: "File not found" }, 404);

            const options = action === "download" ? { download: file.name || "file" } : undefined;
            const { data: signed, error: signError } = await db.storage
                .from(BUCKET)
                .createSignedUrl(file.storage_path, 120, options);

            if (signError) throw signError;

            res.writeHead(302, {
                Location: signed.signedUrl,
                "Cache-Control": "private, no-store"
            });
            return res.end();
        }

        // Add a subject.
        if (route === "/api/subject" && method === "POST") {
            if (!requireAdmin(req, res)) return;

            const body = JSON.parse((await readBody(req, 65536)).toString("utf8") || "{}");
            const semId = String(body.semId || "").trim();
            const name = String(body.name || "").trim();

            if (!semId || !name) {
                return json(res, { error: "Missing semId or name" }, 400);
            }

            const { error } = await db.from("subjects").upsert({ sem_id: semId, name }, {
                onConflict: "sem_id,name",
                ignoreDuplicates: true
            });
            if (error) throw error;

            return json(res, { success: true });
        }

        // Delete a file and its metadata.
        const fileDeleteMatch = route.match(/^\/api\/file\/([^/]+)$/);
        if (fileDeleteMatch && method === "DELETE") {
            if (!requireAdmin(req, res)) return;

            const id = decodeURIComponent(fileDeleteMatch[1]);
            const { data: file, error } = await db.from("files").select("id,storage_path").eq("id", id).maybeSingle();
            if (error) throw error;
            if (!file) return json(res, { error: "File not found" }, 404);

            await removeStoredFiles(db, [file.storage_path]);

            const { error: deleteError } = await db.from("files").delete().eq("id", id);
            if (deleteError) throw deleteError;

            return json(res, { success: true });
        }

        // Delete a subject and all files belonging to it.
        const subjectDeleteMatch = route.match(/^\/api\/subject\/([^/]+)\/(.+)$/);
        if (subjectDeleteMatch && method === "DELETE") {
            if (!requireAdmin(req, res)) return;

            const semId = decodeURIComponent(subjectDeleteMatch[1]);
            const subject = decodeURIComponent(subjectDeleteMatch[2]);

            const { data: files, error: selectError } = await db
                .from("files")
                .select("storage_path")
                .eq("sem_id", semId)
                .eq("subject", subject);
            if (selectError) throw selectError;

            await removeStoredFiles(db, (files || []).map(f => f.storage_path));

            const { error: filesError } = await db.from("files").delete().eq("sem_id", semId).eq("subject", subject);
            if (filesError) throw filesError;

            const { error: subjectError } = await db.from("subjects").delete().eq("sem_id", semId).eq("name", subject);
            if (subjectError) throw subjectError;

            return json(res, { success: true });
        }

        return json(res, { error: "API route not found" }, 404);
    } catch (error) {
        console.error("ECEVault API error:", error.message || error);
        const status = error.statusCode || 500;
        return json(res, {
            error: status === 413
                ? "File too large. Maximum upload size is 50 MB."
                : "Server error. Check Vercel function logs."
        }, status);
    }
}

module.exports = handleApi;
module.exports.handleApi = handleApi;
