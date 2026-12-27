// Zero-dependency local server for the Forms.md playground.
//   node playground/server.mjs   ->  http://localhost:4321
//
// GET  /                 the kitchen-sink form (playground/index.html)
// GET  /dist/...         the repo's built Forms.md CSS/JS
// GET  /api/data         sample JSON the form reads via the `getUrl` setting
// POST /api/submit       receives submissions (multipart form data), stores them
// GET  /submissions      view everything that was submitted
// POST /api/clear        wipe stored submissions

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const store = path.join(here, "submissions.json");
const PORT = Number(process.env.PORT) || 4321;
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".svg", ".json", ".txt"]);

const readBodyLimited = async (req) => {
	const chunks = [];
	let total = 0;
	for await (const chunk of req) {
		total += chunk.length;
		if (total > MAX_BODY_BYTES) {
			const err = new Error("Payload too large");
			err.status = 413;
			throw err;
		}
		chunks.push(chunk);
	}
	return Buffer.concat(chunks);
};

const types = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".svg": "image/svg+xml",
	".json": "application/json",
	".map": "application/json",
	".txt": "text/plain; charset=utf-8",
};

const readStore = () => {
	try {
		return JSON.parse(fs.readFileSync(store, "utf8"));
	} catch {
		return [];
	}
};

const json = (res, status, body) => {
	res.writeHead(status, { "Content-Type": "application/json" });
	res.end(JSON.stringify(body));
};

