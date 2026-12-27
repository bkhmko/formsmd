// Modified from Forms.md (Apache-2.0) by bkhmko (2026)
"use strict";

/**
 * Given a string, check if it is a valid number.
 *
 * @param {string} str
 * @returns {boolean}
 */
function isNumeric(str) {
	if (typeof str != "string") {
		return false;
	} // Only process strings
	return (
		!isNaN(str) && // Use type coercion to parse the entirety of the string (`parseFloat` alone does not do this)
		!isNaN(parseFloat(str)) // Ensure strings of whitespace fail
	);
}

exports.isNumeric = isNumeric;

// The following is copied from Marked
// https://github.com/markedjs/marked/

const escapeTest = /[&<>"']/;
const escapeReplace = new RegExp(escapeTest.source, "g");
const escapeTestNoEncode = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/;
const escapeReplaceNoEncode = new RegExp(escapeTestNoEncode.source, "g");
const escapeReplacements = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
};
const getEscapeReplacement = (ch) => escapeReplacements[ch];

function escape$1(html, encode) {
	if (encode) {
		if (escapeTest.test(html)) {
			return html.replace(escapeReplace, getEscapeReplacement);
		}
	} else {
		if (escapeTestNoEncode.test(html)) {
			return html.replace(escapeReplaceNoEncode, getEscapeReplacement);
		}
	}
	return html;
}

function cleanUrl(href) {
	try {
		href = encodeURI(href).replace(/%25/g, "%");
	} catch (e) {
		return null;
	}
	return href;
}

exports.escape$1 = escape$1;
exports.cleanUrl = cleanUrl;

// The following is copied from Lodash
// https://github.com/lodash/lodash/

