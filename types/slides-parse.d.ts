export function parseSlide(
	template: any,
	isForm: any,
	isFirstSlide: any,
	btnSettings: any,
	localization: any,
	messageOverrides: any,
): {
	template: string;
	slideType: string;
	hasCondition: boolean;
};
/**
 * Given a template string, parse the slides. Slides are created wherever the
 * slide delimiter is used. By default, this is set to "---" in the state.
 *
 * @param {string} template
 * @param {boolean} isForm
 * @param {{showRestartBtn: boolean, submitBtnText: string}} btnSettings
 * @param {string} localization
 * @param {string} slideDelimiter
 * @returns {string} template with parsed slides
 */
export function parseSlides(
	template: string,
	isForm: boolean,
	btnSettings: {
		showRestartBtn: boolean;
		submitBtnText: string;
	},
	localization: string,
	slideDelimiter: string,
	messageOverrides: any,
): string;
