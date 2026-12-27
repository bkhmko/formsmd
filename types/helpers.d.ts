/**
 * Given a string, check if it is a valid number.
 *
 * @param {string} str
 * @returns {boolean}
 */
export function isNumeric(str: string): boolean;
export function escape$1(html: any, encode: any): any;
export function cleanUrl(href: any): any;
export function unescape(string: any): any;
/**
 * Validate that a URL uses a safe navigation/resource scheme.
 * Allows relative URLs and http(s)/mailto/tel schemes; blocks javascript:, vbscript:, data:.
 *
 * @param {string} url
 * @param {{allowDataImage?: boolean}} [opts]
 * @returns {boolean}
 */
export function isSafeUrl(
	url: string,
	opts?: {
		allowDataImage?: boolean;
	},
): boolean;
/**
 * Sanitize a CSS property value against style-tag breakouts and CSS injection.
 *
 * @param {string} val
 * @returns {string}
 */
export function sanitizeCssValue(val: string): string;
/**
 * Sanitize a URL used inside CSS @import url("...").
 *
 * @param {string} url
 * @returns {string}
 */
export function sanitizeCssUrl(url: string): string;
/**
 * Neutralize Nunjucks template tags that try to access prototype/constructor chains.
 *
 * @param {string} template
 * @returns {string}
 */
export function stripDangerousTemplateTags(template: string): string;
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
export function safeEvalExpression(expr: string, context: any): any;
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
export function sanitizeHtml(html: string, createDOMPurifyFn: Function): string;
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
export function renderNunjucksTemplate(
	nunjucksMod: any,
	templateStr: string,
	context: any,
	cacheable?: boolean,
	autoescape?: boolean,
): string;
/**
 * Parse a date format string like "MM/DD/YYYY", "DD/MM/YYYY", "YYYY-MM-DD",
 * or "DD.MM.YYYY" into segment order and separator. Defaults to MM/DD/YYYY.
 *
 * @param {string} [formatStr]
 * @returns {{order: Array.<"M"|"D"|"Y">, sep: string, format: string}}
 */
export function parseDateFormat(formatStr?: string): {
	order: Array<"M" | "D" | "Y">;
	sep: string;
	format: string;
};
/**
 * Interpolate `{{ field }}` / `{{ field ?? fallback }}` placeholders inside a
 * redirect URL using URL-encoded values from `data`, and validate the final
 * URL scheme via `isSafeUrl`.
 *
 * @param {string} rawUrl
 * @param {Object} data
 * @returns {string}
 */
export function interpolateRedirectUrl(rawUrl: string, data: any): string;