const htmlUnescapes = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": '"',
	"&#39;": "'",
	"&#124;": "|",
};
const reEscapedHtml = /&(?:amp|lt|gt|quot|#(0+)?39|#124);/g;
const reHasEscapedHtml = RegExp(reEscapedHtml.source);

function unescape(string) {
	return string && reHasEscapedHtml.test(string)
		? string.replace(reEscapedHtml, (entity) => htmlUnescapes[entity] || "'")
		: string || "";
}

exports.unescape = unescape;

/**
 * Validate that a URL uses a safe navigation/resource scheme.
 * Allows relative URLs and http(s)/mailto/tel schemes; blocks javascript:, vbscript:, data:.
 *
 * @param {string} url
 * @param {{allowDataImage?: boolean}} [opts]
 * @returns {boolean}
 */
function isSafeUrl(url, opts) {
	if (typeof url !== "string") {
		return false;
	}

	const cleaned = url.replace(/[\u0000-\u001f\u007f]+/g, "").trim();
	if (!cleaned) {
		return false;
	}
	if (
		cleaned.startsWith("/") ||
		cleaned.startsWith("./") ||
		cleaned.startsWith("../") ||
		cleaned.startsWith("#") ||
		cleaned.startsWith("?")
	) {
		return !cleaned.startsWith("//");
	}
	const lower = cleaned.toLowerCase();
	if (
		lower.startsWith("https://") ||
		lower.startsWith("http://") ||
		lower.startsWith("mailto:") ||
		lower.startsWith("tel:")
	) {
		return true;
	}
	if (opts && opts.allowDataImage && lower.startsWith("data:image/")) {
		return true;
	}
	// Bare relative path without scheme (no colon before first slash/query/hash)
	const colonIdx = cleaned.indexOf(":");
	if (colonIdx === -1) {
		return true;
	}
	const slashIdx = cleaned.search(/[/?#]/);
	return slashIdx !== -1 && slashIdx < colonIdx;
}

exports.isSafeUrl = isSafeUrl;

/**
 * Sanitize a CSS property value against style-tag breakouts and CSS injection.
 *
 * @param {string} val
 * @returns {string}
 */
function sanitizeCssValue(val) {
	if (typeof val !== "string") {
		return "";
	}
	const cleaned = val
		.replace(/<\/?style[^>]*>/gi, "")
		.replace(/[;{}\r\n]/g, "")
		.replace(/expression\s*\(/gi, "")
		.replace(/javascript\s*:/gi, "")
		.trim();
	return cleaned;
}

exports.sanitizeCssValue = sanitizeCssValue;

/**
 * Sanitize a URL used inside CSS @import url("...").
 *
 * @param {string} url
 * @returns {string}
 */
function sanitizeCssUrl(url) {
	const cleaned = sanitizeCssValue(url).replace(/["'()\\]/g, "");
	return isSafeUrl(cleaned) ? cleaned : "";
}

exports.sanitizeCssUrl = sanitizeCssUrl;

/**
 * Neutralize Nunjucks template tags that try to access prototype/constructor chains.
 *
 * @param {string} template
 * @returns {string}
 */
function stripDangerousTemplateTags(template) {
	if (typeof template !== "string") {
		return "";
	}
	const dangerousPattern =
		/\b(constructor|__proto__|prototype|__defineGetter__|__defineSetter__|__lookupGetter__|__lookupSetter__|globalThis|process|mainModule)\b/i;
	return template.replace(/(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\})/g, (match) =>
		dangerousPattern.test(match) ? "" : match,
	);
}

exports.stripDangerousTemplateTags = stripDangerousTemplateTags;

/**
 * Safely evaluate simple Forms.md jump / variable expressions without eval,
 * new Function, or Nunjucks prototype traversal.
 *
 * Supports: identifiers, numbers, single/double-quoted strings, booleans,
 * null/undefined, array literals `[...]`, parentheses, unary `!`/`not`/`-`/`+`,
 * arithmetic `+ - * / %`, comparisons `== != === !== < <= > >=`, membership
 * `in` / `not in` / `contains`, and logical `and`/`&&`, `or`/`||`.
 *
 * @param {string} expr
 * @param {Object} context
 * @returns {*}
 */
function safeEvalExpression(expr, context) {
	if (typeof expr !== "string" || !expr.trim()) {
		return undefined;
	}
	const blockedKeys = new Set([
		"__proto__",
		"constructor",
		"prototype",
		"__defineGetter__",
		"__defineSetter__",
		"__lookupGetter__",
		"__lookupSetter__",
	]);

	// Tokenize
	const tokens = [];
	let i = 0;
	const s = expr;
	while (i < s.length) {
		const ch = s[i];
		if (/\s/.test(ch)) {
			i++;
			continue;
		}
		// Strings
		if (ch === "'" || ch === '"') {
			const quote = ch;
			let val = "";
			i++;
			while (i < s.length && s[i] !== quote) {
				if (s[i] === "\\" && i + 1 < s.length) {
					i++;
				}
				val += s[i++];
			}
			i++; // closing quote
			tokens.push({ type: "lit", value: val });
			continue;
		}
		// Numbers
		if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(s[i + 1] || ""))) {
			let num = "";
			while (i < s.length && /[0-9.]/.test(s[i])) {
				num += s[i++];
			}
			tokens.push({ type: "lit", value: Number(num) });
			continue;
		}
		// Multi-char operators
		const three = s.slice(i, i + 3);
		if (three === "===" || three === "!==") {
			tokens.push({ type: "op", value: three });
			i += 3;
			continue;
		}
		const two = s.slice(i, i + 2);
		if (
			two === "==" ||
			two === "!=" ||
			two === "<=" ||
			two === ">=" ||
			two === "&&" ||
			two === "||"
		) {
			tokens.push({ type: "op", value: two });
			i += 2;
			continue;
		}
		// Single-char operators & punctuation
		if ("+-*/%<>!()[],.".includes(ch)) {
			tokens.push({
				type: "()[],.".includes(ch) ? ch : "op",
				value: ch,
			});
			i++;
			continue;
		}
		// Identifiers & keywords
		if (/[a-zA-Z_$]/.test(ch)) {
			let id = "";
			while (i < s.length && /[a-zA-Z0-9_$-]/.test(s[i])) {
				id += s[i++];
			}
			const lower = id.toLowerCase();
			if (lower === "true") {
				tokens.push({ type: "lit", value: true });
			} else if (lower === "false") {
				tokens.push({ type: "lit", value: false });
			} else if (lower === "null" || lower === "none") {
				tokens.push({ type: "lit", value: null });
			} else if (lower === "undefined") {
				tokens.push({ type: "lit", value: undefined });
			} else if (lower === "and") {
				tokens.push({ type: "op", value: "&&" });
			} else if (lower === "or") {
				tokens.push({ type: "op", value: "||" });
			} else if (lower === "not") {
				tokens.push({ type: "op", value: "not" });
			} else if (lower === "in" || lower === "contains") {
				tokens.push({ type: "op", value: lower });
			} else {
				tokens.push({ type: "id", value: id });
			}
			continue;
		}
		// Unknown character — abort safely
		return undefined;
	}

	let pos = 0;
	const peek = () => tokens[pos];
	const next = () => tokens[pos++];

	const parseOr = () => {
		let left = parseAnd();
		while (peek() && peek().type === "op" && peek().value === "||") {
			next();
			const right = parseAnd();
			left = Boolean(left) || Boolean(right);
		}
		return left;
	};

	const parseAnd = () => {
		let left = parseCompare();
		while (peek() && peek().type === "op" && peek().value === "&&") {
			next();
			const right = parseCompare();
			left = Boolean(left) && Boolean(right);
		}
		return left;
	};

	const parseCompare = () => {
		let left = parseAdd();
		while (peek() && peek().type === "op") {
			const op = peek().value;
			if (
				op === "not" &&
				tokens[pos + 1] &&
				tokens[pos + 1].type === "op" &&
				tokens[pos + 1].value === "in"
			) {
				next();
				next();
				const right = parseAdd();
				left = !checkIn(left, right);
				continue;
			}
			if (
				![
					"==",
					"!=",
					"===",
					"!==",
					"<",
					"<=",
					">",
					">=",
					"in",
					"contains",
				].includes(op)
			) {
				break;
			}
			next();
			const right = parseAdd();
			if (op === "==" || op === "===") {
				left = op === "===" ? left === right : left == right;
			} else if (op === "!=" || op === "!==") {
				left = op === "!==" ? left !== right : left != right;
			} else if (op === "<") {
				left = Number(left) < Number(right);
			} else if (op === "<=") {
				left = Number(left) <= Number(right);
			} else if (op === ">") {
				left = Number(left) > Number(right);
			} else if (op === ">=") {
				left = Number(left) >= Number(right);
			} else if (op === "in") {
				left = checkIn(left, right);
			} else if (op === "contains") {
				left = checkIn(right, left);
			}
		}
		return left;
	};

	const checkIn = (needle, haystack) => {
		if (Array.isArray(haystack)) {
			return haystack.some((item) => item == needle);
		}
		if (
			typeof haystack === "string" &&
			needle !== undefined &&
			needle !== null
		) {
			return haystack.includes(String(needle));
		}
		return false;
	};

	const parseAdd = () => {
		let left = parseMul();
		while (
			peek() &&
			peek().type === "op" &&
			(peek().value === "+" || peek().value === "-")
		) {
			const op = next().value;
			const right = parseMul();
			if (op === "+") {
				if (typeof left === "string" || typeof right === "string") {
					const lNum = Number(left);
					const rNum = Number(right);
					if (
						!Number.isNaN(lNum) &&
						!Number.isNaN(rNum) &&
						String(left).trim() !== "" &&
						String(right).trim() !== ""
					) {
						left = lNum + rNum;
					} else {
						left = String(left ?? "") + String(right ?? "");
					}
				} else {
					left = Number(left || 0) + Number(right || 0);
				}
			} else {
				left = Number(left || 0) - Number(right || 0);
			}
		}
		return left;
	};

	const parseMul = () => {
		let left = parseUnary();
		while (
			peek() &&
			peek().type === "op" &&
			(peek().value === "*" || peek().value === "/" || peek().value === "%")
		) {
			const op = next().value;
			const right = parseUnary();
			const l = Number(left || 0);
			const r = Number(right || 0);
			if (op === "*") {
				left = l * r;
			} else if (op === "/") {
				left = r === 0 ? 0 : l / r;
			} else {
				left = r === 0 ? 0 : l % r;
			}
		}
		return left;
	};

	const parseUnary = () => {
		if (peek() && peek().type === "op") {
			if (peek().value === "!" || peek().value === "not") {
				next();
				return !parseUnary();
			}
			if (peek().value === "-") {
				next();
				return -Number(parseUnary() || 0);
			}
			if (peek().value === "+") {
				next();
				return Number(parseUnary() || 0);
			}
		}
		return parsePrimary();
	};

	const parsePrimary = () => {
		const tok = peek();
		if (!tok) {
			return undefined;
		}
		if (tok.type === "lit") {
			next();
			return tok.value;
		}
		if (tok.type === "(") {
			next();
			const val = parseOr();
			if (peek() && peek().type === ")") {
				next();
			}
			return val;
		}
		if (tok.type === "[") {
			next();
			const arr = [];
			while (peek() && peek().type !== "]") {
				arr.push(parseOr());
				if (peek() && peek().type === ",") {
					next();
				}
			}
			if (peek() && peek().type === "]") {
				next();
			}
			return arr;
		}
		if (tok.type === "id") {
			next();
			if (blockedKeys.has(tok.value)) {
				return undefined;
			}
			let val =
				context && Object.prototype.hasOwnProperty.call(context, tok.value)
					? context[tok.value]
					: undefined;
			// Safe property access (e.g. items.length or user.name)
			while (peek() && peek().type === ".") {
				next();
				const prop = peek();
				if (!prop || prop.type !== "id" || blockedKeys.has(prop.value)) {
					return undefined;
				}
				next();
				if (val === null || val === undefined) {
					val = undefined;
				} else if (
					prop.value === "length" &&
					(Array.isArray(val) || typeof val === "string")
				) {
					val = val.length;
				} else if (
					typeof val === "object" &&
					Object.prototype.hasOwnProperty.call(val, prop.value)
				) {
					val = val[prop.value];
				} else {
					val = undefined;
				}
			}
			return val;
		}
		return undefined;
	};

	try {
		return parseOr();
	} catch {
		return undefined;
	}
}

exports.safeEvalExpression = safeEvalExpression;

// Shared cached DOMPurify instance (avoids re-creating DOMPurify per block/keystroke)
let cachedDOMPurifyWin = null;
let cachedDOMPurify = null;

// Trusted iframe embed origins allowed through DOMPurify (scheduling & slide video)
const ALLOWED_IFRAME_PREFIXES = [
	"https://calendly.com/",
	"https://cal.com/",
	"https://app.cal.com/",
	"https://www.youtube.com/embed/",
	"https://player.vimeo.com/video/",
];

/**
 * Sanitize HTML using a shared DOMPurify instance.
 * Sets SANITIZE_DOM: false so legitimate form field `name` attributes like
 * `role`, `name`, `title`, `action`, `method`, `id`, `submit` are preserved
 * while XSS payloads (<script>, onerror, javascript: URLs) are stripped.
 * Allows <iframe> only for trusted scheduling/video embed origins.
 *
 * @param {string} html
 * @param {Function} createDOMPurifyFn
 * @returns {string}
 */
function sanitizeHtml(html, createDOMPurifyFn) {
	if (typeof window === "undefined") {
		return html;
	}
	if (!cachedDOMPurify || cachedDOMPurifyWin !== window) {
		cachedDOMPurify = createDOMPurifyFn(window);
		cachedDOMPurifyWin = window;
		if (typeof cachedDOMPurify.addHook === "function") {
			cachedDOMPurify.addHook("uponSanitizeElement", (node, data) => {
				if (data.tagName === "iframe") {
					const src =
						node && typeof node.getAttribute === "function"
							? String(node.getAttribute("src") || "").trim()
							: "";
					const allowed = ALLOWED_IFRAME_PREFIXES.some((prefix) =>
						src.toLowerCase().startsWith(prefix),
					);
					if (!allowed) {
						if (node.parentNode) {
							node.parentNode.removeChild(node);
						}
					} else if (typeof node.removeAttribute === "function") {
						node.removeAttribute("srcdoc");
					}
				}
			});
		}
	}
	return cachedDOMPurify.sanitize(html, {
		SANITIZE_DOM: false,
		ADD_TAGS: ["iframe"],
		ADD_ATTR: ["allow", "allowfullscreen", "loading", "frameborder"],
	});
}

exports.sanitizeHtml = sanitizeHtml;

// Shared Nunjucks environment + template compilation cache
let sharedNunjucksEnv = null;
let sharedNunjucksAutoescapeEnv = null;
const compiledTemplates = new Map();

const BLOCKED_TEMPLATE_KEYS = new Set([
	"constructor",
	"__proto__",
	"prototype",
	"__defineGetter__",
	"__defineSetter__",
	"__lookupGetter__",
	"__lookupSetter__",
	"caller",
	"callee",
	"arguments",
	"globalThis",
	"process",
	"mainModule",
]);

function installNunjucksSandbox(nunjucksMod) {
	if (
		!nunjucksMod ||
		!nunjucksMod.runtime ||
		nunjucksMod.runtime.__fmdSandboxed
	) {
		return;
	}
	const rt = nunjucksMod.runtime;
	if (typeof rt.memberLookup === "function") {
		const origLookup = rt.memberLookup;
		rt.memberLookup = function (obj, val) {
			if (obj === undefined || obj === null) {
				return undefined;
			}
			// Never allow property lookups on Function objects (blocks range['constr'+'uctor'])
			if (typeof obj === "function") {
				return undefined;
			}
			if (BLOCKED_TEMPLATE_KEYS.has(String(val))) {
				return undefined;
			}
			return origLookup.call(this, obj, val);
		};
	}
	if (typeof rt.contextOrFrameLookup === "function") {
		const origCtxLookup = rt.contextOrFrameLookup;
		rt.contextOrFrameLookup = function (context, frame, name) {
			if (BLOCKED_TEMPLATE_KEYS.has(String(name))) {
				return undefined;
			}
			return origCtxLookup.call(this, context, frame, name);
		};
	}
	rt.__fmdSandboxed = true;
}

/**
 * Render a Nunjucks template string using a single shared Environment
 * (and optional template cache for static internal templates).
 *
 * @param {Object} nunjucksMod
 * @param {string} templateStr
 * @param {Object} context
 * @param {boolean} [cacheable]
 * @param {boolean} [autoescape]
 * @returns {string}
 */
function renderNunjucksTemplate(
	nunjucksMod,
	templateStr,
	context,
	cacheable,
	autoescape,
) {
	installNunjucksSandbox(nunjucksMod);
	if (
		typeof nunjucksMod.Environment !== "function" ||
		typeof nunjucksMod.Template !== "function"
	) {
		return nunjucksMod.renderString(templateStr, context);
	}
	let env;
	if (autoescape) {
		if (!sharedNunjucksAutoescapeEnv) {
			sharedNunjucksAutoescapeEnv = new nunjucksMod.Environment(null, {
				autoescape: true,
			});
		}
		env = sharedNunjucksAutoescapeEnv;
	} else {
		if (!sharedNunjucksEnv) {
			sharedNunjucksEnv = new nunjucksMod.Environment(null, {
				autoescape: false,
			});
		}
		env = sharedNunjucksEnv;
	}
	if (cacheable !== false && !autoescape) {
		let compiled = compiledTemplates.get(templateStr);
		if (!compiled) {
			compiled = new nunjucksMod.Template(templateStr, env);
			compiledTemplates.set(templateStr, compiled);
		}
		return compiled.render(context);
	}
	try {
		return env.renderString(templateStr, context);
	} catch (err) {
		if (
			err &&
			typeof err.message === "string" &&
			err.message.includes("Unable to call")
		) {
			return "";
		}
		throw err;
	}
}

exports.renderNunjucksTemplate = renderNunjucksTemplate;

/**
 * Parse a date format string like "MM/DD/YYYY", "DD/MM/YYYY", "YYYY-MM-DD",
 * or "DD.MM.YYYY" into segment order and separator. Defaults to MM/DD/YYYY.
 *
 * @param {string} [formatStr]
 * @returns {{order: Array.<"M"|"D"|"Y">, sep: string, format: string}}
 */
function parseDateFormat(formatStr) {
	const raw = String(formatStr || "MM/DD/YYYY").trim();
	const match = raw.match(/^(MM|DD|YYYY)([/.-])(MM|DD|YYYY)\2(MM|DD|YYYY)$/i);
	if (match) {
		const parts = [
			match[1].toUpperCase(),
			match[3].toUpperCase(),
			match[4].toUpperCase(),
		];
		const unique = new Set(parts);
		if (unique.size === 3) {
			const sep = match[2];
			const map = { MM: "M", DD: "D", YYYY: "Y" };
			return {
				order: parts.map((p) => map[p]),
				sep,
				format: parts.join(sep),
			};
		}
	}
	return { order: ["M", "D", "Y"], sep: "/", format: "MM/DD/YYYY" };
}

exports.parseDateFormat = parseDateFormat;

/**
 * Interpolate `{{ field }}` / `{{ field ?? fallback }}` placeholders inside a
 * redirect URL using URL-encoded values from `data`, and validate the final
 * URL scheme via `isSafeUrl`.
 *
 * @param {string} rawUrl
 * @param {Object} data
 * @returns {string}
 */
function interpolateRedirectUrl(rawUrl, data) {
	if (typeof rawUrl !== "string" || !rawUrl.trim()) {
		return "";
	}
	const ctx = data && typeof data === "object" ? data : {};
	const blocked = new Set(["__proto__", "constructor", "prototype"]);
	const interpolated = rawUrl.replace(
		/\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)(?:\s*(?:\?\?|\|\|)\s*(.*?))?\s*\}\}/g,
		(match, key, fallback) => {
			if (blocked.has(key)) {
				return "";
			}
			const val = Object.prototype.hasOwnProperty.call(ctx, key)
				? ctx[key]
				: undefined;
			const isEmpty =
				val === undefined ||
				val === null ||
				val === "" ||
				(typeof val === "string" && val.trim() === "") ||
				(Array.isArray(val) && val.length === 0);
			if (isEmpty) {
				return fallback !== undefined
					? encodeURIComponent(fallback.trim())
					: "";
			}
			const strVal = Array.isArray(val)
				? val.join(",")
				: typeof val === "object"
					? JSON.stringify(val)
					: String(val);
			return encodeURIComponent(strVal);
		},
	);
	return isSafeUrl(interpolated) ? interpolated : "";
}

exports.interpolateRedirectUrl = interpolateRedirectUrl;
