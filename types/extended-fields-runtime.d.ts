/**
 * Initialize all extended field types inside the container.
 *
 * @param {Object} instance
 */
export function initExtendedFields(instance: any): void;
/**
 * Hook invoked whenever a slide becomes active.
 *
 * @param {Object} instance
 * @param {HTMLElement} slide
 */
export function onExtendedSlideActive(instance: any, slide: HTMLElement): void;
/**
 * Stop any active camera/microphone streams inside this form instance.
 *
 * @param {Object} instance
 */
export function stopExtendedMediaStreams(instance: any): void;
/**
 * Validate extended required fields inside a <form> slide.
 *
 * @param {Object} instance
 * @param {HTMLFormElement} form
 * @param {Array.<HTMLElement>} formFieldsWithError
 * @returns {boolean} true if all extended fields are valid
 */
export function validateExtendedFields(
	instance: any,
	form: HTMLFormElement,
	formFieldsWithError: Array<HTMLElement>,
): boolean;