const escapeHtml = (s) =>
	String(s).replace(
		/[&<>"]/g,
		(c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
	);

// Only serve files from these folders, never anything else in the repo.
const serveStatic = (req, res, urlPath) => {
	const rel =
		urlPath === "/"
			? "playground/index.html"
			: urlPath === "/builder" || urlPath === "/builder/"
				? "playground/builder.html"
				: urlPath.slice(1);
	const requested = path.resolve(repoRoot, rel);
	const notFound = () => res.writeHead(404).end("Not found");
	if (!fs.existsSync(requested)) {
		return notFound();
	}
	// Resolve symlinks and the on-disk letter case (macOS/Windows file systems
	// are case-insensitive, so /playground/SUBMISSIONS.JSON is the same file).
	let file;
	try {
		file = fs.realpathSync.native(requested);
	} catch {
		return notFound();
	}
	const realRoot = fs.realpathSync.native(repoRoot);
	const realStore = fs.existsSync(store)
		? fs.realpathSync.native(store)
		: store;
	const lower = (v) => v.toLowerCase();
	const allowed = ["dist", "playground"].some((d) =>
		lower(file).startsWith(lower(path.join(realRoot, d) + path.sep)),
	);
	const ext = lower(path.extname(file));
	const base = lower(path.basename(file));
	if (
		!allowed ||
		lower(file) === lower(realStore) ||
		base === "submissions.json" ||
		base.startsWith(".") ||
		ext === ".mjs" ||
		ext === ".cjs" ||
		fs.statSync(file).isDirectory()
	) {
		return notFound();
	}
	const headers = {
		"Content-Type": types[ext] || "application/octet-stream",
		"Cache-Control": "no-store",
		"Vary": "Accept-Encoding",
	};
	const acceptsGzip = /\bgzip\b/i.test(req.headers["accept-encoding"] || "");
	if (acceptsGzip && COMPRESSIBLE.has(ext)) {
		const compressed = zlib.gzipSync(fs.readFileSync(file));
		headers["Content-Encoding"] = "gzip";
		headers["Content-Length"] = String(compressed.length);
		res.writeHead(200, headers).end(compressed);
		return;
	}
	res.writeHead(200, headers);
	fs.createReadStream(file).pipe(res);
};

const handleSubmit = async (req, res) => {
	const bodyBuf = await readBodyLimited(req);
	const request = new Request("http://localhost/api/submit", {
		method: "POST",
		headers: req.headers,
		body: bodyBuf,
	});
	const form = await request.formData();

	const fields = {};
	for (const [key, value] of form.entries()) {
		const v =
			typeof value === "string"
				? value
				: { file: value.name, type: value.type, bytes: value.size };
		if (key in fields) {
			fields[key] = [].concat(fields[key], v);
		} else {
			fields[key] = v;
		}
	}

	// Lets you see how Forms.md renders server-side validation errors.
	if (fields.simulateError === "Yes, show me an error") {
		console.log("\n[submit] returning a simulated 422 error");
		return json(res, 422, {
			errors: [
				{
					field: "simulateError",
					message: "This is a simulated server-side error.",
				},
				{ message: 'Pick "No" and continue to submit for real.' },
			],
		});
	}

	const isFinal = fields._end === "true";
	const entry = {
		receivedAt: new Date().toISOString(),
		final: isFinal,
		fields,
	};
	const all = readStore();
	all.push(entry);
	fs.writeFileSync(store, JSON.stringify(all, null, 2));

	console.log(
		`\n[submit] ${isFinal ? "FINAL" : "partial (slide post)"} response ${fields._rid}`,
	);
	console.log(JSON.stringify(fields, null, 2));
	json(res, 200, { ok: true });
};

const submissionsPage = (res) => {
	const all = readStore().slice().reverse();
	const rows = all
		.map(
			(s, i) => `<section>
  <h2>#${all.length - i} · ${s.final ? "final submit" : "partial (slide post)"} · ${escapeHtml(s.receivedAt)}</h2>
  <table>${Object.entries(s.fields)
		.map(
			([k, v]) =>
				`<tr><th>${escapeHtml(k)}</th><td><code>${escapeHtml(typeof v === "string" ? v : JSON.stringify(v))}</code></td></tr>`,
		)
		.join("")}</table>
</section>`,
		)
		.join("\n");
	res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
	res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Submissions</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;color:#1f2937}
h1{display:flex;gap:1rem;align-items:center;flex-wrap:wrap}
a,button{font:inherit}
section{border:1px solid #e5e7eb;border-radius:10px;padding:1rem;margin:1rem 0}
h2{font-size:15px;margin:0 0 .5rem}
table{border-collapse:collapse;width:100%}
th{text-align:left;vertical-align:top;padding:4px 12px 4px 0;white-space:nowrap;color:#6b7280;font-weight:500}
td{padding:4px 0;word-break:break-word}
</style></head><body>
<h1>Submissions (${all.length}) <a href="/">← back to form</a>
<button onclick="fetch('/api/clear',{method:'POST'}).then(()=>location.reload())">Clear all</button></h1>
<p>Newest first. Fields starting with <code>_</code> are added by Forms.md (<code>_rid</code> response id, <code>_end</code> final submit flag, <code>_submitted</code> timestamp).</p>
${rows || "<p>No submissions yet.</p>"}
</body></html>`);
};

// Browsers send Origin (or at least Referer) on cross-site POSTs. Only accept
// POSTs from this machine, so another site can't write to or wipe the store.
const isLocalOrigin = (val) =>
	/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(val);
const isForeignPost = (req) => {
	const origin = req.headers.origin || "";
	const referer = req.headers.referer || "";
	if (origin) {
		// Sandboxed iframes (srcdoc test widgets) send the literal "null"
		return origin !== "null" && !isLocalOrigin(origin);
	}
	return Boolean(referer) && !isLocalOrigin(referer);
};

http
	.createServer(async (req, res) => {
		const url = new URL(req.url, "http://localhost");
		try {
			if (req.method === "POST" && isForeignPost(req)) {
				return json(res, 403, {
					errors: [{ message: "Forbidden origin" }],
				});
			}
			if (req.method === "POST" && url.pathname === "/api/submit")
				return await handleSubmit(req, res);
			if (req.method === "POST" && url.pathname === "/api/clear") {
				fs.rmSync(store, { force: true });
				return json(res, 200, { ok: true });
			}
			if (req.method === "POST" && url.pathname === "/api/ai-followup") {
				const bodyBuf = await readBodyLimited(req);
				let payload = {};
				try {
					payload = JSON.parse(bodyBuf.toString("utf8") || "{}");
				} catch {
					payload = {};
				}
				if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
					payload = {};
				}
				const answer = String(payload.answer || "").trim();
				const snippet = answer.length > 70 ? `${answer.slice(0, 67)}…` : answer;
				const followupQuestion = snippet
					? `You wrote "${snippet}" — what's one specific example or story behind that?`
					: String(payload.defaultQuestion || "") ||
						"Could you tell us a bit more?";
				return json(res, 200, { followupQuestion });
			}
			if (req.method === "GET" && url.pathname === "/api/data") {
				return json(res, 200, {
					company: "Acme Inc.",
					plan: "Pro",
					seatsLeft: 7,
				});
			}
			if (req.method === "GET" && url.pathname === "/submissions")
				return submissionsPage(res);
			if (req.method === "GET") return serveStatic(req, res, url.pathname);
			res.writeHead(405).end();
		} catch (err) {
			if (err && err.status === 413) {
				return json(res, 413, {
					errors: [{ message: "Request body exceeds 5 MB limit." }],
				});
			}
			console.error(err);
			json(res, 500, {
				errors: [{ message: "Playground server error: " + err.message }],
			});
		}
	})
	.listen(PORT, "127.0.0.1", () => {
		console.log(`Forms.md playground running at http://localhost:${PORT}`);
		console.log(`Submissions: http://localhost:${PORT}/submissions`);
	});
