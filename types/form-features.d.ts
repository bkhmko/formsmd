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
