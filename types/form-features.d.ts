/**
 * Convert an ISO 3166-1 alpha-2 country code ("US", "GB") to its flag emoji.
 *
 * @param {string} code
 * @returns {string}
 */
export function isoToFlag(code: string): string;
/**
 * Recalculate all declared variables & slide calculation rules, sync them into
 * `instance.state.variables` and `instance.state.formData`, update live bindings,
 * and refresh any dynamic Payment cards (`data-fmd-amount-var`).
 *
 * @param {Object} instance
 */
export function recalculateVariables(instance: any): void;
/**
 * Initialize choice enhancements: randomize, Other text input,
 * exclusive None option, and min/max selection limits.
 *
 * @param {Object} instance
 */
export function initChoiceEnhancements(instance: any): void;
/**
 * Validate choice selection limits (minSelections / maxSelections) and required Other text.
 *
 * @param {Object} instance
 * @param {HTMLFormElement} form
 * @param {Array.<HTMLElement>} formFieldsWithError
 * @returns {boolean}
 */
export function validateChoiceEnhancements(
	instance: any,
	form: HTMLFormElement,
	formFieldsWithError: Array<HTMLElement>,
): boolean;
/**
 * Upgrade native `.fmd-form-countrycode-select` into a flag + chevron
 * searchable country dropdown while staying synced with the native <select>.
 *
 * @param {Object} instance
 */
export function initPhoneFlagPickers(instance: any): void;
/**
 * Render subtle "⏱ Takes X min" caption under the Start button.
 *
 * @param {Object} instance
 */
export function initTimeEstimates(instance: any): void;
/**
 * Automatically beacon partial form progress on page leave / tab hide
 * when `options.autoSavePartial` is enabled and at least one field is answered.
 *
 * @param {Object} instance
 */
export function initAutoPartialCapture(instance: any): void;
/**
 * Check closeAfter / maxResponses / password gates before rendering the form.
 * Returns `true` if a gate screen was rendered (caller should pause normal render
 * until `onUnlock` is invoked).
 *
 * @param {Object} instance
 * @param {Function} onUnlock
 * @returns {boolean}
 */
export function applyFormGating(instance: any, onUnlock: Function): boolean;
/**
 * Resolve hidden fields from template setting (`#! hidden-fields = utm_source, ref`),
 * `options.hiddenFields` (array, key/value map, or `true` for all query params),
 * and current `window.location.search`, populating `instance.state.hiddenFields`,
 * `instance.state.data`, and `instance.state.formData`.
 *
 * @param {Object} instance
 * @returns {Object.<string, string>}
 */
export function resolveHiddenFields(instance: any): {
	[x: string]: string;
};
/**
 * Apply resolved hidden fields safely into `state.formData` and live bind spans
 * (using `innerText`, never Markdown/HTML parsing), without overwriting existing
 * form inputs or declared template variables.
 *
 * @param {Object} instance
 */
export function applyHiddenFieldsToState(instance: any): void;
/**
 * Emit a structured analytics event to `options.analytics` callbacks,
 * `window.dataLayer` (when enabled), and a `CustomEvent` on the container.
 *
 * @param {Object} instance
 * @param {"start"|"question_view"|"question_answer"|"dropoff"|"submit"} eventType
 * @param {Object} payload
 */
export function emitAnalyticsEvent(
	instance: any,
	eventType:
		| "start"
		| "question_view"
		| "question_answer"
		| "dropoff"
		| "submit",
	payload: any,
): void;
/**
 * Initialize analytics drop-off listener on pagehide/visibilitychange.
 *
 * @param {Object} instance
 */
export function initAnalyticsTracking(instance: any): void;
/**
 * Build a plain-text summary of the respondent's answers using slide question labels.
 *
 * @param {Object} instance
 * @returns {string}
 */
export function buildResponseSummaryText(instance: any): string;
/**
 * Render social share buttons, copy-link button, and/or download-summary button
 * on end slides when configured via directives (`@@ share`, `@@ download-summary`)
 * or `options.endScreen`.
 *
 * @param {Object} instance
 */
export function initEndScreenExtras(instance: any): void;
/**
 * Mount Cloudflare Turnstile and/or hCaptcha slots inside the final form slide
 * when `options.turnstile.siteKey` or `options.hcaptcha.siteKey` is configured.
 *
 * @param {Object} instance
 */
export function initAntiSpamWidgets(instance: any): void;
/**
 * Append Turnstile and/or hCaptcha response tokens to a submission FormData.
 * Only attaches tokens on final submissions (`isFinal === true`).
 *
 * @param {Object} instance
 * @param {FormData} formData
 * @param {boolean} [isFinal]
 * @returns {Promise<void>}
 */
export function collectAntiSpamTokens(
	instance: any,
	formData: FormData,
	isFinal?: boolean,
): Promise<void>;
/**
 * Reset single-use Turnstile / hCaptcha tokens after a POST attempt so retries
 * never submit a stale/already-spent token.
 *
 * @param {Object} instance
 */
export function resetAntiSpamWidgets(instance: any): void;
export function loadExternalScriptOnce(id: any, src: any): Promise<any>;
