/*!
 * Forms.md
 * @author Tahmid Khan Nafee <tahmid.hm.dev@gmail.com>
 * @license Apache-2.0
 * Copyright (c) 2024 Tahmid Khan Nafee
 * Modified by bkhmko (2026)
 */

"use strict";

const { parseDataBlocks } = require("./data-blocks-parse");
const {
	initExtendedFields,
	onExtendedSlideActive,
	stopExtendedMediaStreams,
	validateExtendedFields,
} = require("./extended-fields-runtime");
const {
	recalculateVariables,
	initChoiceEnhancements,
	validateChoiceEnhancements,
	initPhoneFlagPickers,
	initTimeEstimates,
	initAutoPartialCapture,
	applyFormGating,
	resolveHiddenFields,
	applyHiddenFieldsToState,
	emitAnalyticsEvent,
	initAnalyticsTracking,
	initEndScreenExtras,
	initAntiSpamWidgets,
	collectAntiSpamTokens,
	resetAntiSpamWidgets,
} = require("./form-features");
const { createFormsmdWidgetAPI } = require("./widget");
const {
	escape$1,
	interpolateRedirectUrl,
	isNumeric,
	isSafeUrl,
	parseDateFormat,
	renderNunjucksTemplate,
	safeEvalExpression,
	sanitizeHtml,
	stripDangerousTemplateTags,
} = require("./helpers");
const { renderer } = require("./marked-renderer");
const { getDefaultSettings, parseSettings } = require("./settings-parse");
const { parseSpreadsheetData } = require("./spreadsheet-data-parse");
const {
	createStyles,
	madeInLoaderTemplate,
	createBodyTemplate,
	createContentTemplate,
} = require("./templates-create");
const {
	getTranslation,
	isRtlLanguage,
	LANGUAGE_LABELS,
} = require("./translations");
const createDOMPurify = require("dompurify");
const hljs = require("highlight.js/lib/core");
hljs.registerLanguage(
	"javascript",
	require("highlight.js/lib/languages/javascript"),
);
hljs.registerLanguage(
	"typescript",
	require("highlight.js/lib/languages/typescript"),
);
hljs.registerLanguage("json", require("highlight.js/lib/languages/json"));
hljs.registerLanguage("xml", require("highlight.js/lib/languages/xml"));
hljs.registerLanguage("css", require("highlight.js/lib/languages/css"));
hljs.registerLanguage("bash", require("highlight.js/lib/languages/bash"));
hljs.registerLanguage("python", require("highlight.js/lib/languages/python"));
hljs.registerLanguage("sql", require("highlight.js/lib/languages/sql"));
hljs.registerLanguage(
	"markdown",
	require("highlight.js/lib/languages/markdown"),
);
const { marked } = require("marked");
var nunjucks = require("nunjucks");

class Formsmd {
	options = {
		colorScheme: "light",
		errorFieldKey: "field",
		errorMessageKey: "message",
		footer: "",
		formsmdBranding: "",
		getHeaders: {},
		isFullPage: false,
		paddingInlineBottom: 20,
		paddingInlineHorizontal: 0,
		paddingInlineTop: 20,
		pageProgress: "",
		postData: {},
		postHeaders: {},
		prioritizeURLFormData: false,
		recaptcha: {
			siteKey: "",
			action: "submit",
			badgePosition: "bottomleft",
			hideBadge: false,
		},
		sanitize: true,
		saveState: true,
		sendFilesAsBase64: false,
		setColorSchemeAttrsAgain: true,
		slideControls: "",
		startSlide: 0,
		themeDark: {
			accent: "rgb(243, 243, 243)",
			accentForeground: "rgb(0, 0, 0)",
			backgroundColor: "rgb(20, 20, 20)",
			color: "rgb(240, 240, 240)",
		},
		themeLight: {
			accent: "rgb(0, 0, 0)",
			accentForeground: "rgb(255, 255, 255)",
			backgroundColor: "rgb(243, 243, 243)",
			color: "rgb(0, 0, 0)",
		},
	};

	/**
	 * Google reCAPTCHA attributes.
	 *
	 * @typedef {Object} RecaptchaType
	 * @property {string} [siteKey] Google reCAPTCHA site key.
	 * @property {string} [action] The action name. Default is `"submit"`.
	 * @property {"bottomleft"|"bottomright"|"inline"} [badgePosition] The position of the reCAPTCHA badge. Default is `"bottomleft"`.
	 * @property {boolean} [hideBadge] Whether to hide the reCAPTCHA badge. Default is `false`.
	 */

	/**
	 * Theme for the page or form.
	 *
	 * @typedef {Object} ThemeType
	 * @property {string} [accent] The primary color (must be HTML name, hex code, or RGB) used on buttons, form fields, etc.
	 * @property {string} [accentForeground] The text color (must be HTML name, hex code, or RGB) used on `accent` background, for example, the text on buttons.
	 * @property {string} [backgroundColor] The `background-color` of the page (must be HTML name, hex code, or RGB).
	 * @property {string} [color] The `color` of the text on the page (must be HTML name, hex code, or RGB).
	 */

	/**
	 * Options for the page or form.
	 *
	 * @typedef {Object} OptionsType
	 * @property {"light"|"dark"} [colorScheme] The default or initial color scheme of the page. Default is `"light"`.
	 * @property {string} [errorFieldKey] The key used to identify the field in error objects. Default is `"field"`.
	 * @property {string} [errorMessageKey] The key used to identify the error message in error objects. Default is `"message"`.
	 * @property {"hide"|"show"} [footer] Controls visibility of the footer.
	 * @property {"hide"|"show"} [formsmdBranding] Controls visibility of the Forms.md branding.
	 * @property {Object} [getHeaders] Headers for GET requests.
	 * @property {boolean} [isFullPage] Whether to render in full page mode. Default is `false`.
	 * @property {number} [paddingInlineBottom] Padding bottom for inline pages or forms. Default is `20`.
	 * @property {number} [paddingInlineHorizontal] Horizontal padding for inline pages or forms. Default is `0`.
	 * @property {number} [paddingInlineTop] Padding top for inline pages or forms. Default is `20`.
	 * @property {"hide"|"show"|"decorative"} [pageProgress] Controls visibility and function of the page progress.
	 * @property {Object} [postData] Extra data sent with POST requests.
	 * @property {Object} [postHeaders] Headers for POST requests.
	 * @property {boolean} [prioritizeURLFormData] Whether to prioritize URL form data. Default is `false`.
	 * @property {RecaptchaType} [recaptcha] The Google reCAPTCHA attributes.
	 * @property {boolean} [sanitize] Whether to sanitize template. Default is `true`.
	 * @property {boolean} [saveState] Whether to save form data in local storage. Default is `true`.
	 * @property {boolean} [sendFilesAsBase64] Whether to send files as base64. Default is `false`.
	 * @property {boolean} [setColorSchemeAttrsAgain] Whether to set color scheme attributes again.
	 * @property {"hide"|"show"} [slideControls] Controls visibility of next and previous buttons.
	 * @property {number} [startSlide] The index of the first slide to make active. Default is `0`.
	 * @property {ThemeType} [themeDark] Dark theme.
	 * @property {ThemeType} [themeLight] Light theme.
	 */

	/**
	 * Create an instance of the class.
	 *
	 * @param {string} template
	 * @param {Document|HTMLElement|Element} container
	 * @param {OptionsType} options
	 */
	constructor(template, container, options) {
		this.container = container;

		// Set the options for use
		if (options) {
			// Color Scheme
			if (options.colorScheme === "light" || options.colorScheme === "dark") {
				this.options.colorScheme = options.colorScheme;
			}
			// Error field key
			if (
				options.errorFieldKey !== undefined &&
				typeof options.errorFieldKey === "string"
			) {
				this.options.errorFieldKey = options.errorFieldKey;
			}
			// Error message key
			if (
				options.errorMessageKey !== undefined &&
				typeof options.errorMessageKey === "string"
			) {
				this.options.errorMessageKey = options.errorMessageKey;
			}
			// Footer
			if (options.footer === "hide" || options.footer === "show") {
				this.options.footer = options.footer;
			}
			// Forms.md branding
			if (
				options.formsmdBranding === "hide" ||
				options.formsmdBranding === "show"
			) {
				this.options.formsmdBranding = options.formsmdBranding;
			}
			// GET headers
			if (
				options.getHeaders !== undefined &&
				typeof options.getHeaders === "object"
			) {
				this.options.getHeaders = {
					...this.options.getHeaders,
					...options.getHeaders,
				};
			}
			// Is full page
			if (
				options.isFullPage !== undefined &&
				typeof options.isFullPage === "boolean"
			) {
				this.options.isFullPage = options.isFullPage;
			}
			// Padding inline bottom
			if (
				options.paddingInlineBottom !== undefined &&
				typeof options.paddingInlineBottom === "number"
			) {
				this.options.paddingInlineBottom = options.paddingInlineBottom;
			}
			// Padding inline horizontal
			if (
				options.paddingInlineHorizontal !== undefined &&
				typeof options.paddingInlineHorizontal === "number"
			) {
				this.options.paddingInlineHorizontal = options.paddingInlineHorizontal;
			}
			// Padding inline top
			if (
				options.paddingInlineTop !== undefined &&
				typeof options.paddingInlineTop === "number"
			) {
				this.options.paddingInlineTop = options.paddingInlineTop;
			}
			// Page progress
			if (
				options.pageProgress === "hide" ||
				options.pageProgress === "show" ||
				options.pageProgress === "decorative"
			) {
				this.options.pageProgress = options.pageProgress;
			}
			// POST data
			if (
				options.postData !== undefined &&
				typeof options.postData === "object"
			) {
				this.options.postData = {
					...this.options.postData,
					...options.postData,
				};
			}
			// POST headers
			if (
				options.postHeaders !== undefined &&
				typeof options.postHeaders === "object"
			) {
				this.options.postHeaders = {
					...this.options.postHeaders,
					...options.postHeaders,
				};
			}
			// Prioritize form data from URLs
			if (
				options.prioritizeURLFormData !== undefined &&
				typeof options.prioritizeURLFormData === "boolean"
			) {
				this.options.prioritizeURLFormData = options.prioritizeURLFormData;
			}
			// Google reCAPTCHA
			if (
				options.recaptcha !== undefined &&
				typeof options.recaptcha === "object"
			) {
				if (
					options.recaptcha.siteKey !== undefined &&
					typeof options.recaptcha.siteKey === "string"
				) {
					this.options.recaptcha.siteKey = options.recaptcha.siteKey;
				}
				if (
					options.recaptcha.action !== undefined &&
					typeof options.recaptcha.action === "string"
				) {
					this.options.recaptcha.action = options.recaptcha.action;
				}
				if (
					options.recaptcha.badgePosition !== undefined &&
					typeof options.recaptcha.badgePosition === "string"
				) {
					this.options.recaptcha.badgePosition =
						options.recaptcha.badgePosition;
				}
				if (
					options.recaptcha.hideBadge !== undefined &&
					typeof options.recaptcha.hideBadge === "boolean"
				) {
					this.options.recaptcha.hideBadge = options.recaptcha.hideBadge;
				}
			}
			// Sanitize
			if (
				options.sanitize !== undefined &&
				typeof options.sanitize === "boolean"
			) {
				this.options.sanitize = options.sanitize;
			}
			// Save state
			if (
				options.saveState !== undefined &&
				typeof options.saveState === "boolean"
			) {
				this.options.saveState = options.saveState;
			}
			// Optional interactive features (assigned only when provided)
			if (
				options.variables !== undefined &&
				typeof options.variables === "object"
			) {
				this.options.variables = { ...options.variables };
			}
			if (
				options.autoSavePartial !== undefined &&
				typeof options.autoSavePartial === "boolean"
			) {
				this.options.autoSavePartial = options.autoSavePartial;
			}
			if (options.closeAfter !== undefined) {
				this.options.closeAfter = options.closeAfter;
			}
			if (typeof options.maxResponses === "number") {
				this.options.maxResponses = options.maxResponses;
			}
			if (typeof options.currentResponses === "number") {
				this.options.currentResponses = options.currentResponses;
			}
			if (typeof options.closedTitle === "string") {
				this.options.closedTitle = options.closedTitle;
			}
			if (typeof options.closedMessage === "string") {
				this.options.closedMessage = options.closedMessage;
			}
			if (options.password !== undefined) {
				this.options.password = options.password;
			}
			if (typeof options.passwordPrompt === "string") {
				this.options.passwordPrompt = options.passwordPrompt;
			}
			if (options.hiddenFields !== undefined) {
				this.options.hiddenFields = options.hiddenFields;
			}
			if (options.urlPrefill !== undefined) {
				this.options.urlPrefill = options.urlPrefill;
			}
			if (typeof options.dateFormat === "string") {
				this.options.dateFormat = options.dateFormat;
			}
			if (typeof options.dateCalendarPicker === "boolean") {
				this.options.dateCalendarPicker = options.dateCalendarPicker;
			}
			if (typeof options.autoAdvance === "boolean") {
				this.options.autoAdvance = options.autoAdvance;
			}
			if (options.messages && typeof options.messages === "object") {
				this.options.messages = { ...options.messages };
			}
			if (Array.isArray(options.languages)) {
				this.options.languages = options.languages;
			}
			if (options.analytics && typeof options.analytics === "object") {
				this.options.analytics = options.analytics;
			}
			if (options.endScreen && typeof options.endScreen === "object") {
				this.options.endScreen = options.endScreen;
			}
			if (options.turnstile && typeof options.turnstile === "object") {
				this.options.turnstile = options.turnstile;
			}
			if (options.hcaptcha && typeof options.hcaptcha === "object") {
				this.options.hcaptcha = options.hcaptcha;
			}
			if (typeof options.preventDuplicateSubmissions === "boolean") {
				this.options.preventDuplicateSubmissions =
					options.preventDuplicateSubmissions;
			}
			if (typeof options.duplicateSubmissionMessage === "string") {
				this.options.duplicateSubmissionMessage =
					options.duplicateSubmissionMessage;
			}
			if (options.payment && typeof options.payment === "object") {
				this.options.payment = options.payment;
			}
			if (options.scheduling && typeof options.scheduling === "object") {
				this.options.scheduling = options.scheduling;
			}
			if (options.fileUpload && typeof options.fileUpload === "object") {
				this.options.fileUpload = options.fileUpload;
			}
			if (options.googleDrive && typeof options.googleDrive === "object") {
				this.options.googleDrive = options.googleDrive;
			}
			// Send files as base64
			if (
				options.sendFilesAsBase64 !== undefined &&
				typeof options.sendFilesAsBase64 === "boolean"
			) {
				this.options.sendFilesAsBase64 = options.sendFilesAsBase64;
			}
			// Set color scheme attributes again
			if (
				options.setColorSchemeAttrsAgain !== undefined &&
				typeof options.setColorSchemeAttrsAgain === "boolean"
			) {
				this.options.setColorSchemeAttrsAgain =
					options.setColorSchemeAttrsAgain;
			} else if (!this.options.isFullPage) {
				this.options.setColorSchemeAttrsAgain = false;
			}
			// Slide controls
			if (
				options.slideControls === "hide" ||
				options.slideControls === "show"
			) {
				this.options.slideControls = options.slideControls;
			}
			// Start slide
			if (
				options.startSlide !== undefined &&
				typeof options.startSlide === "number"
			) {
				this.options.startSlide = options.startSlide;
			}
			// Theme dark
			if (
				options.themeDark !== undefined &&
				typeof options.themeDark === "object"
			) {
				if (
					options.themeDark.accent !== undefined &&
					typeof options.themeDark.accent === "string"
				) {
					this.options.themeDark.accent = options.themeDark.accent;
				}
				if (
					options.themeDark.accentForeground !== undefined &&
					typeof options.themeDark.accentForeground === "string"
				) {
					this.options.themeDark.accentForeground =
						options.themeDark.accentForeground;
				}
				if (
					options.themeDark.backgroundColor !== undefined &&
					typeof options.themeDark.backgroundColor === "string"
				) {
					this.options.themeDark.backgroundColor =
						options.themeDark.backgroundColor;
				}
				if (
					options.themeDark.color !== undefined &&
					typeof options.themeDark.color === "string"
				) {
					this.options.themeDark.color = options.themeDark.color;
				}
			}
			// Theme light
			if (
				options.themeLight !== undefined &&
				typeof options.themeLight === "object"
			) {
				if (
					options.themeLight.accent !== undefined &&
					typeof options.themeLight.accent === "string"
				) {
					this.options.themeLight.accent = options.themeLight.accent;
				}
				if (
					options.themeLight.accentForeground !== undefined &&
					typeof options.themeLight.accentForeground === "string"
				) {
					this.options.themeLight.accentForeground =
						options.themeLight.accentForeground;
				}
				if (
					options.themeLight.backgroundColor !== undefined &&
					typeof options.themeLight.backgroundColor === "string"
				) {
					this.options.themeLight.backgroundColor =
						options.themeLight.backgroundColor;
				}
				if (
					options.themeLight.color !== undefined &&
					typeof options.themeLight.color === "string"
				) {
					this.options.themeLight.color = options.themeLight.color;
				}
			}
		}

		// Set up the settings from the options
		const templateSettingsFromOptions = [];

		let colorScheme = this.options.colorScheme;
		const templateContainsColorScheme = template.match(
			/#!\s*color-scheme\s*=\s*(light|dark)/,
		);
		if (templateContainsColorScheme) {
			colorScheme = templateContainsColorScheme[1];
		} else {
			templateSettingsFromOptions.push(`#! color-scheme = ${colorScheme}`);
		}

		let theme = this.options.themeLight;
		let themeAltScheme = this.options.themeDark;
		if (colorScheme === "dark") {
			theme = this.options.themeDark;
			themeAltScheme = this.options.themeLight;
		}
		templateSettingsFromOptions.push(
			`#! accent = ${theme.accent} || ${themeAltScheme.accent}`,
		);
		templateSettingsFromOptions.push(
			`#! accent-foreground = ${theme.accentForeground} || ${themeAltScheme.accentForeground}`,
		);
		templateSettingsFromOptions.push(
			`#! background-color = ${theme.backgroundColor} || ${themeAltScheme.backgroundColor}`,
		);
		templateSettingsFromOptions.push(
			`#! color = ${theme.color} || ${themeAltScheme.color}`,
		);

		if (this.options.formsmdBranding !== undefined) {
			templateSettingsFromOptions.push(
				`#! formsmd-branding = ${this.options.formsmdBranding}`,
			);
		}
		if (this.options.footer !== undefined) {
			templateSettingsFromOptions.push(`#! footer = ${this.options.footer}`);
		}
		if (this.options.pageProgress !== undefined) {
			templateSettingsFromOptions.push(
				`#! page-progress = ${this.options.pageProgress}`,
			);
		}
		if (this.options.slideControls !== undefined) {
			templateSettingsFromOptions.push(
				`#! slide-controls = ${this.options.slideControls}`,
			);
		}

		// Set the template
		this._template = `${templateSettingsFromOptions.join("\n")}\n\n${template}`;
	}

	/**
	 * Set the state to defaults.
	 */
	setStateToDefaults = () => {
		const instance = this;

		instance.state = {
			bindDivTemplates: {},
			data: {},
			fieldTypes: {},
			formData: {},
			settings: getDefaultSettings(),
			slideData: {
				currentIndex: 0,
			},
		};
	};

	/**
	 * Add a single attribute value to an HTML element.
	 *
	 * @param {HTMLElement} elem
	 * @param {string} name
	 * @param {string} value
	 */
	setSingleAttribute = (elem, name, value) => {
		const attrs = elem.getAttribute(name) || "";
		const attrsArr = attrs
			.replace(/\s\s+/g, " ")
			.split(" ")
			.filter(function (v) {
				return v !== "";
			});
		attrsArr.push(value);
		elem.setAttribute(name, attrsArr.join(" "));
	};

	/**
	 * Remove a single attribute value from an HTML element.
	 *
	 * @param {HTMLElement} elem
	 * @param {string} name
	 * @param {string} value
	 */
	removeSingleAttribute = (elem, name, value) => {
		const attrs = elem.getAttribute(name) || "";
		const attrsArr = attrs
			.replace(/\s\s+/g, " ")
			.split(" ")
			.filter(function (v) {
				return v !== "";
			});
		const index = attrsArr.indexOf(value);
		if (index > -1) {
			attrsArr.splice(index, 1);
		}
		if (attrsArr.length > 0) {
			elem.setAttribute(name, attrsArr.join(" "));
		} else {
			elem.removeAttribute(name);
		}
	};

	/**
	 * Get the prefix for the page/form id.
	 *
	 * @returns {string}
	 */
	getIdPrefix = () => {
		const instance = this;

		return instance.state.settings.id !== ""
			? `${instance.state.settings.id}:`
			: "";
	};

	/**
	 * Build a canonical localStorage key scoped to this form instance and page.
	 *
	 * @param {string} suffix
	 * @returns {string}
	 */
	getLocalStorageKey = (suffix) => {
		const instance = this;
		return `formsmd:${instance.getIdPrefix()}${window.location.hostname}${window.location.pathname}${suffix}`;
	};

	/**
	 * Set the preferred color scheme (if one is found in the local storage).
	 * Depending on the preference from settings, either the domain-wide or the
	 * page-specific value is used.
	 */
	setPreferredColorScheme = () => {
		const instance = this;

		const rootElem = instance.container.querySelector(".fmd-root");
		const localStorageKey =
			rootElem.getAttribute("data-fmd-color-scheme-scope") === "isolate"
				? `formsmd:${instance.getIdPrefix()}${window.location.hostname}${
						window.location.pathname
					}color-scheme`
				: "formsmd:color-scheme";
		const preferredColorScheme = localStorage.getItem(localStorageKey);
		if (preferredColorScheme) {
			rootElem.setAttribute("data-fmd-color-scheme", preferredColorScheme);
		}
	};

	/**
	 * Toggle color scheme. If the preferred color scheme (from settings) is set
	 * to "isolate", the preference is saved (and used) only for that page.
	 * Otherwise, it is saved (and used) domain-wide.
	 *
	 * @param {MouseEvent} e
	 */
	toggleColorScheme = (e) => {
		const instance = this;

		e.preventDefault();
		const rootElem = instance.container.querySelector(".fmd-root");
		const localStorageKey =
			instance.state.settings["color-scheme-scope"] === "isolate"
				? `formsmd:${instance.getIdPrefix()}${window.location.hostname}${
						window.location.pathname
					}color-scheme`
				: "formsmd:color-scheme";
		const currentColorScheme = rootElem.getAttribute("data-fmd-color-scheme");
		if (currentColorScheme === "light") {
			rootElem.setAttribute("data-fmd-color-scheme", "dark");
			localStorage.setItem(localStorageKey, "dark");
		} else if (currentColorScheme === "dark") {
			rootElem.setAttribute("data-fmd-color-scheme", "light");
			localStorage.setItem(localStorageKey, "light");
		}
	};

	/**
	 * Create a random 32 characters id separated by dashes.
	 *
	 * @returns {string}
	 */
	createRandomId = () => {
		const characters =
			"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
		let id = "";
		for (let i = 0; i < 32; i++) {
			id += characters.charAt(Math.floor(Math.random() * characters.length));
		}
		return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
	};

	/**
	 * Get or create response id. This uniquely identifies one single form
	 * response. The id is created on initialization (unless one already
	 * exists), and it is removed when the user reaches the end slide.
	 *
	 * @returns {string}
	 */
	getOrCreateResponseId = () => {
		const instance = this;

		const localStorageKey = `formsmd:${instance.getIdPrefix()}${
			window.location.hostname
		}${window.location.pathname}response-id`;
		let responseId = localStorage.getItem(localStorageKey);
		if (!responseId) {
			responseId = instance.createRandomId();
			localStorage.setItem(localStorageKey, responseId);
		}
		return responseId;
	};

	/**
	 * Remove response id. This is called when the user reaches the end slide.
	 */
	removeResponseId = () => {
		const instance = this;

		const localStorageKey = `formsmd:${instance.getIdPrefix()}${
			window.location.hostname
		}${window.location.pathname}response-id`;
		localStorage.removeItem(localStorageKey);
	};

	/**
	 * Save form field value in local storage.
	 *
	 * @param {string} name
	 * @param {*} value
	 */
	saveFieldValue = (name, value) => {
		const instance = this;

		const localStorageKey = `formsmd:${instance.getIdPrefix()}${
			window.location.hostname
		}${window.location.pathname}form-data`;
		let savedFormData = localStorage.getItem(localStorageKey) || "{}";
		savedFormData = JSON.parse(savedFormData);
		savedFormData[name] = value;
		localStorage.setItem(localStorageKey, JSON.stringify(savedFormData));
	};

	/**
	 * Remove form data from local storage. This is called when the user reaches
	 * the end slide.
	 */
	removeSavedFormData = () => {
		const instance = this;

		const localStorageKey = `formsmd:${instance.getIdPrefix()}${
			window.location.hostname
		}${window.location.pathname}form-data`;
		localStorage.removeItem(localStorageKey);
	};

	/**
	 * Re-render the bind <div> and <span> elements.
	 *
	 * @param {string} name
	 */
	reRenderBindElems = (name) => {
		const instance = this;

		// Re-render the bind <div> elements
		const bindDivs = instance.container.querySelectorAll(
			`div[data-fmd-bind-${name}]`,
		);
		if (bindDivs.length > 0) {
			if (!instance._markedConfigured) {
				marked.use({
					renderer: renderer,
					markedSettings: {
						"css-prefix": instance.state.settings["css-prefix"],
						"form-delimiter": instance.state.settings["form-delimiter"],
						"id": instance.state.settings.id,
						"localization": instance.state.settings.localization,
					},
				});
				instance._markedConfigured = true;
			}
			bindDivs.forEach((div) => {
				const rawTemplate =
					instance.state.bindDivTemplates[
						div.getAttribute("data-fmd-bind-template-ref")
					];
				const safeTpl = instance.options.sanitize
					? stripDangerousTemplateTags(rawTemplate)
					: rawTemplate;
				const untrustedKeys = new Set([
					...Object.keys(instance.state.hiddenFields || {}),
					...(instance._urlPrefilledKeys || []),
				]);
				const safeFormData = {};
				for (const [k, v] of Object.entries(instance.state.formData || {})) {
					if (typeof v === "string" && untrustedKeys.has(k)) {
						// Neutralize Markdown link/image syntax on URL-supplied strings
						safeFormData[k] = v.replace(/\[/g, "&#91;").replace(/\]/g, "&#93;");
					} else {
						safeFormData[k] = v;
					}
				}
				let parsedTemplate = marked.parse(
					renderNunjucksTemplate(
						nunjucks,
						safeTpl,
						{
							...instance.state.data,
							...safeFormData,
						},
						false,
						true,
					),
				);
				if (instance.options.sanitize) {
					parsedTemplate = sanitizeHtml(parsedTemplate, createDOMPurify);
				}
				div.innerHTML = parsedTemplate;

				// Highlight code blocks again
				div.querySelectorAll("pre code").forEach((codeBlock) => {
					hljs.highlightElement(codeBlock);
				});

				// Add event listeners again
				instance.addEventListeners(div, false);
			});
		}

		// Re-render the bind <span> elements (respecting data-fmd-fallback when empty/whitespace)
		instance.container
			.querySelectorAll(`span[data-fmd-bind-${name}]`)
			.forEach((span) => {
				const rawVal = instance.state.formData[name];
				const isEmpty =
					rawVal === undefined ||
					rawVal === null ||
					(typeof rawVal === "string" && rawVal.trim() === "") ||
					(Array.isArray(rawVal) && rawVal.length === 0);
				const resolved =
					isEmpty && span.hasAttribute("data-fmd-fallback")
						? span.getAttribute("data-fmd-fallback") || ""
						: isEmpty
							? ""
							: Array.isArray(rawVal)
								? rawVal.join(", ")
								: rawVal;
				span.textContent = String(resolved);
				span.innerText = resolved;
			});
	};

	/**
	 * Get value of a set of radio buttons or checkboxes.
	 *
	 * @param {string} name
	 * @param {string} inputClass
	 * @param {"radio"|"checkbox"} type
	 * @returns {string|Array.<string>}
	 */
	getRadioCheckboxValue = (name, inputClass, type) => {
		const instance = this;

		// For radio buttons, the single checked value is returned
		if (type === "radio") {
			let value = "";
			const input = instance.container.querySelector(
				`.${inputClass}[type="radio"][name="${name}"]:checked`,
			);
			if (input) {
				value = input.value;
			}
			return value;
		}
		// For checkboxes, an array of checked values is returned
		else if (type === "checkbox") {
			const value = [];
			instance.container
				.querySelectorAll(
					`.${inputClass}[type="checkbox"][name="${name}"]:checked`,
				)
				.forEach((input) => {
					value.push(input.value);
				});
			return value;
		}
	};

	/**
	 * Set value of a set of radio buttons or checkboxes.
	 *
	 * @param {string} name
	 * @param {string} inputClass
	 * @param {"radio"|"checkbox"} type
	 * @param {string|Array.<string>} value
	 */
	setRadioCheckboxValue = (name, inputClass, type, value) => {
		const instance = this;

		// For radio buttons, the value is a single string
		if (type === "radio") {
			if (typeof value === "string") {
				value = value.trim();
			}
			const input = instance.container.querySelector(
				`.${inputClass}[type="radio"][name="${name}"][value="${value}"]`,
			);
			if (input) {
				input.checked = true;
			}
		}
		// For checkboxes, the value is an array of strings
		else if (type === "checkbox") {
			const values = {};
			for (const item of value) {
				values[item.trim()] = true;
			}
			instance.container
				.querySelectorAll(`.${inputClass}[type="checkbox"][name="${name}"]`)
				.forEach((input) => {
					input.checked = false;
					if (values[input.value]) {
						input.checked = true;
					}
				});
		}
	};

	/**
	 * Given a country calling code <select>, update placeholder of the
	 * corresponding telephone input using the selected <option>.
	 *
	 * @param {HTMLSelectElement} countryCodeSelect
	 */
	setTelInputPlaceholder = (countryCodeSelect) => {
		const telInput = countryCodeSelect
			.closest(".fmd-form-field")
			.querySelector('.fmd-form-str-input[type="tel"]');
		const selected = countryCodeSelect.selectedOptions[0];
		if (telInput && selected) {
			telInput.setAttribute(
				"placeholder",
				selected.getAttribute("data-fmd-placeholder"),
			);
		}
	};

	/**
	 * Set form data to state (value and type). Also re-render the bind <div>
	 * and <span> elements.
	 */
	setFormDataToState = () => {
		const instance = this;

		// Text fields
		instance.container
			.querySelectorAll(
				'input.fmd-form-str-input[type="text"], input.fmd-form-str-input[type="email"], input.fmd-form-str-input[type="url"], input.fmd-form-str-input[type="tel"], textarea.fmd-form-str-input',
			)
			.forEach((elem) => {
				let name = elem.getAttribute("name");
				const value = elem.value;
				const type = elem.getAttribute("type") || "text";
				instance.state.formData[name] = value;
				instance.state.fieldTypes[name] = type;
				instance.reRenderBindElems(name);
			});

		// Number fields
		instance.container
			.querySelectorAll('input.fmd-form-num-input[type="number"]')
			.forEach((elem) => {
				const name = elem.getAttribute("name");
				const value = isNumeric(elem.value) ? Number(elem.value) : null;
				instance.state.formData[name] = value;
				instance.state.fieldTypes[name] = "number";
				instance.reRenderBindElems(name);
			});

		// Select fields
		instance.container
			.querySelectorAll("select.fmd-form-str-select")
			.forEach((elem) => {
				const name = elem.getAttribute("name");
				const value = elem.value;
				instance.state.formData[name] = value;
				instance.state.fieldTypes[name] = "select";
				instance.reRenderBindElems(name);
			});

		// Choice fields
		instance.container
			.querySelectorAll(
				".fmd-form-check:first-child input.fmd-form-str-check-input",
			)
			.forEach((elem) => {
				const name = elem.getAttribute("name");
				const type = elem.getAttribute("type");
				const value = instance.getRadioCheckboxValue(
					name,
					"fmd-form-str-check-input",
					type,
				);
				instance.state.formData[name] = value;
				instance.state.fieldTypes[name] = "choice";
				instance.reRenderBindElems(name);
			});

		// Number choice fields
		instance.container
			.querySelectorAll("input.fmd-form-num-check-input:first-child")
			.forEach((elem) => {
				const name = elem.getAttribute("name");
				let value = instance.getRadioCheckboxValue(
					name,
					"fmd-form-num-check-input",
					"radio",
				);
				value = value ? parseInt(value) : null;
				instance.state.formData[name] = value;
				instance.state.fieldTypes[name] = "num-choice";
				instance.reRenderBindElems(name);
			});

		// Datetime fields
		instance.container
			.querySelectorAll(
				'input.fmd-form-datetime-input[type="datetime-local"], input.fmd-form-datetime-input[type="date"], input.fmd-form-datetime-input[type="time"]',
			)
			.forEach((elem) => {
				let name = elem.getAttribute("name");
				const value = elem.value;
				const type = elem.getAttribute("type");
				instance.state.formData[name] = value;
				instance.state.fieldTypes[name] = type;
				instance.reRenderBindElems(name);
			});
	};

	/**
	 * Set form data from URL parameters: set value in the DOM, update state,
	 * conditionally update local storage, and re-render the bind <div> and
	 * <span> elements. The local storage is updated if this function is called
	 * AFTER setting the saved form data (in local storage).
	 *
	 * @param {boolean} updateLocalStorage
	 */
	setFormDataFromURL = (updateLocalStorage) => {
		const instance = this;

		const urlParams = new URLSearchParams(window.location.search);
		for (const urlParam of urlParams) {
			let name = urlParam[0];
			let value = urlParam[1];

			// Make sure URL parameters are id-scoped unless options.urlPrefill explicitly allows bare keys
			if (instance.state.settings.id !== "") {
				if (name.startsWith(`${instance.state.settings.id}:`)) {
					name = name.replace(`${instance.state.settings.id}:`, "");
				} else if (
					instance.options.urlPrefill === true ||
					(Array.isArray(instance.options.urlPrefill) &&
						instance.options.urlPrefill.includes(name))
				) {
					// Bare query param explicitly allowed via options.urlPrefill
				} else {
					continue;
				}
			}

			if (!instance._urlPrefilledKeys) {
				instance._urlPrefilledKeys = new Set();
			}
			instance._urlPrefilledKeys.add(name);

			// Text field
			if (
				instance.state.fieldTypes[name] === "text" ||
				instance.state.fieldTypes[name] === "email" ||
				instance.state.fieldTypes[name] === "url" ||
				instance.state.fieldTypes[name] === "tel"
			) {
				const input = instance.container.querySelector(
					`.fmd-form-str-input[name="${name}"]`,
				);
				if (input) {
					input.value = value;
					instance.state.formData[name] = value;
					if (updateLocalStorage && instance.options.saveState) {
						instance.saveFieldValue(name, value);
					}
					instance.reRenderBindElems(name);
				}
			}

			// Number field
			if (instance.state.fieldTypes[name] === "number") {
				const input = instance.container.querySelector(
					`.fmd-form-num-input[name="${name}"]`,
				);
				if (input && isNumeric(value)) {
					value = Number(value);
					input.value = value;
					instance.state.formData[name] = value;
					if (updateLocalStorage && instance.options.saveState) {
						instance.saveFieldValue(name, value);
					}
					instance.reRenderBindElems(name);
				}
			}

			// Select field
			if (instance.state.fieldTypes[name] === "select") {
				const select = instance.container.querySelector(
					`.fmd-form-str-select[name="${name}"]`,
				);
				if (select) {
					const options = select.querySelectorAll("option");
					for (const option of options) {
						if (option.getAttribute("value") === value) {
							select.value = value;
							instance.state.formData[name] = value;
							if (updateLocalStorage && instance.options.saveState) {
								instance.saveFieldValue(name, value);
							}
							instance.reRenderBindElems(name);
							break;
						}
					}
					if (select.classList.contains("fmd-form-countrycode-select")) {
						instance.setTelInputPlaceholder(select);
					}
				}
			}

			// Choice field
			if (instance.state.fieldTypes[name] === "choice") {
				const input = instance.container.querySelector(
					`.fmd-form-str-check-input[name="${name}"]`,
				);
				if (input) {
					const type = input.getAttribute("type");

					// Set value, for checkbox, convert to array first
					if (type === "checkbox") {
						value = value.split(",");
					}
					instance.setRadioCheckboxValue(
						name,
						"fmd-form-str-check-input",
						type,
						value,
					);

					// Get value again, set to state, etc.
					value = instance.getRadioCheckboxValue(
						name,
						"fmd-form-str-check-input",
						type,
					);
					instance.state.formData[name] = value;
					if (updateLocalStorage && instance.options.saveState) {
						instance.saveFieldValue(name, value);
					}
					instance.reRenderBindElems(name);
				}
			}

			// Number choice field
			if (instance.state.fieldTypes[name] === "num-choice") {
				const input = instance.container.querySelector(
					`.fmd-form-num-check-input[name="${name}"]`,
				);
				if (input) {
					instance.setRadioCheckboxValue(
						name,
						"fmd-form-num-check-input",
						"radio",
						value,
					);
					value = instance.getRadioCheckboxValue(
						name,
						"fmd-form-num-check-input",
						"radio",
					);
					value = value ? parseInt(value) : null;
					instance.state.formData[name] = value;
					if (updateLocalStorage && instance.options.saveState) {
						instance.saveFieldValue(name, value);
					}
					instance.reRenderBindElems(name);
				}
			}

			// Datetime field
			if (
				instance.state.fieldTypes[name] === "datetime-local" ||
				instance.state.fieldTypes[name] === "date" ||
				instance.state.fieldTypes[name] === "time"
			) {
				const input = instance.container.querySelector(
					`.fmd-form-datetime-input[name="${name}"]`,
				);
				if (input) {
					input.value = value;
					instance.state.formData[name] = value;
					if (updateLocalStorage && instance.options.saveState) {
						instance.saveFieldValue(name, value);
					}
					instance.reRenderBindElems(name);
				}
			}
		}
	};

	/**
	 * Set form data saved in local storage: set value in the DOM, update state,
	 * and re-render the bind <div> and <span> elements.
	 */
	setSavedFormData = () => {
		const instance = this;

		const localStorageKey = `formsmd:${instance.getIdPrefix()}${
			window.location.hostname
		}${window.location.pathname}form-data`;
		const savedFormData = localStorage.getItem(localStorageKey);
		if (!savedFormData) {
			return;
		}
		for (const [name, value] of Object.entries(JSON.parse(savedFormData))) {
			// Text field
			if (
				instance.state.fieldTypes[name] === "text" ||
				instance.state.fieldTypes[name] === "email" ||
				instance.state.fieldTypes[name] === "url" ||
				instance.state.fieldTypes[name] === "tel"
			) {
				const input = instance.container.querySelector(
					`.fmd-form-str-input[name="${name}"]`,
				);
				if (input) {
					input.value = value;
					instance.state.formData[name] = value;
					instance.reRenderBindElems(name);
				}
			}

			// Number field
			if (instance.state.fieldTypes[name] === "number") {
				const input = instance.container.querySelector(
					`.fmd-form-num-input[name="${name}"]`,
				);
				if (input) {
					input.value = value;
					instance.state.formData[name] = value;
					instance.reRenderBindElems(name);
				}
			}

			// Select field
			if (instance.state.fieldTypes[name] === "select") {
				const select = instance.container.querySelector(
					`.fmd-form-str-select[name="${name}"]`,
				);
				if (select) {
					const options = select.querySelectorAll("option");
					for (const option of options) {
						if (option.getAttribute("value") === value) {
							select.value = value;
							instance.state.formData[name] = value;
							instance.reRenderBindElems(name);
							break;
						}
					}
					if (select.classList.contains("fmd-form-countrycode-select")) {
						instance.setTelInputPlaceholder(select);
					}
				}
			}

			// Choice field
			if (instance.state.fieldTypes[name] === "choice") {
				const input = instance.container.querySelector(
					`.fmd-form-str-check-input[name="${name}"]`,
				);
				if (input) {
					const type = input.getAttribute("type");
					instance.setRadioCheckboxValue(
						name,
						"fmd-form-str-check-input",
						type,
						value,
					);
					instance.state.formData[name] = instance.getRadioCheckboxValue(
						name,
						"fmd-form-str-check-input",
						type,
					);
					instance.reRenderBindElems(name);
				}
			}

			// Number choice field
			if (instance.state.fieldTypes[name] === "num-choice") {
				const input = instance.container.querySelector(
					`.fmd-form-num-check-input[name="${name}"]`,
				);
				if (input) {
					instance.setRadioCheckboxValue(
						name,
						"fmd-form-num-check-input",
						"radio",
						String(value),
					);
					instance.state.formData[name] = instance.getRadioCheckboxValue(
						name,
						"fmd-form-num-check-input",
						"radio",
					);
					instance.reRenderBindElems(name);
				}
			}

			// Datetime field
			if (
				instance.state.fieldTypes[name] === "datetime-local" ||
				instance.state.fieldTypes[name] === "date" ||
				instance.state.fieldTypes[name] === "time"
			) {
				const input = instance.container.querySelector(
					`.fmd-form-datetime-input[name="${name}"]`,
				);
				if (input) {
					input.value = value;
					instance.state.formData[name] = value;
					instance.reRenderBindElems(name);
				}
			}
		}
	};

	/**
	 * Given a form field element, remove all errors (and everything related).
	 *
	 * @param {HTMLElement} formField
	 */
	removeFieldErrors = (formField) => {
		const instance = this;

		// Remove all errors
		formField.querySelectorAll(".fmd-error").forEach((error) => {
			error.remove();
		});

		// Form fields with errors will have a type attribute
		const type = formField.getAttribute("data-fmd-type");

		// Remove WAI-ARIA tags
		// Choice field
		if (type === "radio" || type === "checkbox") {
			formField
				.querySelectorAll(".fmd-form-str-check-input")
				.forEach((input) => {
					input.removeAttribute("aria-invalid");
					input.removeAttribute("aria-describedby");
				});
		}
		// Number choice field
		else if (type === "num-radio") {
			formField
				.querySelectorAll(".fmd-form-num-check-input")
				.forEach((input) => {
					input.removeAttribute("aria-invalid");
					const name = input.getAttribute("name");
					instance.removeSingleAttribute(
						input,
						"aria-describedby",
						`${instance.getIdPrefix()}id_${name}-error`,
					);
				});
		}
		// Datetime field
		else if (type === "datetime-local" || type === "date" || type === "time") {
			formField
				.querySelectorAll(".fmd-form-datetime-input")
				.forEach((input) => {
					input.removeAttribute("aria-invalid");
					input.removeAttribute("aria-describedby");
				});
		}
		// File field
		else if (type === "file") {
			formField.querySelectorAll(".fmd-form-file-input").forEach((input) => {
				input.removeAttribute("aria-invalid");
				input.removeAttribute("aria-describedby");
			});
		}
	};

	/**
	 * Handle the inputs of text form fields: update value in the state, save
	 * value in local storage, remove errors and re-render the bind <div> and
	 * <span> elements.
	 *
	 * @param {InputEvent} e
	 */
	textFieldOnInput = (e) => {
		const instance = this;

		const name = e.target.getAttribute("name");
		const value = e.target.value;
		instance.state.formData[name] = value;
		if (instance.options.saveState) {
			instance.saveFieldValue(name, value);
		}
		instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
		instance.reRenderBindElems(name);
	};

	/**
	 * Handle the inputs of number form fields: update value in the state, save
	 * value in local storage, remove errors and re-render the bind <div> and
	 * <span> elements.
	 *
	 * @param {InputEvent} e
	 */
	numberFieldOnInput = (e) => {
		const instance = this;

		const name = e.target.getAttribute("name");
		const value = isNumeric(e.target.value) ? Number(e.target.value) : null;
		instance.state.formData[name] = value;
		if (instance.options.saveState) {
			instance.saveFieldValue(name, value);
		}
		instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
		instance.reRenderBindElems(name);
	};

	/**
	 * Handle the inputs of select form fields: update value in the state, save
	 * value in local storage, remove errors and re-render the bind <div> and
	 * <span> elements. If the select box is a country calling code select, then
	 * also update the placeholder of the corresponding telephone input.
	 *
	 * @param {InputEvent} e
	 */
	selectFieldOnInput = (e) => {
		const instance = this;

		const name = e.target.getAttribute("name");
		const value = e.target.value;
		instance.state.formData[name] = value;
		if (instance.options.saveState) {
			instance.saveFieldValue(name, value);
		}
		instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
		instance.reRenderBindElems(name);

		// Update placeholder of telephone input if country calling code <select>
		if (e.target.classList.contains("fmd-form-countrycode-select")) {
			instance.setTelInputPlaceholder(e.target);
		}
	};

	/**
	 * Handle the inputs of choice form fields: update value in the state, save
	 * value in local storage, remove errors and re-render the bind <div> and
	 * <span> elements.
	 *
	 * @param {InputEvent} e
	 */
	choiceFieldOnInput = (e) => {
		const instance = this;

		const name = e.target.getAttribute("name");
		const type = e.target.getAttribute("type");
		const value = instance.getRadioCheckboxValue(
			name,
			"fmd-form-str-check-input",
			type,
		);
		instance.state.formData[name] = value;
		if (instance.options.saveState) {
			instance.saveFieldValue(name, value);
		}
		instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
		instance.reRenderBindElems(name);
		if (e.isTrusted !== false) {
			instance.maybeAutoAdvanceChoice(e.target);
		}
	};

	/**
	 * Trigger selection blink and auto-advance on single-question
	 * radio choice slides.
	 *
	 * @param {HTMLInputElement} inputElem
	 */
	maybeAutoAdvanceChoice = (inputElem) => {
		const instance = this;

		if (
			!inputElem ||
			inputElem.getAttribute("type") !== "radio" ||
			!inputElem.checked
		) {
			return;
		}

		const label = inputElem.nextElementSibling;
		if (label && label.tagName === "LABEL") {
			label.classList.remove("fmd-choice-selected-blink");
			void label.offsetWidth;
			label.classList.add("fmd-choice-selected-blink");
		}

		if (instance.state.settings.page !== "form-slides") {
			return;
		}

		if (inputElem.getAttribute("data-fmd-is-other") === "true") {
			return;
		}

		const slide = inputElem.closest(".fmd-slide-active");
		if (!slide || slide.classList.contains("fmd-end-slide")) {
			return;
		}

		// Respect per-slide, template-level, or option-level auto-advance toggle
		const slideAuto = slide.getAttribute("data-fmd-auto-advance");
		const settingAuto = instance.state.settings["auto-advance"];
		if (
			slideAuto === "off" ||
			(slideAuto !== "on" &&
				(settingAuto === "off" ||
					settingAuto === "false" ||
					instance.options.autoAdvance === false))
		) {
			return;
		}

		// Only auto-advance when this choice is the sole visible field on the slide
		const visibleFields = Array.from(
			slide.querySelectorAll(".fmd-form-field"),
		).filter((field) => !field.classList.contains("fmd-d-none"));
		if (visibleFields.length !== 1) {
			return;
		}

		const ctaBtn =
			slide.querySelector(".fmd-submit-btn") ||
			slide.querySelector(".fmd-next-btn");
		if (!ctaBtn || ctaBtn.classList.contains("fmd-btn-processing")) {
			return;
		}

		setTimeout(function () {
			if (
				slide.classList.contains("fmd-slide-active") &&
				!ctaBtn.classList.contains("fmd-btn-processing")
			) {
				ctaBtn.click();
			}
		}, 380);
	};

	/**
	 * Handle the inputs of number choice form fields: update value in the
	 * state, save value in local storage, remove errors and re-render the bind
	 * <div> and <span> elements.
	 *
	 * @param {InputEvent} e
	 */
	numChoiceFieldOnInput = (e) => {
		const instance = this;

		const name = e.target.getAttribute("name");
		const value = parseInt(
			instance.getRadioCheckboxValue(name, "fmd-form-num-check-input", "radio"),
		);
		instance.state.formData[name] = value;
		if (instance.options.saveState) {
			instance.saveFieldValue(name, value);
		}
		instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
		instance.reRenderBindElems(name);
		if (e.isTrusted !== false) {
			instance.maybeAutoAdvanceChoice(e.target);
		}
	};

	/**
	 * Handle the inputs of datetime form fields: update value in the state,
	 * save value in local storage, remove errors and re-render the bind <div>
	 * and <span> elements.
	 *
	 * @param {InputEvent} e
	 */
	datetimeFieldOnInput = (e) => {
		const instance = this;

		const name = e.target.getAttribute("name");
		const value = e.target.value;
		instance.state.formData[name] = value;
		if (instance.options.saveState) {
			instance.saveFieldValue(name, value);
		}
		instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
		instance.reRenderBindElems(name);
	};

	/**
	 * Handle the inputs of file form fields: reset and update the wrapping
	 * <label> depending on the file chosen.
	 *
	 * @param {InputEvent} e
	 */
	fileFieldOnInput = (e) => {
		const instance = this;

		// Get the wrapper and inner section
		const label = e.target.closest(".fmd-form-file-label");
		const fileExistsSection = label.querySelector(".fmd-file-exists-section");

		// Reset first
		instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
		label.classList.remove("fmd-file-exists");
		fileExistsSection.innerHTML = "";

		// Get the file and update wrapper depending on type
		const imageFileTypes = [
			"image/apng",
			"image/bmp",
			"image/gif",
			"image/jpeg",
			"image/pjpeg",
			"image/png",
			"image/svg+xml",
			"image/tiff",
			"image/webp",
			"image/x-icon",
		];
		const files = Array.from(e.target.files || []);
		const file = files[0];
		if (file) {
			const formField = e.target.closest(".fmd-form-field");
			const fieldName =
				(formField && formField.getAttribute("data-fmd-name")) ||
				e.target.getAttribute("name") ||
				"file";
			const maxFiles = Number(e.target.getAttribute("data-fmd-max-files")) || 0;
			const sizeLimitMb =
				Number(formField && formField.getAttribute("data-fmd-size-limit")) || 0;
			const acceptAttr = (e.target.getAttribute("accept") || "").trim();

			// Abort any previous in-flight direct upload for this field
			instance.abortDirectFileUpload(fieldName);

			const fileMatchesAccept = (f, acceptStr) => {
				if (!acceptStr) {
					return true;
				}
				const tokens = acceptStr
					.split(",")
					.map((t) => t.trim().toLowerCase())
					.filter(Boolean);
				if (tokens.length === 0) {
					return true;
				}
				const fName = String(f.name || "").toLowerCase();
				const fType = String(f.type || "").toLowerCase();
				return tokens.some((tok) => {
					if (tok === "*/*") {
						return true;
					}
					if (tok === "image/*") {
						return imageFileTypes.includes(fType);
					}
					if (tok.startsWith(".")) {
						return fName.endsWith(tok);
					}
					if (tok.endsWith("/*")) {
						return fType.startsWith(tok.slice(0, -1));
					}
					return fType === tok;
				});
			};

			// Validate count, accept filter, and size limit across all selected files
			let fileValid = true;
			if (maxFiles > 0 && files.length > maxFiles) {
				e.target.value = "";
				fileValid = false;
				if (formField) {
					instance.addFieldError(
						formField,
						`${instance.getIdPrefix()}id_${fieldName}-error`,
						`Please select at most ${maxFiles} files`,
					);
				}
			} else if (
				acceptAttr === "image/*" &&
				files.some((f) => !imageFileTypes.includes(f.type))
			) {
				e.target.value = "";
				fileValid = false;
				if (formField) {
					instance.addFieldError(
						formField,
						`${instance.getIdPrefix()}id_${fieldName}-error`,
						"Please select an image file",
					);
				}
			} else if (
				acceptAttr &&
				files.some((f) => !fileMatchesAccept(f, acceptAttr))
			) {
				e.target.value = "";
				fileValid = false;
				if (formField) {
					instance.addFieldError(
						formField,
						`${instance.getIdPrefix()}id_${fieldName}-error`,
						`File type not allowed (accepted: ${acceptAttr})`,
					);
				}
			} else if (
				sizeLimitMb > 0 &&
				files.some((f) => f.size > sizeLimitMb * 1024 * 1024)
			) {
				e.target.value = "";
				fileValid = false;
				if (formField) {
					instance.addFieldError(
						formField,
						`${instance.getIdPrefix()}id_${fieldName}-error`,
						getTranslation(
							instance.state.settings.localization,
							"file-input-size-error",
							instance.options.messages,
						),
					);
				}
			}

			if (fileValid) {
				if (fileExistsSection._objectUrl) {
					try {
						URL.revokeObjectURL(fileExistsSection._objectUrl);
					} catch {
						// Ignore
					}
					fileExistsSection._objectUrl = null;
				}
				if (files.length === 1) {
					const safeFileName = escape$1(file.name, true);
					if (imageFileTypes.includes(file.type)) {
						const objUrl = URL.createObjectURL(file);
						fileExistsSection._objectUrl = objUrl;
						fileExistsSection.innerHTML = [
							`<span class="fmd-form-file-img-container">`,
							`	<img src="${objUrl}" alt="${safeFileName}">`,
							`</span>`,
							`<span class="fmd-d-block fmd-mt-3">`,
							`	<strong class="fmd-text-accent">${safeFileName}</strong>`,
							`</span>\n`,
						].join("\n");
					} else {
						fileExistsSection.innerHTML = [
							`<span class="fmd-form-file-img-container">`,
							`	<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" class="fmd-icon" aria-hidden="true" focusable="false"><path d="M352 448l0-256-112 0c-26.5 0-48-21.5-48-48l0-112L64 32C46.3 32 32 46.3 32 64l0 384c0 17.7 14.3 32 32 32l256 0c17.7 0 32-14.3 32-32zm-.5-288c-.7-2.8-2.1-5.4-4.2-7.4L231.4 36.7c-2.1-2.1-4.6-3.5-7.4-4.2L224 144c0 8.8 7.2 16 16 16l111.5 0zM0 64C0 28.7 28.7 0 64 0L220.1 0c12.7 0 24.9 5.1 33.9 14.1L369.9 129.9c9 9 14.1 21.2 14.1 33.9L384 448c0 35.3-28.7 64-64 64L64 512c-35.3 0-64-28.7-64-64L0 64z"/></svg>`,
							`</span>`,
							`<span class="fmd-d-block fmd-mt-3">`,
							`	<strong class="fmd-text-accent">${safeFileName}</strong>`,
							`</span>\n`,
						].join("\n");
					}
				} else {
					const itemsHtml = files
						.map((f) => {
							const kb = Math.max(1, Math.round(f.size / 1024));
							return `<span class="fmd-file-multi-item"><strong>${escape$1(f.name, true)}</strong> <span class="fmd-file-multi-size">(${kb} KB)</span></span>`;
						})
						.join("");
					fileExistsSection.innerHTML = `<span class="fmd-file-multi-list">${itemsHtml}</span>`;
				}
				label.classList.add("fmd-file-exists");

				// Direct signed-URL / upload-endpoint transfer with live progress bar
				const uploadOpts = instance.options && instance.options.fileUpload;
				if (
					uploadOpts &&
					(uploadOpts.uploadUrl ||
						typeof uploadOpts.getSignedUrl === "function")
				) {
					instance.startDirectFileUpload(
						fieldName,
						files,
						fileExistsSection,
						formField,
						uploadOpts,
					);
				}
			}
		}
	};

	/**
	 * Set the height of a <textarea> element.
	 *
	 * @param {HTMLTextAreaElement} textarea
	 */
	setTextareaHeight = (textarea) => {
		textarea.style.height = "";
		const computedStyle = window.getComputedStyle(textarea);
		const newHeight =
			parseFloat(textarea.scrollHeight) +
			parseFloat(computedStyle.borderTopWidth) +
			parseFloat(computedStyle.borderBottomWidth);
		textarea.style.height = String(newHeight) + "px";
	};

	/**
	 * Set the height of a <textarea> element on input.
	 *
	 * @param {InputEvent} e
	 */
	setTextareaHeightOnInput = (e) => {
		const instance = this;

		instance.setTextareaHeight(e.target);
	};

	/**
	 * Reset file input when the corresponding reset button is clicked.
	 *
	 * @param {MouseEvent} e
	 */
	fileInputResetBtnOnClick = (e) => {
		const instance = this;

		// Get the input, wrapper and inner section
		const fileInput = e.target
			.closest(".fmd-form-field")
			.querySelector('.fmd-form-file-input[type="file"]');
		const label = e.target
			.closest(".fmd-form-field")
			.querySelector(".fmd-form-file-label");
		const fileExistsSection = label.querySelector(".fmd-file-exists-section");

		// Reset
		if (fileInput && label && fileExistsSection) {
			const name = fileInput.getAttribute("name");
			if (name) {
				instance.abortDirectFileUpload(name);
			}
			fileInput.value = "";
			instance.removeFieldErrors(e.target.closest(".fmd-form-field"));
			label.classList.remove("fmd-file-exists");
			fileExistsSection.innerHTML = "";
		}
	};

	/**
	 * Abort any in-flight direct upload for a field and clear its uploaded state.
	 *
	 * @param {string} fieldName
	 */
	abortDirectFileUpload = (fieldName) => {
		const instance = this;
		if (!fieldName) {
			return;
		}
		if (instance._fileUploadSeq) {
			instance._fileUploadSeq[fieldName] =
				(instance._fileUploadSeq[fieldName] || 0) + 1;
		}
		if (instance._fileUploadXhrs && instance._fileUploadXhrs[fieldName]) {
			try {
				instance._fileUploadXhrs[fieldName].abort();
			} catch {
				// Ignore
			}
			delete instance._fileUploadXhrs[fieldName];
		}
		if (instance._uploadedFiles) {
			delete instance._uploadedFiles[fieldName];
		}
		if (instance._fileUploadStatus) {
			delete instance._fileUploadStatus[fieldName];
		}
		if (instance.state && instance.state.formData) {
			delete instance.state.formData[fieldName];
		}
	};

	/**
	 * Upload selected files directly to a signed URL or upload endpoint with
	 * live XMLHttpRequest progress feedback and race-safe cancellation.
	 *
	 * @param {string} fieldName
	 * @param {Array.<File>} files
	 * @param {HTMLElement} statusHost
	 * @param {HTMLElement|null} formField
	 * @param {Object} uploadOpts
	 */
	startDirectFileUpload = async (
		fieldName,
		files,
		statusHost,
		formField,
		uploadOpts,
	) => {
		const instance = this;
		if (!instance._uploadedFiles) {
			instance._uploadedFiles = {};
		}
		if (!instance._fileUploadSeq) {
			instance._fileUploadSeq = {};
		}
		if (!instance._fileUploadXhrs) {
			instance._fileUploadXhrs = {};
		}
		if (!instance._fileUploadStatus) {
			instance._fileUploadStatus = {};
		}
		instance.abortDirectFileUpload(fieldName);
		const seq = (instance._fileUploadSeq[fieldName] || 0) + 1;
		instance._fileUploadSeq[fieldName] = seq;
		instance._fileUploadStatus[fieldName] = "pending";

		const barWrap = document.createElement("span");
		barWrap.className = "fmd-file-upload-progress";
		barWrap.innerHTML =
			'<span class="fmd-file-upload-bar-track"><span class="fmd-file-upload-bar-fill" style="width:0%"></span></span><span class="fmd-file-upload-pct">Uploading 0%</span>';
		statusHost.appendChild(barWrap);
		const fillEl = barWrap.querySelector(".fmd-file-upload-bar-fill");
		const pctEl = barWrap.querySelector(".fmd-file-upload-pct");

		const uploadedResults = [];
		const totalBytes = files.reduce((acc, f) => acc + (f.size || 1), 0);
		let completedBytes = 0;

		try {
			for (const file of files) {
				if (instance._fileUploadSeq[fieldName] !== seq) {
					return;
				}
				let targetUrl = uploadOpts.uploadUrl || "";
				let method = uploadOpts.method || "POST";
				let extraHeaders = { ...(uploadOpts.headers || {}) };
				let body = null;
				let publicUrl = "";

				if (typeof uploadOpts.getSignedUrl === "function") {
					const signed = await uploadOpts.getSignedUrl(file, {
						fieldName,
						formId: instance.state.settings.id || "",
					});
					if (instance._fileUploadSeq[fieldName] !== seq) {
						return;
					}
					targetUrl = signed.uploadUrl || signed.url || "";
					method = signed.method || "PUT";
					extraHeaders = { ...extraHeaders, ...(signed.headers || {}) };
					if (method.toUpperCase() === "PUT") {
						extraHeaders["Content-Type"] =
							extraHeaders["Content-Type"] ||
							file.type ||
							"application/octet-stream";
						body = file;
					} else {
						const fd = new FormData();
						fd.append("file", file, file.name);
						body = fd;
					}
					publicUrl = signed.fileUrl || signed.publicUrl || targetUrl;
				} else {
					const fd = new FormData();
					fd.append("file", file, file.name);
					fd.append("field", fieldName);
					body = fd;
				}

				const resText = await new Promise((resolve, reject) => {
					const xhr = new XMLHttpRequest();
					instance._fileUploadXhrs[fieldName] = xhr;
					xhr.open(method, targetUrl, true);
					for (const [k, v] of Object.entries(extraHeaders)) {
						xhr.setRequestHeader(k, v);
					}
					if (xhr.upload) {
						xhr.upload.onprogress = (ev) => {
							if (
								ev.lengthComputable &&
								instance._fileUploadSeq[fieldName] === seq
							) {
								const pct = Math.min(
									99,
									Math.round(((completedBytes + ev.loaded) / totalBytes) * 100),
								);
								fillEl.style.width = `${pct}%`;
								pctEl.textContent = `Uploading ${pct}%`;
							}
						};
					}
					xhr.onload = () => {
						if (instance._fileUploadXhrs[fieldName] === xhr) {
							delete instance._fileUploadXhrs[fieldName];
						}
						if (xhr.status >= 200 && xhr.status < 300) {
							resolve(xhr.responseText || "");
						} else {
							reject(new Error(`Upload failed (${xhr.status})`));
						}
					};
					xhr.onerror = () => {
						if (instance._fileUploadXhrs[fieldName] === xhr) {
							delete instance._fileUploadXhrs[fieldName];
						}
						reject(new Error("Upload network error"));
					};
					xhr.onabort = () => {
						if (instance._fileUploadXhrs[fieldName] === xhr) {
							delete instance._fileUploadXhrs[fieldName];
						}
						reject(new Error("__ABORTED__"));
					};
					xhr.send(body);
				});

				if (instance._fileUploadSeq[fieldName] !== seq) {
					return;
				}

				completedBytes += file.size || 1;
				let resolvedUrl = publicUrl;
				if (!resolvedUrl && resText) {
					try {
						const parsed = JSON.parse(resText);
						resolvedUrl = parsed.url || parsed.fileUrl || "";
					} catch {
						resolvedUrl = "";
					}
				}
				const record = {
					name: file.name,
					size: file.size,
					type: file.type,
					uploaded: true,
				};
				if (resolvedUrl) {
					record.url = resolvedUrl;
				}
				uploadedResults.push(record);
			}

			if (instance._fileUploadSeq[fieldName] !== seq) {
				return;
			}
			// Keep uploaded metadata ONLY in _uploadedFiles so postFormData doesn't send duplicates
			instance._uploadedFiles[fieldName] = uploadedResults;
			instance._fileUploadStatus[fieldName] = "done";
			fillEl.style.width = "100%";
			pctEl.textContent = "Uploaded ✓";
			barWrap.classList.add("fmd-file-upload-done");
		} catch (err) {
			if (
				(err && err.message === "__ABORTED__") ||
				instance._fileUploadSeq[fieldName] !== seq
			) {
				return;
			}
			instance._fileUploadStatus[fieldName] = "error";
			pctEl.textContent = (err && err.message) || "Upload failed";
			barWrap.classList.add("fmd-file-upload-error");
			if (formField) {
				instance.addFieldError(
					formField,
					`${instance.getIdPrefix()}id_${fieldName}-error`,
					(err && err.message) || "File upload failed. Please try again.",
				);
			}
		}
	};

	/**
	 * Given a <button> element, set it to the processing state.
	 *
	 * @param {HTMLButtonElement} btn
	 */
	setBtnProcessing = (btn) => {
		const instance = this;

		btn.classList.add("fmd-btn-processing");
		const localization = instance.state.settings.localization;
		btn.setAttribute("aria-label", getTranslation(localization, "loading"));
	};

	/**
	 * Given a <button> element, remove its processing state.
	 *
	 * @param {HTMLButtonElement} btn
	 */
	removeBtnProcessing = (btn) => {
		const instance = this;

		btn.classList.remove("fmd-btn-processing");
		btn.removeAttribute("aria-label");
		const localization = instance.state.settings.localization;
		const footerPreviousBtn = instance.container.querySelector(
			".fmd-footer .fmd-previous-btn",
		);
		const footerNextBtn = instance.container.querySelector(
			".fmd-footer .fmd-next-btn",
		);
		if (btn === footerPreviousBtn) {
			btn.setAttribute(
				"aria-label",
				getTranslation(localization, "previous-btn"),
			);
		} else if (btn === footerNextBtn) {
			btn.setAttribute("aria-label", getTranslation(localization, "next-btn"));
		}
	};

	/**
	 * Given a slide element, remove all errors (and everything related).
	 *
	 * @param {HTMLElement} slide
	 */
	removeSlideErrors = (slide) => {
		const instance = this;

		// Remove all field errors
		slide.querySelectorAll(".fmd-form-field").forEach((formField) => {
			instance.removeFieldErrors(formField);
		});

		// Remove all slide errors
		slide.querySelectorAll(".fmd-error").forEach((error) => {
			error.remove();
		});

		// Remove WAI-ARIA tag from CTA button
		const ctaBtn =
			slide.querySelector(".fmd-submit-btn") ||
			slide.querySelector(".fmd-next-btn");
		ctaBtn.removeAttribute("aria-describedby");
	};

	/**
	 * Add an error inside the given form field element.
	 *
	 * @param {HTMLElement} formField
	 * @param {string} errorId
	 * @param {string} message
	 */
	addFieldError = (formField, errorId, message) => {
		const error = document.createElement("div");
		error.setAttribute("id", errorId);
		error.innerHTML = [
			`<div class="fmd-error">`,
			`	<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" class="fmd-icon fmd-error-icon" aria-hidden="true" focusable="false"><path d="M256 32c14.2 0 27.3 7.5 34.5 19.8l216 368c7.3 12.4 7.3 27.7 .2 40.1S486.3 480 472 480H40c-14.3 0-27.6-7.7-34.7-20.1s-7-27.8 .2-40.1l216-368C228.7 39.5 241.8 32 256 32zm0 128c-13.3 0-24 10.7-24 24V296c0 13.3 10.7 24 24 24s24-10.7 24-24V184c0-13.3-10.7-24-24-24zm32 224a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z"/></svg>`,
			`	${message}`,
			`</div>`,
		].join("\n");
		formField.insertAdjacentElement("beforeend", error);
	};

	/**
	 * Given a <form> element, validate and add errors if necessary. By default,
	 * most form fields rely entirely on built-in client-side validation that is
	 * found in browsers.
	 *
	 * @param {HTMLFormElement} form
	 * @returns {boolean} form is valid or not
	 */
	formValid = (form) => {
		const instance = this;

		const localization = instance.state.settings.localization;

		// Remove all form errors (reset)
		instance.removeSlideErrors(form);

		// By default, form is valid
		let isFormValid = true;
		const formFieldsWithError = [];

		// Go through form fields to validate
		// These fields will have a type attribute
		form
			.querySelectorAll(
				'.fmd-form-field[data-fmd-type="radio"][data-fmd-required], .fmd-form-field[data-fmd-type="checkbox"][data-fmd-required], .fmd-form-field[data-fmd-type="num-radio"][data-fmd-required], .fmd-form-field[data-fmd-type="datetime-local"], .fmd-form-field[data-fmd-type="date"], .fmd-form-field[data-fmd-type="time"], .fmd-form-field[data-fmd-type="file"]',
			)
			.forEach((formField) => {
				const name = formField.getAttribute("data-fmd-name");
				const type = formField.getAttribute("data-fmd-type");

				// Required choice fields
				if (type === "radio" || type === "checkbox") {
					const value = instance.getRadioCheckboxValue(
						name,
						"fmd-form-str-check-input",
						type,
					);
					if (value.length === 0) {
						isFormValid = false;
						formFieldsWithError.push(formField);

						// Add error
						const errorId = `${instance.getIdPrefix()}id_${name}-error`;
						instance.addFieldError(
							formField,
							errorId,
							getTranslation(
								localization,
								"choice-field-required",
								instance._activeMessages,
							),
						);

						// Add WAI-ARIA tags to the inputs
						formField
							.querySelectorAll(".fmd-form-str-check-input")
							.forEach((input) => {
								input.setAttribute("aria-invalid", "true");
								input.setAttribute("aria-describedby", errorId);
							});
					}
				}
				// Required number choice fields
				else if (type === "num-radio") {
					const value = instance.getRadioCheckboxValue(
						name,
						"fmd-form-num-check-input",
						"radio",
					);
					if (value.length === 0) {
						isFormValid = false;
						formFieldsWithError.push(formField);

						// Add error
						const errorId = `${instance.getIdPrefix()}id_${name}-error`;
						instance.addFieldError(
							formField,
							errorId,
							getTranslation(
								localization,
								"number-choice-field-required",
								instance._activeMessages,
							),
						);

						// Add WAI-ARIA tags to the inputs
						formField
							.querySelectorAll(".fmd-form-num-check-input")
							.forEach((input) => {
								input.setAttribute("aria-invalid", "true");
								instance.setSingleAttribute(input, "aria-describedby", errorId);
							});
					}
				}
				// Datetime fields
				else if (
					type === "datetime-local" ||
					type === "date" ||
					type === "time"
				) {
					const value = formField.querySelector(
						`.fmd-form-datetime-input[name="${name}"]`,
					).value;

					// Set up the pattern and error translation key
					let pattern = /.*/;
					let errorTranslationKey = "";
					if (type === "datetime-local") {
						pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
						errorTranslationKey = "datetime-input-error";
					} else if (type === "date") {
						pattern = /^\d{4}-\d{2}-\d{2}$/;
						errorTranslationKey = "date-input-error";
					} else if (type === "time") {
						pattern = /^\d{2}:\d{2}$/;
						errorTranslationKey = "time-input-error";
					}

					const tfDateWrap = formField.querySelector(".fmd-ui-date");
					const hasInvalidSegmentedDate =
						type === "date" &&
						tfDateWrap &&
						tfDateWrap.dataset.fmdDateInvalid === "true";

					if (
						hasInvalidSegmentedDate ||
						(value !== "" && !value.match(pattern))
					) {
						isFormValid = false;
						formFieldsWithError.push(formField);

						// Add error (match configured segmented date format when applicable)
						const errorId = `${instance.getIdPrefix()}id_${name}-error`;
						const customDateMsg =
							instance._activeMessages &&
							instance._activeMessages[errorTranslationKey];
						const configuredDateFmt =
							type === "date" && tfDateWrap
								? tfDateWrap.getAttribute("data-fmd-date-format")
								: "";
						const dateErrorMsg = customDateMsg
							? customDateMsg
							: type === "date" &&
								  configuredDateFmt &&
								  configuredDateFmt !== "YYYY-MM-DD"
								? `Please enter a valid date (${configuredDateFmt}).`
								: getTranslation(
										localization,
										errorTranslationKey,
										instance._activeMessages,
									);
						instance.addFieldError(formField, errorId, dateErrorMsg);

						// Add WAI-ARIA tags to the input
						formField
							.querySelectorAll(".fmd-form-datetime-input, .fmd-ui-date-part")
							.forEach((input) => {
								input.setAttribute("aria-invalid", "true");
								input.setAttribute("aria-describedby", errorId);
							});
					}
				}
				// File fields
				else if (type === "file") {
					const uploadStatus =
						instance._fileUploadStatus && instance._fileUploadStatus[name];
					if (uploadStatus === "pending" || uploadStatus === "error") {
						isFormValid = false;
						formFieldsWithError.push(formField);
						const errorId = `${instance.getIdPrefix()}id_${name}-error`;
						instance.addFieldError(
							formField,
							errorId,
							uploadStatus === "pending"
								? "Please wait for the file upload to finish."
								: "File upload failed. Please select the file again.",
						);
					} else {
						const sizeLimit = Number(
							formField.getAttribute("data-fmd-size-limit"),
						);
						const fileList = Array.from(
							formField.querySelector(".fmd-form-file-input").files || [],
						);
						const oversized = fileList.some(
							(f) => Number((f.size / 1024 / 1024).toFixed(4)) > sizeLimit,
						);
						if (oversized) {
							isFormValid = false;
							formFieldsWithError.push(formField);

							// Add error
							const errorId = `${instance.getIdPrefix()}id_${name}-error`;
							instance.addFieldError(
								formField,
								errorId,
								getTranslation(
									localization,
									"file-input-size-error",
									instance._activeMessages,
								),
							);

							// Add WAI-ARIA tags to the input
							formField
								.querySelectorAll(".fmd-form-file-input")
								.forEach((input) => {
									input.setAttribute("aria-invalid", "true");
									input.setAttribute("aria-describedby", errorId);
								});
						}
					}
				}
			});

		// Validate native HTML5 controls with inline error badges when novalidate is active
		if (form.hasAttribute("novalidate")) {
			form.querySelectorAll(".fmd-form-field").forEach((formField) => {
				if (
					formField.classList.contains("fmd-d-none") ||
					formFieldsWithError.includes(formField)
				) {
					return;
				}
				const controls = formField.querySelectorAll(
					"input.fmd-form-control, textarea.fmd-form-control, select.fmd-form-select",
				);
				for (const control of controls) {
					if (control.disabled) {
						continue;
					}
					if (
						typeof control.checkValidity === "function" &&
						!control.checkValidity()
					) {
						isFormValid = false;
						formFieldsWithError.push(formField);
						const name = control.getAttribute("name") || "field";
						const errorId = `${instance.getIdPrefix()}id_${name}-error`;
						const message =
							control.validity && control.validity.valueMissing
								? "Please fill this in"
								: control.validationMessage || "Please fill this in";
						instance.addFieldError(formField, errorId, message);
						control.setAttribute("aria-invalid", "true");
						control.setAttribute("aria-describedby", errorId);
						break;
					}
				}
			});
		}

		// Validate extended form fields (matrix, signature, media, payment, scheduling, google-drive)
		if (!validateExtendedFields(instance, form, formFieldsWithError)) {
			isFormValid = false;
		}
		// Validate choice min/max selection limits
		if (!validateChoiceEnhancements(instance, form, formFieldsWithError)) {
			isFormValid = false;
		}

		// Focus on the first form field with error
		if (formFieldsWithError.length > 0) {
			const inputToFocus =
				formFieldsWithError[0].querySelector(".fmd-ui-dropdown-trigger") ||
				formFieldsWithError[0].querySelector(".fmd-ui-date-month") ||
				formFieldsWithError[0].querySelector(
					"input.fmd-form-control, textarea.fmd-form-control, select.fmd-form-select, .fmd-form-str-check-input, .fmd-form-num-check-input, .fmd-form-datetime-input, .fmd-form-file-input",
				);
			if (inputToFocus) {
				inputToFocus.focus();
			}
			const ctaBtn = form.querySelector(".fmd-submit-btn");
			if (ctaBtn) {
				ctaBtn.classList.remove("fmd-shake");
				void ctaBtn.offsetWidth;
				ctaBtn.classList.add("fmd-shake");
			}
		}

		return isFormValid;
	};

	/**
	 * When an error occurs during form submission or slide transition, add an
	 * error inside the slide element that contains the messages (if any).
	 *
	 * @param {HTMLElement} slide
	 * @param {HTMLButtonElement} ctaBtn
	 * @param {Array.<string>} messages
	 */
	addSlideError = (slide, ctaBtn, messages) => {
		const instance = this;

		const localization = instance.state.settings.localization;
		const error = document.createElement("div");
		const errorId = `${instance.getIdPrefix()}id_slide-${
			instance.state.slideData.currentIndex
		}-error`;
		error.setAttribute("id", errorId);
		const messageList = [];
		if (messages.length > 0) {
			messageList.push('<ul class="fmd-error-list">');
			for (const message of messages) {
				messageList.push(`<li>${message}</li>`);
			}
			messageList.push("</ul>");
		}
		error.innerHTML = [
			`<div class="fmd-error">`,
			`	<div class="fmd-error-inner">`,
			`		<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" class="fmd-icon fmd-error-icon" aria-hidden="true" focusable="false"><path d="M256 32c14.2 0 27.3 7.5 34.5 19.8l216 368c7.3 12.4 7.3 27.7 .2 40.1S486.3 480 472 480H40c-14.3 0-27.6-7.7-34.7-20.1s-7-27.8 .2-40.1l216-368C228.7 39.5 241.8 32 256 32zm0 128c-13.3 0-24 10.7-24 24V296c0 13.3 10.7 24 24 24s24-10.7 24-24V184c0-13.3-10.7-24-24-24zm32 224a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z"/></svg>`,
			`		${getTranslation(localization, "slide-error")}`,
			`	</div>`,
			`	${messageList.join("\n")}`,
			`</div>`,
		].join("\n");
		ctaBtn.setAttribute("aria-describedby", errorId);
		slide.insertAdjacentElement("beforeend", error);
	};

	/**
	 * GET data from remote source. A remote source here is anything outside of
	 * the actual template.
	 *
	 * @returns {Promise<string>}
	 */
	getRemoteData = () => {
		const instance = this;

		// If the page is a file, return resolved promise
		// This way, the page can load quickly (useful when drafting)
		if (window.location.protocol === "file:") {
			console.warn("Remote data not loaded: HTML page is a file (CORS issue).");
			return Promise.resolve("").then((result) => {
				return result;
			});
		}

		// GET url not provided in settings (return resolved promise)
		if (instance.state.settings["get-url"] === undefined) {
			return Promise.resolve("").then((result) => {
				return result;
			});
		}

		// Fetch data using GET url
		return fetch(instance.state.settings["get-url"], {
			method: "GET",
			headers: instance.options.getHeaders,
		})
			.then((response) => {
				if (response.ok) {
					return response.text();
				} else {
					console.error("Network response not ok.");
					return "";
				}
			})
			.catch((error) => {
				console.error(error);
				return "";
			});
	};

	/**
	 * Convert timezone offset (in minutes) to the +HH:mm or -HH:mm format.
	 *
	 * @param {number} minutes
	 * @returns {String}
	 */
	convertTimezoneOffset = (minutes) => {
		const sign = minutes > 0 ? "-" : "+";
		const absoluteMinutes = Math.abs(minutes);
		const hours = Math.floor(absoluteMinutes / 60);
		const mins = absoluteMinutes % 60;

		// Pad hours and minutes with leading zeros if necessary
		const HH = String(hours).padStart(2, "0");
		const mm = String(mins).padStart(2, "0");

		return `${sign}${HH}:${mm}`;
	};

	/**
	 * Execute Google reCAPTCHA v3 validation.
	 *
	 * @returns {Promise<string>} The Google reCAPTCHA token
	 */
	executeRecaptcha = () => {
		const instance = this;

		return new Promise((resolve) => {
			if (!instance.options.recaptcha.siteKey) {
				resolve("");
				return;
			}

			if (!window.grecaptcha) {
				console.error("CAPTCHA not loaded. Please try again.");
				resolve("");
				return;
			}

			window.grecaptcha.ready(() => {
				window.grecaptcha
					.execute(instance.options.recaptcha.siteKey, {
						action: instance.options.recaptcha.action,
					})
					.then((token) => resolve(token))
					.catch((error) => {
						console.error("CAPTCHA execution error:", error);
						resolve("");
					});
			});
		});
	};

	/**
	 * Convert a file to base64
	 *
	 * @param {File} file
	 * @returns {Promise<string>}
	 */
	fileToBase64 = (file) => {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.readAsDataURL(file);
			reader.onload = () => resolve(reader.result.split(",")[1]);
			reader.onerror = (error) => reject(error);
		});
	};

	/**
	 * POST form data.
	 *
	 * @param {boolean} postCondition
	 * @param {boolean} end
	 * @returns {Promise<{ok: boolean, json: Object}>}
	 */
	postFormData = (postCondition, end) => {
		const instance = this;

		// If the post condition is false, return resolved promise
		if (!postCondition) {
			return Promise.resolve({ ok: true, json: {} }).then((result) => {
				return result;
			});
		}

		// If the page is a file, return resolved promise
		// This way, the form can continue working (useful when drafting)
		if (window.location.protocol === "file:") {
			console.warn("Form data not sent: HTML page is a file (CORS issue).");
			return Promise.resolve({ ok: true, json: {} }).then((result) => {
				return result;
			});
		}

		// POST url not provided in settings (return resolved promise)
		// True is returned with a console warning
		// Again, this way, the form can continue working (useful when drafting)
		if (instance.state.settings["post-url"] === undefined) {
			console.warn('Form data not sent: "post-url" setting not found.');
			return Promise.resolve({ ok: true, json: {} }).then((result) => {
				return result;
			});
		}

		// Create the form data to send
		const formData = new FormData();

		// Set the POST data from the options
		for (const [key, value] of Object.entries(instance.options.postData)) {
			formData.append(key, value);
		}

		// Set the form data from the state
		// Make sure to add the user timezone offset to the local datetime inputs
		let timezoneOffset = "";
		try {
			timezoneOffset = instance.convertTimezoneOffset(
				new Date().getTimezoneOffset(),
			);
		} catch (error) {
			console.error(error);
		}
		for (const [key, value] of Object.entries(instance.state.formData)) {
			if (instance.state.fieldTypes[key] === "datetime-local") {
				formData.append(key, `${value}${timezoneOffset}`);
			} else if (instance.state.fieldTypes[key] === "media") {
				// Media blobs are appended in processFiles()
				continue;
			} else if (value !== null && typeof value === "object") {
				formData.append(key, JSON.stringify(value));
			} else {
				formData.append(key, value);
			}
		}

		// Add the password inputs (these are not in the state)
		instance.container
			.querySelectorAll('.fmd-form-password-input[type="password"]')
			.forEach((input) => {
				formData.append(input.getAttribute("name"), input.value);
			});

		// Process files - either append directly or convert to base64
		const processFiles = async () => {
			const _fileFields = [];
			const fileInputs = instance.container.querySelectorAll(
				'.fmd-form-file-input[type="file"]',
			);

			for (const input of fileInputs) {
				const name = input.getAttribute("name");
				if (
					instance._uploadedFiles &&
					Array.isArray(instance._uploadedFiles[name]) &&
					instance._uploadedFiles[name].length > 0
				) {
					formData.append(name, JSON.stringify(instance._uploadedFiles[name]));
					_fileFields.push(name);
					continue;
				}
				const fileList = Array.from(input.files || []);
				if (fileList.length > 0) {
					for (const file of fileList) {
						if (instance.options.sendFilesAsBase64) {
							try {
								const base64String = await instance.fileToBase64(file);
								formData.append(name, base64String);
								formData.append(`${name}Filename`, file.name);
								formData.append(`${name}Type`, file.type);
							} catch (error) {
								console.error(`Error converting file to base64: ${error}`);
								formData.append(name, file);
							}
						} else {
							formData.append(name, file);
						}
					}
					_fileFields.push(name);
				}
			}

			// Append recorded video/audio answers
			if (instance._mediaBlobs) {
				for (const [name, media] of Object.entries(instance._mediaBlobs)) {
					if (!media || !media.blob) {
						continue;
					}
					if (instance.options.sendFilesAsBase64) {
						try {
							const base64String = await instance.fileToBase64(media.blob);
							formData.append(name, base64String);
							formData.append(`${name}Filename`, media.filename);
							formData.append(`${name}Type`, media.blob.type || "video/webm");
						} catch (error) {
							console.error(`Error converting media to base64: ${error}`);
							formData.append(name, media.blob, media.filename);
						}
					} else {
						formData.append(name, media.blob, media.filename);
					}
					_fileFields.push(name);
				}
			}

			if (_fileFields.length > 0) {
				formData.append("_fileFields", _fileFields.toString());
			}
		};

		// Add the current file clear checks (these are not in the state)
		instance.container
			.querySelectorAll('.fmd-form-file-clear-check-input[type="checkbox"]')
			.forEach((input) => {
				const name = input.getAttribute("name");
				formData.append(name, input.checked);
			});

		// Set the extra fields
		formData.append("_end", end ? end : "");
		formData.append("_rid", instance.getOrCreateResponseId());
		formData.append(
			"_sheetName",
			instance.state.settings["post-sheet-name"] || "",
		);
		formData.append("_submitted", new Date().toUTCString());

		// Process all files first, then collect anti-spam tokens (final submits only) and POST
		const isFinalSubmit = Boolean(end);
		const finalizePost = (result) => {
			if (isFinalSubmit) {
				resetAntiSpamWidgets(instance);
			}
			return result;
		};
		return processFiles()
			.then(() => collectAntiSpamTokens(instance, formData, isFinalSubmit))
			.then(() => {
				// Get and use reCAPTCHA token if site key provided
				if (instance.options.recaptcha.siteKey) {
					return instance.executeRecaptcha().then((token) => {
						formData.append("_captcha", token);
						return fetch(instance.state.settings["post-url"], {
							method: "POST",
							headers: instance.options.postHeaders,
							body: formData,
						})
							.then((response) =>
								response
									.json()
									.then((json) => {
										return { ok: response.ok, json: json };
									})
									.catch((error) => {
										console.error(error);
										return { ok: response.ok, json: {} };
									}),
							)
							.catch((error) => {
								console.error(error);
								return { ok: false, json: {} };
							});
					});
				}

				// No reCAPTCHA needed, just send the form data
				return fetch(instance.state.settings["post-url"], {
					method: "POST",
					headers: instance.options.postHeaders,
					body: formData,
				})
					.then((response) =>
						response
							.json()
							.then((json) => {
								return { ok: response.ok, json: json };
							})
							.catch((error) => {
								console.error(error);
								return { ok: response.ok, json: {} };
							}),
					)
					.catch((error) => {
						console.error(error);
						return { ok: false, json: {} };
					});
			})
			.then(finalizePost);
	};

	/**
	 * Go through each slide (before the current one) to get the previous one to
	 * make active (depending on the jump condition).
	 *
	 * @returns {{slide: HTMLElement, index: number}} the previous slide and its
	 * index
	 */
	getPrevSlide = () => {
		const instance = this;

		const currentIndex = instance.state.slideData.currentIndex;
		const slides = instance.container.querySelectorAll(".fmd-slide");
		let prevSlide = slides[currentIndex];
		let prevSlideIndex = currentIndex;

		// Go through each slide (before the current one)
		for (let i = currentIndex - 1; i >= 0; i--) {
			const slide = slides[i];

			// If jump condition not present, this is the previous slide
			if (!slide.hasAttribute("data-fmd-jump")) {
				prevSlide = slide;
				prevSlideIndex = i;
				break;
			}

			// Evaluate jump condition safely (no template code execution)
			const jumpCondition = Boolean(
				safeEvalExpression(slide.getAttribute("data-fmd-jump"), {
					...instance.state.data,
					...instance.state.formData,
				}),
			);
			if (jumpCondition) {
				prevSlide = slide;
				prevSlideIndex = i;
				break;
			}
		}

		return {
			slide: prevSlide,
			index: prevSlideIndex,
		};
	};

	/**
	 * Go through each slide (after the current one) to get the next one to make
	 * active (depending on the jump condition).
	 *
	 * @returns {{slide: HTMLElement, index: number}} the next slide and its
	 * index
	 */
	getNextSlide = () => {
		const instance = this;

		// Ensure computed variables & scores are fresh before evaluating jump/ending conditions
		recalculateVariables(instance);

		const currentIndex = instance.state.slideData.currentIndex;
		const slides = instance.container.querySelectorAll(".fmd-slide");
		let nextSlide = slides[currentIndex];
		let nextSlideIndex = currentIndex;

		// Go through each slide (after the current one)
		for (let i = currentIndex + 1; i < slides.length; i++) {
			const slide = slides[i];

			// If jump condition not present, this is the next slide
			if (!slide.hasAttribute("data-fmd-jump")) {
				nextSlide = slide;
				nextSlideIndex = i;
				break;
			}

			// Evaluate jump condition safely (no template code execution)
			const jumpCondition = Boolean(
				safeEvalExpression(slide.getAttribute("data-fmd-jump"), {
					...instance.state.data,
					...instance.state.formData,
				}),
			);
			if (jumpCondition) {
				nextSlide = slide;
				nextSlideIndex = i;
				break;
			}
		}

		return {
			slide: nextSlide,
			index: nextSlideIndex,
		};
	};

	/**
	 * Get the CSS slide transition duration (in milliseconds).
	 *
	 * @returns {number}
	 */
	getSlideTransitionDuration = () => {
		const instance = this;

		const rootElem = instance.container.querySelector(".fmd-root");

		// If the duration is saved on the root element, return saved duration
		if (rootElem.hasAttribute("data-fmd-slide-transition-duration")) {
			return Number(
				rootElem.getAttribute("data-fmd-slide-transition-duration"),
			);
		}
		// Otherwise, calculate duration from CSS, save on root element, and return
		else {
			let duration =
				window
					.getComputedStyle(rootElem)
					.getPropertyValue("--fmd-slide-transition-duration") || "200ms";
			duration = Number(duration.slice(0, -2));
			rootElem.setAttribute("data-fmd-slide-transition-duration", duration);
			return duration;
		}
	};

	/**
	 * When a new slide becomes active, do the following: update state, handle
	 * page progress (if applicable), handle the display and state of the footer
	 * slide control buttons, scroll to top and autofocus (if applicable).
	 *
	 * @param {HTMLElement} slide
	 * @param {number} index
	 * @param {boolean} fromInit
	 */
	hasNewActiveSlide = (slide, index, fromInit) => {
		const instance = this;

		// Update state
		instance.state.slideData.currentIndex = index;

		// Sync active slide media layout onto .fmd-root (for split/float/wallpaper media layouts)
		const rootElem = instance.container.querySelector(".fmd-root");
		if (rootElem) {
			const mediaLayout = slide.getAttribute("data-fmd-media-layout");
			if (mediaLayout) {
				rootElem.setAttribute("data-fmd-active-media-layout", mediaLayout);
			} else {
				rootElem.removeAttribute("data-fmd-active-media-layout");
			}
		}

		// Recalculate variables on slide entry & capture partial progress when enabled
		recalculateVariables(instance);
		if (!fromInit && typeof instance._sendAutoPartial === "function") {
			instance._sendAutoPartial();
		}

		// Notify extended fields (e.g., AI Follow-up dynamic prompt)
		onExtendedSlideActive(instance, slide);

		// Analytics tracking: start & question_view events (skip welcome slides without fields and language-switch re-inits)
		if (instance._analyticsState) {
			const st = instance._analyticsState;
			const now = Date.now();
			const firstField = slide.querySelector(".fmd-form-field");
			const firstNamed = firstField && firstField.querySelector("[name]");
			const qName = firstField
				? firstField.getAttribute("data-fmd-name") ||
					(firstNamed && firstNamed.getAttribute("name")) ||
					""
				: "";
			const isLangSwitch = Boolean(instance._isLanguageSwitchInit);
			if (!isLangSwitch) {
				if (!st.started && (!fromInit || Boolean(firstField))) {
					st.started = true;
					emitAnalyticsEvent(instance, "start", {
						slideIndex: index,
						hiddenFields: { ...(instance.state.hiddenFields || {}) },
					});
				}
				if (!slide.classList.contains("fmd-end-slide") && qName) {
					emitAnalyticsEvent(instance, "question_view", {
						slideIndex: index,
						questionName: qName,
						timeOnPrevMs: fromInit ? 0 : now - st.slideEnteredAt,
					});
				}
			}
			st.slideEnteredAt = now;
			st.lastSlideIndex = index;
			if (qName) {
				st.lastQuestion = qName;
			}
		}

		// Handle page progress (if applicable)
		const pageProgress = instance.container.querySelector(".fmd-page-progress");
		let slidePageProgress;
		if (slide.hasAttribute("data-fmd-page-progress")) {
			slidePageProgress = slide.getAttribute("data-fmd-page-progress");
		} else if (slide.classList.contains("fmd-first-slide")) {
			slidePageProgress = "0%";
		} else if (slide.classList.contains("fmd-end-slide")) {
			slidePageProgress = "100%";
		} else {
			const allSlides = instance.container.querySelectorAll(".fmd-slide");
			if (allSlides && allSlides.length > 1) {
				slidePageProgress = `${Math.round((index / (allSlides.length - 1)) * 100)}%`;
			}
		}
		if (
			pageProgress &&
			slidePageProgress !== undefined &&
			instance.state.settings["page-progress"] !== "decorative"
		) {
			const localization = instance.state.settings.localization;
			pageProgress.setAttribute("role", "progressbar");
			pageProgress.setAttribute(
				"aria-label",
				getTranslation(localization, "page-progress"),
			);
			pageProgress.setAttribute("aria-valuemin", "0");
			pageProgress.setAttribute("aria-valuemax", "100");
			let ariaPct = slidePageProgress.replace("%", "");
			const calcFracMatch = slidePageProgress.match(
				/calc\(\s*100%\s*\*\s*\(\s*(\d+)\s*\/\s*(\d+)\s*\)\s*\)/,
			);
			if (calcFracMatch && Number(calcFracMatch[2]) > 0) {
				ariaPct = String(
					Math.round(
						(Number(calcFracMatch[1]) / Number(calcFracMatch[2])) * 100,
					),
				);
			}
			pageProgress.setAttribute("aria-valuenow", ariaPct);
			pageProgress
				.querySelector(".fmd-progress-bar")
				.setAttribute("style", `width: ${slidePageProgress}`);
		}

		// The timeout makes sure that the slide animation has completed
		setTimeout(function () {
			// Scroll
			if (instance.options.isFullPage) {
				if (typeof window.scroll === "function") {
					window.scroll({ top: 0 });
				}
			} else {
				if (typeof instance.container.scroll === "function") {
					instance.container.scroll({ top: 0 });
				}
				const mainScrollEl = instance.container.querySelector(".fmd-main");
				if (mainScrollEl && typeof mainScrollEl.scrollTop === "number") {
					mainScrollEl.scrollTop = 0;
				}

				// Scroll into view if no part of the container is within the viewport
				const rect = instance.container.getBoundingClientRect();
				if (!fromInit && !(rect.top < window.innerHeight && rect.bottom > 0)) {
					instance.container.scrollIntoView();
				}
			}

			// Handle the display and state of the footer slide control buttons
			const footerBtnGroup = instance.container.querySelector(
				".fmd-footer .fmd-btn-group",
			);
			if (footerBtnGroup) {
				const footerPreviousBtn =
					footerBtnGroup.querySelector(".fmd-previous-btn");
				const footerNextBtn = footerBtnGroup.querySelector(".fmd-next-btn");

				// Reset first
				footerBtnGroup.classList.remove("fmd-d-none");
				footerPreviousBtn.disabled = false;
				footerNextBtn.disabled = false;

				// Disable previous button for first slide
				// Hide both for end slide
				if (slide.classList.contains("fmd-first-slide")) {
					footerPreviousBtn.disabled = true;
				} else if (slide.classList.contains("fmd-end-slide")) {
					footerBtnGroup.classList.add("fmd-d-none");
				}

				// Also disable previous button if slide contains the specific attribute
				if (slide.hasAttribute("data-fmd-disable-prev-btn")) {
					footerPreviousBtn.disabled = true;
				}
			}

			// Autofocus (if applicable) — only text/number/date inputs so choice cards stay clean
			if (!fromInit || (fromInit && instance.options.isFullPage)) {
				const resolveFocusTarget = (el) => {
					if (!el) {
						return null;
					}
					const dropdown = el.closest(".fmd-ui-dropdown");
					if (dropdown) {
						return dropdown.querySelector(".fmd-ui-dropdown-trigger");
					}
					const tfDate = el.closest(".fmd-ui-date");
					if (tfDate) {
						return tfDate.querySelector(".fmd-ui-date-month");
					}
					return el;
				};
				if (instance.state.settings.autofocus === "all-slides") {
					const elemToAutofocus = resolveFocusTarget(
						slide.querySelector(
							"input.fmd-form-str-input, textarea.fmd-form-str-input, input.fmd-form-num-input, input.fmd-form-datetime-input",
						),
					);
					if (elemToAutofocus) {
						elemToAutofocus.focus();
					}
				} else {
					const elemToAutofocus = resolveFocusTarget(
						slide.querySelector("[data-fmd-autofocus]"),
					);
					if (elemToAutofocus) {
						elemToAutofocus.focus();
					}
				}
			}

			// Set heights of <textarea> elements (in case of default values)
			slide
				.querySelectorAll("textarea.fmd-form-str-input")
				.forEach((textarea) => {
					instance.setTextareaHeight(textarea);
				});
		}, instance.getSlideTransitionDuration());
	};

	/**
	 * Close any open custom dropdown menus.
	 */
	closeAllDropdowns = () => {
		const instance = this;
		if (!instance.container || !instance.container.querySelectorAll) {
			return;
		}
		instance.container
			.querySelectorAll(".fmd-ui-dropdown.fmd-is-open")
			.forEach((dropdown) => {
				dropdown.classList.remove("fmd-is-open");
				const trigger = dropdown.querySelector(".fmd-ui-dropdown-trigger");
				if (trigger) {
					trigger.setAttribute("aria-expanded", "false");
				}
			});
	};

	/**
	 * Simultaneous cross-slide transition to the next slide.
	 *
	 * @param {HTMLElement} activeSlide
	 * @param {HTMLElement} nextSlide
	 */
	fadeInNextSlide = (activeSlide, nextSlide) => {
		const instance = this;

		const duration = instance.getSlideTransitionDuration();
		const rootElem = instance.container.querySelector(".fmd-root");
		rootElem.classList.add("fmd-during-slide-transition");
		instance.closeAllDropdowns();

		activeSlide.classList.remove("fmd-slide-active");
		activeSlide.classList.add("fmd-slide-exiting", "fmd-fade-out-to-top");
		nextSlide.classList.add("fmd-slide-active", "fmd-fade-in-from-bottom");

		setTimeout(function () {
			activeSlide.classList.remove("fmd-slide-exiting", "fmd-fade-out-to-top");
			nextSlide.classList.remove("fmd-fade-in-from-bottom");
			rootElem.classList.remove("fmd-during-slide-transition");
		}, duration);
	};

	/**
	 * Simultaneous cross-slide transition to the previous slide.
	 *
	 * @param {HTMLElement} activeSlide
	 * @param {HTMLElement} prevSlide
	 */
	fadeInPrevSlide = (activeSlide, prevSlide) => {
		const instance = this;

		const duration = instance.getSlideTransitionDuration();
		const rootElem = instance.container.querySelector(".fmd-root");
		rootElem.classList.add("fmd-during-slide-transition");
		instance.closeAllDropdowns();

		activeSlide.classList.remove("fmd-slide-active");
		activeSlide.classList.add("fmd-slide-exiting", "fmd-fade-out-to-bottom");
		prevSlide.classList.add("fmd-slide-active", "fmd-fade-in-from-top");

		setTimeout(function () {
			activeSlide.classList.remove(
				"fmd-slide-exiting",
				"fmd-fade-out-to-bottom",
			);
			prevSlide.classList.remove("fmd-fade-in-from-top");
			rootElem.classList.remove("fmd-during-slide-transition");
		}, duration);
	};

	/**
	 * Disable all clicks. This is added when the slide transition starts, and
	 * removed after the slide transition has ended (or if there is an error).
	 *
	 * @param {MouseEvent} e
	 */
	disableAllClicks = (e) => {
		e.stopPropagation();
		e.preventDefault();
		return false;
	};

	/**
	 * Get error messages from the JSON response received during form submission.
	 * By default, it is assumed that the errors in the response will use the
	 * OpenAPI format. However, this function can be overridden to make sure
	 * other formats are supported.
	 *
	 * @param {Object} json
	 * @returns {Array.<string>}
	 */
	getSubmissionErrors = (json) => {
		const instance = this;

		const messages = [];
		if (json.errors && Array.isArray(json.errors)) {
			for (const error of json.errors) {
				if (
					error[instance.options.errorFieldKey] &&
					error[instance.options.errorMessageKey]
				) {
					messages.push(
						`${error[instance.options.errorFieldKey]}: ${error[instance.options.errorMessageKey]}`,
					);
				} else if (error[instance.options.errorMessageKey]) {
					messages.push(error[instance.options.errorMessageKey]);
				}
			}
		}
		return messages;
	};

	/**
	 * Called when the user reaches the end slide. This function can be
	 * overridden to do something when the user reaches completion.
	 *
	 * @param {Object} json
	 */
	onCompletion = (json) => {};

	/**
	 * Go to the next slide.
	 *
	 * @param {HTMLElement} activeSlide
	 */
	nextSlide = (activeSlide) => {
		const instance = this;

		// Disable all clicks on root element
		const rootElem = instance.container.querySelector(".fmd-root");
		rootElem.addEventListener("click", instance.disableAllClicks, true);

		// Set CTA button and footer previous and next buttons to processing
		const ctaBtn =
			activeSlide.querySelector(".fmd-submit-btn") ||
			activeSlide.querySelector(".fmd-next-btn");
		instance.setBtnProcessing(ctaBtn);
		const footerPreviousBtn = instance.container.querySelector(
			".fmd-footer .fmd-previous-btn",
		);
		if (footerPreviousBtn) {
			instance.setBtnProcessing(footerPreviousBtn);
		}
		const footerNextBtn = instance.container.querySelector(
			".fmd-footer .fmd-next-btn",
		);
		if (footerNextBtn) {
			instance.setBtnProcessing(footerNextBtn);
		}

		// Validate form (if active slide is <form> element)
		if (activeSlide.tagName === "FORM") {
			// Form is not valid
			if (!instance.formValid(activeSlide)) {
				// Remove all buttons from their processing states
				instance.container
					.querySelectorAll(".fmd-btn-processing")
					.forEach((btn) => {
						instance.removeBtnProcessing(btn);
					});

				// Enable all clicks on root element
				rootElem.removeEventListener("click", instance.disableAllClicks, true);

				return;
			}
		} else {
			// Remove all slide errors (reset)
			instance.removeSlideErrors(activeSlide);
		}

		// Get the next slide
		// If it is the same as the active slide, add (and show) error
		const nextSlideAndIndex = instance.getNextSlide();
		if (activeSlide === nextSlideAndIndex.slide) {
			// Add error
			instance.addSlideError(activeSlide, ctaBtn, []);

			// Remove all buttons from their processing states
			instance.container
				.querySelectorAll(".fmd-btn-processing")
				.forEach((btn) => {
					instance.removeBtnProcessing(btn);
				});

			// Enable all clicks on root element
			rootElem.removeEventListener("click", instance.disableAllClicks, true);

			return;
		}

		// POST form data
		const postCondition =
			instance.state.settings.page === "form-slides" &&
			(activeSlide.hasAttribute("data-fmd-post") ||
				nextSlideAndIndex.slide.classList.contains("fmd-end-slide"))
				? true
				: false;
		instance
			.postFormData(
				postCondition,
				nextSlideAndIndex.slide.classList.contains("fmd-end-slide"),
			)
			.then((promiseResult) => {
				// Success
				if (promiseResult.ok) {
					// If next slide is the end slide: remove response id, remove form
					// data from local storage, emit analytics submit, and redirect (if applicable)
					if (nextSlideAndIndex.slide.classList.contains("fmd-end-slide")) {
						instance.removeResponseId();
						instance.removeSavedFormData();
						if (instance.options.preventDuplicateSubmissions) {
							try {
								localStorage.setItem(
									instance.getLocalStorageKey("submitted"),
									"1",
								);
							} catch {
								// Ignore
							}
						}
						if (instance._analyticsState) {
							instance._analyticsState.submitted = true;
						}
						emitAnalyticsEvent(instance, "submit", {
							formData: { ...instance.state.formData },
							totalTimeMs: instance._analyticsState
								? Date.now() - instance._analyticsState.startedAt
								: 0,
							endingIndex: nextSlideAndIndex.index,
						});
						const rawRedirect =
							nextSlideAndIndex.slide.getAttribute("data-fmd-redirect");
						if (rawRedirect) {
							const finalRedirect = interpolateRedirectUrl(rawRedirect, {
								...instance.state.data,
								...instance.state.formData,
							});
							if (finalRedirect) {
								window.location.href = finalRedirect;
								return;
							}
						}
					}

					// Fade in next slide
					instance.fadeInNextSlide(activeSlide, nextSlideAndIndex.slide);

					// Handle the new active slide
					instance.hasNewActiveSlide(
						nextSlideAndIndex.slide,
						nextSlideAndIndex.index,
						false,
					);
				}
				// Error
				else {
					// Add error
					let errorMessages = [];
					try {
						errorMessages = instance.getSubmissionErrors(promiseResult.json);
					} catch (error) {
						console.error(error);
					}
					instance.addSlideError(activeSlide, ctaBtn, errorMessages);
				}

				// Remove all buttons from their processing states
				instance.container
					.querySelectorAll(".fmd-btn-processing")
					.forEach((btn) => {
						instance.removeBtnProcessing(btn);
					});

				// Enable all clicks on root element
				// Call the on completion function if end slide
				// Timeout makes sure that the slide animation has completed
				setTimeout(function () {
					rootElem.removeEventListener(
						"click",
						instance.disableAllClicks,
						true,
					);
					if (nextSlideAndIndex.slide.classList.contains("fmd-end-slide")) {
						instance.onCompletion(promiseResult.json);
					}
				}, instance.getSlideTransitionDuration());
			});
	};

	/**
	 * Go to the previous slide.
	 *
	 * @param {HTMLElement} activeSlide
	 */
	prevSlide = (activeSlide) => {
		const instance = this;

		// Disable all clicks on root element
		const rootElem = instance.container.querySelector(".fmd-root");
		rootElem.addEventListener("click", instance.disableAllClicks, true);

		// Set CTA button and footer previous and next buttons to processing
		const ctaBtn =
			activeSlide.querySelector(".fmd-submit-btn") ||
			activeSlide.querySelector(".fmd-next-btn");
		instance.setBtnProcessing(ctaBtn);
		const footerPreviousBtn = instance.container.querySelector(
			".fmd-footer .fmd-previous-btn",
		);
		if (footerPreviousBtn) {
			instance.setBtnProcessing(footerPreviousBtn);
		}
		const footerNextBtn = instance.container.querySelector(
			".fmd-footer .fmd-next-btn",
		);
		if (footerNextBtn) {
			instance.setBtnProcessing(footerNextBtn);
		}

		// Get the previous slide
		// If it is the same as the active slide, log error
		const prevSlideAndIndex = instance.getPrevSlide();
		if (activeSlide === prevSlideAndIndex.slide) {
			// Log error
			console.error("Something went wrong. Please try again.");

			// Remove all buttons from their processing states
			instance.container
				.querySelectorAll(".fmd-btn-processing")
				.forEach((btn) => {
					instance.removeBtnProcessing(btn);
				});

			// Enable all clicks on root element
			rootElem.removeEventListener("click", instance.disableAllClicks, true);

			return;
		}

		// Fade in previous slide
		instance.fadeInPrevSlide(activeSlide, prevSlideAndIndex.slide);

		// Handle the new active slide
		instance.hasNewActiveSlide(
			prevSlideAndIndex.slide,
			prevSlideAndIndex.index,
			false,
		);

		// Remove all buttons from their processing states
		instance.container
			.querySelectorAll(".fmd-btn-processing")
			.forEach((btn) => {
				instance.removeBtnProcessing(btn);
			});

		// Enable all clicks on root element
		// Timeout makes sure that the slide animation has completed
		setTimeout(function () {
			rootElem.removeEventListener("click", instance.disableAllClicks, true);
		}, instance.getSlideTransitionDuration());
	};

	/**
	 * Copy code to clipboard. The code block (<pre> element) closest to the
	 * copy button is the target.
	 *
	 * @param {MouseEvent} e
	 */
	copyCode = (e) => {
		const instance = this;

		e.preventDefault();
		const copyBtn = e.target;
		const codeBlock = copyBtn.closest(".fmd-code-wrapper").querySelector("pre");

		// Copy code to clipboard
		const range = document.createRange();
		range.selectNode(codeBlock);
		window.getSelection().removeAllRanges();
		window.getSelection().addRange(range);
		document.execCommand("copy");
		window.getSelection().removeAllRanges();

		// Show confirmation
		copyBtn.innerHTML = getTranslation(
			instance.state.settings.localization,
			"copy-btn-success",
		);

		// Hide confirmation after 2 seconds
		setTimeout(function () {
			copyBtn.innerHTML = getTranslation(
				instance.state.settings.localization,
				"copy-btn",
			);
		}, 2000);
	};

	/**
	 * Add all the event listeners.
	 *
	 * @param {HTMLElement} container
	 * @param {boolean} fromInit
	 */
	addEventListeners = (container, fromInit) => {
		const instance = this;

		if (fromInit) {
			// Blur header when scrolling over content
			// This is done only for full page (header is always blurred inline)
			const header = instance.container.querySelector(".fmd-header");
			if (header && instance.options.isFullPage) {
				const pageProgress =
					instance.container.querySelector(".fmd-page-progress");
				const pageProgressHeight = pageProgress ? pageProgress.offsetHeight : 0;
				const heightToBlur = (pageProgressHeight + header.offsetHeight) / 3;
				window.addEventListener(
					"scroll",
					function () {
						if (window.scrollY > heightToBlur) {
							header.classList.add("fmd-header-bg-blur");
						} else {
							header.classList.remove("fmd-header-bg-blur");
						}
					},
					false,
				);
			}

			// Toggle color scheme button
			instance.container
				.querySelectorAll(".fmd-toggle-color-scheme-btn")
				.forEach((btn) => {
					btn.addEventListener("click", instance.toggleColorScheme);
				});

			// <form> submit
			instance.container.querySelectorAll("form.fmd-slide").forEach((form) => {
				form.addEventListener("submit", function (e) {
					instance.nextSlide(e.target);
				});
			});

			// Slide next buttons
			instance.container
				.querySelectorAll(".fmd-slide .fmd-next-btn")
				.forEach((btn) => {
					btn.addEventListener("click", function (e) {
						if (!btn.classList.contains("fmd-btn-processing")) {
							const parentSlide = btn.closest(".fmd-slide");
							instance.nextSlide(parentSlide);
						}
					});
				});

			// Footer previous button
			instance.container
				.querySelectorAll(".fmd-footer .fmd-previous-btn")
				.forEach((btn) => {
					btn.addEventListener("click", function (e) {
						if (!btn.classList.contains("fmd-btn-processing")) {
							const activeSlide =
								instance.container.querySelector(".fmd-slide-active");
							instance.prevSlide(activeSlide);
						}
					});
				});

			// Footer next button
			instance.container
				.querySelectorAll(".fmd-footer .fmd-next-btn")
				.forEach((btn) => {
					btn.addEventListener("click", function (e) {
						if (!btn.classList.contains("fmd-btn-processing")) {
							const activeSlide =
								instance.container.querySelector(".fmd-slide-active");
							if (activeSlide.tagName === "FORM") {
								activeSlide.querySelector(".fmd-submit-btn").click();
							} else {
								instance.nextSlide(activeSlide);
							}
						}
					});
				});

			// Restart buttons (re-check gating so duplicate-submission guard applies on inline restart too)
			instance.container.querySelectorAll(".fmd-restart-btn").forEach((btn) => {
				btn.addEventListener("click", function () {
					if (instance.options.isFullPage) {
						window.location.reload();
					} else {
						instance._gateUnlocked = false;
						instance._analyticsState = null;
						if (
							applyFormGating(instance, () => {
								instance._init(false);
							})
						) {
							return;
						}
						instance._init(false);
					}
				});
			});

			// Keyboard and wheel slide navigation
			instance.addInteractionListeners();
		}

		// Copy buttons
		container.querySelectorAll(".fmd-copy-btn").forEach((btn) => {
			btn.addEventListener("click", instance.copyCode);
		});

		// <input> elements
		container
			.querySelectorAll(
				"input.fmd-form-str-input, input.fmd-form-num-input, input.fmd-form-str-check-input, input.fmd-form-num-check-input, input.fmd-form-datetime-input, input.fmd-form-file-input",
			)
			.forEach((input) => {
				if (
					input.getAttribute("type") === "text" ||
					input.getAttribute("type") === "email" ||
					input.getAttribute("type") === "url" ||
					input.getAttribute("type") === "tel"
				) {
					input.addEventListener("input", instance.textFieldOnInput);
				} else if (input.getAttribute("type") === "number") {
					input.addEventListener("input", instance.numberFieldOnInput);
				} else if (
					input.getAttribute("type") === "radio" ||
					input.getAttribute("type") === "checkbox"
				) {
					if (input.classList.contains("fmd-form-str-check-input")) {
						input.addEventListener("input", instance.choiceFieldOnInput);
					} else if (input.classList.contains("fmd-form-num-check-input")) {
						input.addEventListener("input", instance.numChoiceFieldOnInput);
					}
				} else if (
					input.getAttribute("type") === "datetime-local" ||
					input.getAttribute("type") === "date" ||
					input.getAttribute("type") === "time"
				) {
					input.addEventListener("input", instance.datetimeFieldOnInput);
				} else if (input.getAttribute("type") === "file") {
					input.addEventListener("change", instance.fileFieldOnInput);
				}
			});

		// <textarea> elements
		container
			.querySelectorAll("textarea.fmd-form-str-input")
			.forEach((textarea) => {
				textarea.addEventListener("input", instance.textFieldOnInput);
				textarea.addEventListener("input", instance.setTextareaHeightOnInput);
			});

		// <select> elements
		container
			.querySelectorAll("select.fmd-form-str-select")
			.forEach((select) => {
				select.addEventListener("input", instance.selectFieldOnInput);
			});

		// File input reset buttons
		container.querySelectorAll(".fmd-form-file-reset-btn").forEach((btn) => {
			btn.addEventListener("click", instance.fileInputResetBtnOnClick);
		});
	};

	/**
	 * Sync a choice field's checked inputs into state.formData, localStorage, and live bindings.
	 *
	 * @param {HTMLElement} field
	 */
	syncChoiceFieldState = (field) => {
		const instance = this;
		const name = field.getAttribute("data-fmd-name");
		if (!name) {
			return;
		}
		const isMultiple = field.getAttribute("data-fmd-type") === "checkbox";
		const checked = Array.from(
			field.querySelectorAll(".fmd-form-check-input:checked"),
		).map((i) => i.value);
		const val = isMultiple ? checked : checked[0] || "";
		instance.state.formData[name] = val;
		instance.state.fieldTypes[name] = isMultiple ? "checkbox" : "radio";
		if (instance.options.saveState) {
			instance.saveFieldValue(name, val);
		}
		instance.removeFieldErrors(field);
		instance.reRenderBindElems(name);
	};

	/**
	 * Enhance rendered DOM with interactive UI details:
	 * question numbers, letter key badges (A, B, C...), Enter hints,
	 * thin footer chevrons, novalidate inline errors, and searchable dropdowns.
	 */
	enhanceInteractiveUI = () => {
		const instance = this;
		const rootElem = instance.container.querySelector(".fmd-root");
		if (!rootElem) {
			return;
		}

		// 1. Enable inline error badges instead of browser popups
		instance.container.querySelectorAll("form.fmd-slide").forEach((form) => {
			form.setAttribute("novalidate", "");
		});

		// 2. Number question slides with left-anchored pill counter
		//    Slides sharing a `data-fmd-group` ID share one main number with sub-letters (e.g. 2a, 2b, 2c).
		let questionNumber = 0;
		let activeGroupId = "";
		let activeGroupSubIdx = 0;
		let activeGroupTitle = "";
		instance.container
			.querySelectorAll(".fmd-slide:not(.fmd-end-slide)")
			.forEach((slide) => {
				if (slide.querySelector(".fmd-question-counter")) {
					return;
				}
				const hasFormField = Boolean(slide.querySelector(".fmd-form-field"));
				if (!hasFormField) {
					return;
				}
				const groupId = slide.getAttribute("data-fmd-group") || "";
				const slideGroupTitle =
					slide.getAttribute("data-fmd-group-title") || "";
				let badgeLabel = "";
				let displayGroupTitle = "";
				if (groupId) {
					if (groupId === activeGroupId) {
						activeGroupSubIdx += 1;
					} else {
						questionNumber += 1;
						activeGroupId = groupId;
						activeGroupSubIdx = 0;
						activeGroupTitle = slideGroupTitle || groupId;
					}
					if (slideGroupTitle) {
						activeGroupTitle = slideGroupTitle;
					}
					const subLetter = String.fromCharCode(97 + (activeGroupSubIdx % 26));
					badgeLabel = `${questionNumber}${subLetter}`;
					displayGroupTitle = activeGroupTitle;
				} else {
					activeGroupId = "";
					activeGroupSubIdx = 0;
					activeGroupTitle = "";
					questionNumber += 1;
					badgeLabel = String(questionNumber);
				}
				const grid = slide.querySelector(".fmd-grid");
				if (!grid) {
					return;
				}
				if (displayGroupTitle && !grid.querySelector(".fmd-group-badge")) {
					const gBadge = document.createElement("div");
					gBadge.className = "fmd-group-badge";
					gBadge.textContent = displayGroupTitle;
					grid.prepend(gBadge);
				}
				const firstHeading = grid.querySelector(
					":scope > h1, :scope > h2, :scope > h3",
				);
				const firstQuestion = slide.querySelector(".fmd-form-question");
				const anchor = firstHeading || firstQuestion;
				if (anchor) {
					anchor.classList.add("fmd-question-anchor");
					const badge = document.createElement("span");
					badge.className = "fmd-question-counter";
					badge.setAttribute("aria-hidden", "true");
					badge.textContent = badgeLabel;
					anchor.prepend(badge);
				}
			});

		// 3. Add letter key badges (A, B, C...) to choice & picture-choice options
		instance.container.querySelectorAll(".fmd-check-grid").forEach((grid) => {
			const checks = grid.querySelectorAll(".fmd-form-check");
			checks.forEach((check, idx) => {
				const input = check.querySelector(".fmd-form-check-input");
				const label = check.querySelector(".fmd-form-check-label");
				if (!input || !label) {
					return;
				}
				if (idx < 26) {
					const letter = String.fromCharCode(65 + idx);
					input.setAttribute("data-fmd-key", letter.toLowerCase());
					if (
						!check.classList.contains("fmd-form-img-check") &&
						!label.querySelector(".fmd-choice-key")
					) {
						const badge = document.createElement("span");
						badge.className = "fmd-choice-key";
						badge.setAttribute("aria-hidden", "true");
						badge.textContent = letter;
						label.prepend(badge);
					}
				}
			});
		});

		// 4. Add subtle "press Enter ↵" hints next to slide CTA buttons
		instance.container
			.querySelectorAll(".fmd-slide:not(.fmd-end-slide) .fmd-next-controls")
			.forEach((controls) => {
				if (
					controls.querySelector(".fmd-enter-hint") ||
					controls.classList.contains("fmd-justify-content-stretch") ||
					rootElem.getAttribute("data-fmd-button-alignment") === "stretch"
				) {
					return;
				}
				const hint = document.createElement("span");
				hint.className = "fmd-enter-hint";
				hint.setAttribute("aria-hidden", "true");
				hint.innerHTML = "press <strong>Enter ↵</strong>";
				controls.appendChild(hint);
			});

		// 5. Upgrade footer up/down arrows to crisp stroke chevrons
		const prevIcon = instance.container.querySelector(
			".fmd-footer .fmd-previous-btn .fmd-icon",
		);
		if (prevIcon) {
			prevIcon.outerHTML =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="fmd-icon" aria-hidden="true" focusable="false"><polyline points="18 15 12 9 6 15"/></svg>';
		}
		const nextIcon = instance.container.querySelector(
			".fmd-footer .fmd-next-btn .fmd-icon",
		);
		if (nextIcon) {
			nextIcon.outerHTML =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="fmd-icon" aria-hidden="true" focusable="false"><polyline points="6 9 12 15 18 9"/></svg>';
		}

		// 6. Enhance non-country <select> boxes into searchable dropdowns
		instance.container
			.querySelectorAll(
				"select.fmd-form-select:not(.fmd-form-countrycode-select)",
			)
			.forEach((select) => {
				if (select.closest(".fmd-ui-dropdown")) {
					return;
				}
				instance.enhanceSelectDropdown(select);
			});

		// 6b. Enhance <input type="date"> into segmented MM / DD / YYYY inputs
		instance.container
			.querySelectorAll('input.fmd-form-datetime-input[type="date"]')
			.forEach((dateInput) => {
				if (dateInput.closest(".fmd-ui-date")) {
					return;
				}
				instance.enhanceDateInput(dateInput);
			});

		// 6c. Apply focal point and brightness vars on per-slide media images & videos
		instance.container
			.querySelectorAll(".fmd-slide[data-fmd-media-layout]")
			.forEach((slideEl) => {
				const mediaEl = slideEl.querySelector(
					".fmd-slide-media-img, .fmd-slide-media-video",
				);
				if (!mediaEl) {
					return;
				}
				const focal = slideEl.getAttribute("data-fmd-media-focal");
				const brightness = slideEl.getAttribute("data-fmd-media-brightness");
				if (focal) {
					mediaEl.style.setProperty("--fmd-media-focal", focal);
				}
				if (brightness) {
					mediaEl.style.setProperty(
						"--fmd-media-brightness",
						String(Number(brightness) / 100),
					);
				}
			});

		// 6d. Choice enhancements (shuffle, Other text input, None exclusive, min/max)
		initChoiceEnhancements(instance);

		// 6e. Phone country flag picker
		initPhoneFlagPickers(instance);

		// 6f. Welcome screen time-to-complete estimates
		initTimeEstimates(instance);

		// 6g. Recalculate initial variables & wire live recalculation on input/change (with cleanup)
		recalculateVariables(instance);
		if (!instance._varCalcBound) {
			instance._varCalcBound = true;
			const recalc = () => recalculateVariables(instance);
			instance.container.addEventListener("input", recalc);
			instance.container.addEventListener("change", recalc);
			instance.registerCleanup(() => {
				instance.container.removeEventListener("input", recalc);
				instance.container.removeEventListener("change", recalc);
				instance._varCalcBound = false;
			});
		}

		// 6h. Automatic drop-off / partial capture
		initAutoPartialCapture(instance);

		// 6i. Analytics lifecycle tracking & question-answer emitter
		initAnalyticsTracking(instance);
		if (!instance._analyticsAnswerBound) {
			instance._analyticsAnswerBound = true;
			const onAnswer = (ev) => {
				// Skip segmented date sub-inputs (canonical <input type="date"> fires once when valid)
				if (
					ev.target &&
					ev.target.classList &&
					ev.target.classList.contains("fmd-ui-date-part")
				) {
					return;
				}
				const field =
					ev.target &&
					ev.target.closest &&
					ev.target.closest(".fmd-form-field");
				if (!field) {
					return;
				}
				const namedEl = field.querySelector("[name]");
				const qName =
					field.getAttribute("data-fmd-name") ||
					(ev.target &&
						ev.target.getAttribute &&
						ev.target.getAttribute("name")) ||
					(namedEl && namedEl.getAttribute("name")) ||
					"";
				if (!qName) {
					return;
				}
				const val = instance.state.formData[qName];
				if (
					val === undefined ||
					val === null ||
					val === "" ||
					(Array.isArray(val) && val.length === 0)
				) {
					return;
				}
				emitAnalyticsEvent(instance, "question_answer", {
					slideIndex: instance.state.slideData.currentIndex,
					questionName: qName,
					value: val,
				});
			};
			instance.container.addEventListener("change", onAnswer);
			instance.registerCleanup(() => {
				instance.container.removeEventListener("change", onAnswer);
				instance._analyticsAnswerBound = false;
			});
		}

		// 6j. End-screen extras (social share, copy link, download response summary)
		initEndScreenExtras(instance);

		// 6k. Anti-spam widgets (Cloudflare Turnstile & hCaptcha)
		initAntiSpamWidgets(instance);

		// 6l. Live multi-language switcher
		const langSwitcher = instance.container.querySelector(".fmd-lang-switcher");
		if (langSwitcher && !langSwitcher.dataset.fmdBound) {
			langSwitcher.dataset.fmdBound = "1";
			langSwitcher.addEventListener("change", () => {
				instance.switchLanguage(langSwitcher.value);
			});
		}

		// 7. Initialize all extended field types
		initExtendedFields(instance);
	};

	/**
	 * Switch the form's active language live, preserving the current slide index
	 * and entered answers.
	 *
	 * @param {string} langCode
	 */
	switchLanguage = (langCode) => {
		const instance = this;
		const code = String(langCode || "en")
			.trim()
			.toLowerCase();
		instance._activeLanguage = code;
		instance._preserveSlideIndex = instance.state.slideData.currentIndex || 0;
		instance._preserveFormData = { ...instance.state.formData };
		instance._isLanguageSwitchInit = true;
		instance._init(false);
	};

	/**
	 * Wrap a native <input type="date"> in clean segmented
	 * Month / Day / Year (MM / DD / YYYY) underlined inputs with auto-advance,
	 * backspace navigation, paste parsing, and full bidirectional sync.
	 *
	 * @param {HTMLInputElement} nativeInput
	 */
	enhanceDateInput = (nativeInput) => {
		const instance = this;
		const fmtStr =
			nativeInput.getAttribute("data-fmd-date-format") ||
			(instance.state.settings && instance.state.settings["date-format"]) ||
			(instance.options && instance.options.dateFormat) ||
			"MM/DD/YYYY";
		const parsedFmt = parseDateFormat(fmtStr);
		const showCalendarBtn =
			nativeInput.getAttribute("data-fmd-date-calendar") === "true" ||
			Boolean(instance.options && instance.options.dateCalendarPicker);

		const wrapper = document.createElement("div");
		wrapper.className = "fmd-ui-date";
		wrapper.setAttribute("role", "group");
		wrapper.setAttribute("data-fmd-date-format", parsedFmt.format);

		const fieldEl = nativeInput.closest(".fmd-form-field");
		const questionLabel = fieldEl
			? fieldEl.querySelector(".fmd-form-question")
			: null;
		if (questionLabel) {
			if (!questionLabel.id) {
				questionLabel.id = `${nativeInput.id || "fmd_date"}-label`;
			}
			wrapper.setAttribute("aria-labelledby", questionLabel.id);
		}

		nativeInput.parentNode.insertBefore(wrapper, nativeInput);
		wrapper.appendChild(nativeInput);
		nativeInput.classList.add("fmd-ui-date-native-hidden");
		nativeInput.setAttribute("tabindex", "-1");
		nativeInput.setAttribute("aria-hidden", "true");

		const makePart = (cls, labelText, placeholder, maxLen, ariaLabel) => {
			const group = document.createElement("div");
			group.className = "fmd-ui-date-group";

			const lbl = document.createElement("span");
			lbl.className = "fmd-ui-date-label";
			lbl.textContent = labelText;

			const inp = document.createElement("input");
			inp.type = "text";
			inp.inputMode = "numeric";
			inp.autocomplete = "off";
			inp.maxLength = maxLen;
			inp.placeholder = placeholder;
			inp.className = `fmd-form-control fmd-ui-date-part ${cls}`;
			inp.setAttribute("aria-label", ariaLabel);
			if (nativeInput.disabled) {
				inp.disabled = true;
			}

			group.appendChild(lbl);
			group.appendChild(inp);
			return { group, inp };
		};

		const makeSep = () => {
			const sep = document.createElement("span");
			sep.className = "fmd-ui-date-sep";
			sep.setAttribute("aria-hidden", "true");
			sep.textContent = parsedFmt.sep;
			return sep;
		};

		const month = makePart("fmd-ui-date-month", "Month", "MM", 2, "Month");
		const day = makePart("fmd-ui-date-day", "Day", "DD", 2, "Day");
		const year = makePart("fmd-ui-date-year", "Year", "YYYY", 4, "Year");

		const partMap = {
			M: { part: month, autoPad: 2 },
			D: { part: day, autoPad: 4 },
			Y: { part: year, autoPad: null },
		};
		const orderedParts = parsedFmt.order.map((k) => partMap[k]);

		orderedParts.forEach((entry, idx) => {
			if (idx > 0) {
				wrapper.appendChild(makeSep());
			}
			wrapper.appendChild(entry.part.group);
		});

		if (showCalendarBtn && !nativeInput.disabled) {
			const calBtn = document.createElement("button");
			calBtn.type = "button";
			calBtn.className = "fmd-ui-date-cal-btn";
			calBtn.setAttribute("aria-label", "Open calendar picker");
			calBtn.innerHTML =
				'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
			calBtn.addEventListener("click", () => {
				if (typeof nativeInput.showPicker === "function") {
					try {
						nativeInput.showPicker();
						return;
					} catch {
						// Fallback below
					}
				}
				nativeInput.click();
			});
			wrapper.appendChild(calBtn);
		}

		let syncingFromNative = false;
		let syncingToNative = false;

		const hydrateFromNative = () => {
			if (syncingToNative) {
				return;
			}
			const v = nativeInput.value;
			if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
				const [y, m, d] = v.split("-");
				syncingFromNative = true;
				month.inp.value = m;
				day.inp.value = d;
				year.inp.value = y;
				syncingFromNative = false;
			}
		};

		const syncToNative = () => {
			if (syncingFromNative) {
				return;
			}
			const mStr = month.inp.value.replace(/\D/g, "");
			const dStr = day.inp.value.replace(/\D/g, "");
			const yStr = year.inp.value.replace(/\D/g, "");
			const hasAnyDigits = Boolean(mStr || dStr || yStr);

			let iso = "";
			if (mStr.length >= 1 && dStr.length >= 1 && yStr.length === 4) {
				const mNum = Number(mStr);
				const dNum = Number(dStr);
				const yNum = Number(yStr);
				if (
					mNum >= 1 &&
					mNum <= 12 &&
					dNum >= 1 &&
					dNum <= 31 &&
					yNum >= 1000
				) {
					const check = new Date(Date.UTC(yNum, mNum - 1, dNum));
					if (
						check.getUTCFullYear() === yNum &&
						check.getUTCMonth() === mNum - 1 &&
						check.getUTCDate() === dNum
					) {
						iso = `${String(yNum).padStart(4, "0")}-${String(mNum).padStart(2, "0")}-${String(dNum).padStart(2, "0")}`;
					}
				}
			}

			wrapper.dataset.fmdDateInvalid = hasAnyDigits && !iso ? "true" : "false";

			if (nativeInput.value !== iso) {
				syncingToNative = true;
				try {
					nativeInput.value = iso;
					nativeInput.dispatchEvent(new Event("input", { bubbles: true }));
					nativeInput.dispatchEvent(new Event("change", { bubbles: true }));
				} finally {
					syncingToNative = false;
				}
			}
		};

		const tryParsePaste = (text) => {
			const clean = text.trim();
			let m, d, y;
			let match = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
			if (match) {
				[, y, m, d] = match;
			} else {
				match = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
				if (match) {
					if (parsedFmt.order[0] === "D") {
						[, d, m, y] = match;
					} else {
						[, m, d, y] = match;
					}
				}
			}
			if (m && d && y) {
				month.inp.value = String(m).padStart(2, "0").slice(0, 2);
				day.inp.value = String(d).padStart(2, "0").slice(0, 2);
				year.inp.value = String(y).slice(0, 4);
				syncToNative();
				orderedParts[2].part.inp.focus();
				return true;
			}
			return false;
		};

		const wirePart = (cur, prev, next, autoPadThreshold) => {
			cur.addEventListener("focus", () => {
				if (cur.value) {
					cur.select();
				}
			});

			cur.addEventListener("input", () => {
				let digits = cur.value.replace(/\D/g, "").slice(0, cur.maxLength);
				if (
					autoPadThreshold &&
					digits.length === 1 &&
					Number(digits) >= autoPadThreshold
				) {
					digits = `0${digits}`;
				}
				cur.value = digits;
				syncToNative();
				if (next && digits.length >= cur.maxLength) {
					next.focus();
					next.select();
				}
			});

			cur.addEventListener("blur", () => {
				const digits = cur.value.replace(/\D/g, "");
				if (cur.maxLength === 2 && digits.length === 1 && Number(digits) >= 1) {
					cur.value = digits.padStart(2, "0");
					syncToNative();
				}
			});

			cur.addEventListener("keydown", (e) => {
				if ((e.key === "/" || e.key === "-" || e.key === ".") && next) {
					e.preventDefault();
					if (cur.value.trim() !== "") {
						if (cur.maxLength === 2 && cur.value.length === 1) {
							cur.value = cur.value.padStart(2, "0");
							syncToNative();
						}
						next.focus();
						next.select();
					}
				} else if (e.key === "Backspace" && cur.value === "" && prev) {
					e.preventDefault();
					prev.focus();
				} else if (
					e.key === "ArrowRight" &&
					next &&
					cur.selectionStart === cur.value.length
				) {
					e.preventDefault();
					next.focus();
				} else if (e.key === "ArrowLeft" && prev && cur.selectionStart === 0) {
					e.preventDefault();
					prev.focus();
				}
			});

			cur.addEventListener("paste", (e) => {
				const text = (e.clipboardData || window.clipboardData)?.getData("text");
				if (text && tryParsePaste(text)) {
					e.preventDefault();
				}
			});
		};

		wirePart(
			orderedParts[0].part.inp,
			null,
			orderedParts[1].part.inp,
			orderedParts[0].autoPad,
		);
		wirePart(
			orderedParts[1].part.inp,
			orderedParts[0].part.inp,
			orderedParts[2].part.inp,
			orderedParts[1].autoPad,
		);
		wirePart(
			orderedParts[2].part.inp,
			orderedParts[1].part.inp,
			null,
			orderedParts[2].autoPad,
		);

		nativeInput.addEventListener("focus", () => {
			if (!orderedParts[0].part.inp.disabled) {
				orderedParts[0].part.inp.focus();
			}
		});
		nativeInput.addEventListener("change", hydrateFromNative);

		hydrateFromNative();
	};

	/**
	 * Wrap a native <select> in a searchable dropdown combobox
	 * while keeping full bidirectional sync with the native <select>.
	 *
	 * @param {HTMLSelectElement} select
	 */
	enhanceSelectDropdown = (select) => {
		const instance = this;
		const wrapper = document.createElement("div");
		wrapper.className = "fmd-ui-dropdown";

		select.parentNode.insertBefore(wrapper, select);
		wrapper.appendChild(select);
		select.classList.add("fmd-ui-dropdown-native-hidden");
		select.setAttribute("tabindex", "-1");

		const options = Array.from(select.options);
		const placeholderOpt = options.find((opt) => opt.value === "");
		const placeholderText = placeholderOpt
			? placeholderOpt.textContent.trim()
			: "Type or select an option";
		const selectableOptions = options.filter((opt) => opt.value !== "");

		const trigger = document.createElement("button");
		trigger.type = "button";
		trigger.id = `${select.id || "fmd_select"}-trigger`;
		trigger.className = "fmd-ui-dropdown-trigger";
		trigger.setAttribute("aria-haspopup", "listbox");
		trigger.setAttribute("aria-expanded", "false");
		if (select.disabled) {
			trigger.disabled = true;
		}
		const fieldEl = wrapper.closest(".fmd-form-field");
		const questionLabel = fieldEl
			? fieldEl.querySelector("label.fmd-form-question")
			: null;
		if (questionLabel) {
			if (!questionLabel.id) {
				questionLabel.id = `${select.id || "fmd_select"}-label`;
			}
			trigger.setAttribute(
				"aria-labelledby",
				`${questionLabel.id} ${trigger.id}`,
			);
		}

		const triggerLabel = document.createElement("span");
		triggerLabel.className = "fmd-ui-dropdown-label";
		trigger.appendChild(triggerLabel);
		trigger.insertAdjacentHTML(
			"beforeend",
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="fmd-ui-dropdown-chevron" aria-hidden="true" focusable="false"><polyline points="6 9 12 15 18 9"/></svg>',
		);

		const listId = `${select.id || "fmd_select"}-listbox`;
		trigger.setAttribute("aria-controls", listId);

		const panel = document.createElement("div");
		panel.className = "fmd-ui-dropdown-panel";

		const searchWrap = document.createElement("div");
		searchWrap.className = "fmd-ui-dropdown-search-wrap";
		const searchInput = document.createElement("input");
		searchInput.type = "text";
		searchInput.className = "fmd-ui-dropdown-search";
		searchInput.placeholder = placeholderText;
		searchInput.setAttribute("role", "combobox");
		searchInput.setAttribute("aria-autocomplete", "list");
		searchInput.setAttribute("aria-expanded", "false");
		searchInput.setAttribute("aria-label", "Filter options");
		searchInput.setAttribute("aria-controls", listId);
		searchInput.setAttribute("autocomplete", "off");
		searchWrap.appendChild(searchInput);
		searchWrap.insertAdjacentHTML(
			"beforeend",
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="fmd-ui-dropdown-search-icon" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
		);
		panel.appendChild(searchWrap);

		const list = document.createElement("div");
		list.className = "fmd-ui-dropdown-list";
		list.id = listId;
		list.setAttribute("role", "listbox");
		panel.appendChild(list);

		wrapper.appendChild(trigger);
		wrapper.appendChild(panel);

		let highlightedIndex = -1;

		const syncTrigger = () => {
			const selectedOpt = select.options[select.selectedIndex];
			if (selectedOpt && selectedOpt.value !== "") {
				triggerLabel.textContent = selectedOpt.textContent.trim();
				trigger.classList.remove("fmd-is-placeholder");
			} else {
				triggerLabel.textContent = placeholderText;
				trigger.classList.add("fmd-is-placeholder");
			}
		};

		const renderOptions = (filterText) => {
			const q = (filterText || "").trim().toLowerCase();
			list.innerHTML = "";
			const matches = selectableOptions.filter((opt) =>
				opt.textContent.trim().toLowerCase().includes(q),
			);
			highlightedIndex = matches.length > 0 ? 0 : -1;
			if (matches.length === 0) {
				const empty = document.createElement("div");
				empty.className = "fmd-ui-dropdown-empty";
				empty.textContent = "No matching options";
				list.appendChild(empty);
				searchInput.removeAttribute("aria-activedescendant");
				return;
			}
			matches.forEach((opt, idx) => {
				const item = document.createElement("button");
				item.type = "button";
				item.id = `${listId}-opt-${idx}`;
				item.className = "fmd-ui-dropdown-option";
				item.setAttribute("role", "option");
				item.setAttribute("data-value", opt.value);
				const isSelected = select.value === opt.value;
				item.setAttribute("aria-selected", isSelected ? "true" : "false");
				if (isSelected) {
					item.classList.add("fmd-is-selected");
				}
				if (idx === highlightedIndex) {
					item.classList.add("fmd-is-highlighted");
					searchInput.setAttribute("aria-activedescendant", item.id);
				}
				item.textContent = opt.textContent.trim();
				item.addEventListener("click", function () {
					select.value = opt.value;
					select.dispatchEvent(new Event("input", { bubbles: true }));
					select.dispatchEvent(new Event("change", { bubbles: true }));
					syncTrigger();
					closePanel();
					trigger.focus();
				});
				list.appendChild(item);
			});
		};

		const openPanel = () => {
			if (select.disabled) {
				return;
			}
			instance.closeAllDropdowns();
			searchInput.value = "";
			renderOptions("");
			wrapper.classList.add("fmd-is-open");
			trigger.setAttribute("aria-expanded", "true");
			searchInput.setAttribute("aria-expanded", "true");
			// Flip upward if near bottom of viewport or widget mount (crossing Shadow DOM boundary if isolated)
			const trigRect = trigger.getBoundingClientRect();
			const rootNode =
				typeof trigger.getRootNode === "function"
					? trigger.getRootNode()
					: null;
			const boundEl =
				trigger.closest(".fmd-widget-mount") ||
				(rootNode &&
				rootNode.host &&
				typeof rootNode.host.closest === "function"
					? rootNode.host.closest(".fmd-widget-mount")
					: null);
			const bottomLimit = boundEl
				? Math.min(boundEl.getBoundingClientRect().bottom, window.innerHeight)
				: window.innerHeight;
			const topLimit = boundEl
				? Math.max(boundEl.getBoundingClientRect().top, 0)
				: 0;
			const spaceBelow = bottomLimit - trigRect.bottom;
			const spaceAbove = trigRect.top - topLimit;
			const neededHeight = Math.min(
				364,
				Math.max(240, panel.offsetHeight || panel.scrollHeight || 358),
			);
			panel.classList.toggle(
				"fmd-panel-flip-up",
				spaceBelow < neededHeight && spaceAbove > spaceBelow,
			);
			setTimeout(function () {
				searchInput.focus();
			}, 10);
		};

		const closePanel = () => {
			wrapper.classList.remove("fmd-is-open");
			panel.classList.remove("fmd-panel-flip-up");
			trigger.setAttribute("aria-expanded", "false");
			searchInput.setAttribute("aria-expanded", "false");
		};

		trigger.addEventListener("click", function (e) {
			e.preventDefault();
			if (wrapper.classList.contains("fmd-is-open")) {
				closePanel();
			} else {
				openPanel();
			}
		});

		searchInput.addEventListener("input", function () {
			renderOptions(searchInput.value);
		});

		searchInput.addEventListener("keydown", function (e) {
			const items = Array.from(
				list.querySelectorAll(".fmd-ui-dropdown-option"),
			);
			if (e.key === "Escape") {
				e.preventDefault();
				closePanel();
				trigger.focus();
			} else if (e.key === "ArrowDown" && items.length > 0) {
				e.preventDefault();
				highlightedIndex = (highlightedIndex + 1) % items.length;
				items.forEach((it, i) =>
					it.classList.toggle("fmd-is-highlighted", i === highlightedIndex),
				);
				if (items[highlightedIndex].scrollIntoView) {
					items[highlightedIndex].scrollIntoView({ block: "nearest" });
				}
			} else if (e.key === "ArrowUp" && items.length > 0) {
				e.preventDefault();
				highlightedIndex = (highlightedIndex - 1 + items.length) % items.length;
				items.forEach((it, i) =>
					it.classList.toggle("fmd-is-highlighted", i === highlightedIndex),
				);
				if (items[highlightedIndex].scrollIntoView) {
					items[highlightedIndex].scrollIntoView({ block: "nearest" });
				}
			} else if (e.key === "Enter") {
				e.preventDefault();
				if (highlightedIndex >= 0 && items[highlightedIndex]) {
					items[highlightedIndex].click();
				}
			}
		});

		select.addEventListener("change", syncTrigger);
		select.addEventListener("input", syncTrigger);
		syncTrigger();
	};

	/**
	 * Add keyboard shortcuts (Enter, A-Z choices, 0-9 scales,
	 * Up/Down arrows), outside-click dropdown dismissal, and smooth wheel
	 * slide navigation.
	 */
	addInteractionListeners = () => {
		const instance = this;
		if (instance._interactionListenersAttached) {
			return;
		}
		instance._interactionListenersAttached = true;

		const eventRoot = instance.options.isFullPage
			? document
			: instance.container;

		const onDocClick = function (e) {
			const path = typeof e.composedPath === "function" ? e.composedPath() : [];
			const insideDropdown =
				path.some(
					(n) => n && n.classList && n.classList.contains("fmd-ui-dropdown"),
				) ||
				(e.target && e.target.closest && e.target.closest(".fmd-ui-dropdown"));
			if (!insideDropdown) {
				instance.closeAllDropdowns();
			}
		};
		eventRoot.addEventListener("click", onDocClick);
		instance.registerCleanup(() => {
			eventRoot.removeEventListener("click", onDocClick);
		});

		const onUserInputMark = function () {
			instance._hasUserInput = true;
		};
		instance.container.addEventListener("input", onUserInputMark);
		instance.container.addEventListener("change", onUserInputMark);
		instance.registerCleanup(() => {
			instance.container.removeEventListener("input", onUserInputMark);
			instance.container.removeEventListener("change", onUserInputMark);
		});

		if (instance.state.settings.page === "single") {
			return;
		}

		// Keyboard navigation (with NPS 10 two-digit buffer)
		let lastDigitKey = "";
		let lastDigitTime = 0;
		const onKeyDown = function (e) {
			if (e.defaultPrevented) {
				return;
			}
			const rootElem = instance.container.querySelector(".fmd-root");
			if (
				!rootElem ||
				rootElem.classList.contains("fmd-during-slide-transition")
			) {
				return;
			}
			const activeSlide = instance.container.querySelector(".fmd-slide-active");
			if (!activeSlide || activeSlide.classList.contains("fmd-end-slide")) {
				return;
			}
			if (
				e.target &&
				e.target.closest &&
				e.target.closest(".fmd-ui-dropdown.fmd-is-open")
			) {
				return;
			}

			const tag = e.target && e.target.tagName ? e.target.tagName : "";
			const inputType =
				e.target && e.target.getAttribute
					? (e.target.getAttribute("type") || "").toLowerCase()
					: "";
			const isTextTyping =
				tag === "TEXTAREA" ||
				(tag === "INPUT" &&
					inputType !== "radio" &&
					inputType !== "checkbox" &&
					inputType !== "file") ||
				(e.target && e.target.isContentEditable);

			// Cmd/Ctrl+Enter submits from textarea
			if (tag === "TEXTAREA" && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
				e.preventDefault();
				const btn = activeSlide.querySelector(".fmd-submit-btn");
				if (btn && !btn.classList.contains("fmd-btn-processing")) {
					btn.click();
				}
				return;
			}

			if (isTextTyping) {
				return;
			}

			// Enter advances slide (when not on a link, button, or select)
			if (
				e.key === "Enter" &&
				!e.shiftKey &&
				tag !== "A" &&
				tag !== "BUTTON" &&
				tag !== "SELECT"
			) {
				e.preventDefault();
				if (activeSlide.tagName === "FORM") {
					const btn = activeSlide.querySelector(".fmd-submit-btn");
					if (btn && !btn.classList.contains("fmd-btn-processing")) {
						btn.click();
					}
				} else {
					const btn = activeSlide.querySelector(".fmd-next-btn");
					if (btn && !btn.classList.contains("fmd-btn-processing")) {
						instance.nextSlide(activeSlide);
					}
				}
				return;
			}

			// Letter keys A-Z select matching choice on active slide
			if (
				!e.metaKey &&
				!e.ctrlKey &&
				!e.altKey &&
				e.key &&
				e.key.length === 1 &&
				/^[a-z]$/i.test(e.key)
			) {
				const matchingInput = activeSlide.querySelector(
					`[data-fmd-key="${e.key.toLowerCase()}"]`,
				);
				if (matchingInput && !matchingInput.disabled) {
					e.preventDefault();
					matchingInput.click();
					return;
				}
			}

			// Number keys 0-9 (and "1" followed by "0" for NPS 10) select rating or opinion scale
			if (
				!e.metaKey &&
				!e.ctrlKey &&
				!e.altKey &&
				e.key &&
				/^[0-9]$/.test(e.key)
			) {
				const now = Date.now();
				let targetVal = e.key;
				if (
					e.key === "0" &&
					lastDigitKey === "1" &&
					now - lastDigitTime < 500
				) {
					const tenInput = activeSlide.querySelector(
						'.fmd-form-num-check-input[value="10"]',
					);
					if (tenInput && !tenInput.disabled) {
						targetVal = "10";
					}
				}
				lastDigitKey = e.key;
				lastDigitTime = now;
				const matchingNum = activeSlide.querySelector(
					`.fmd-form-num-check-input[value="${targetVal}"]`,
				);
				if (matchingNum && !matchingNum.disabled) {
					e.preventDefault();
					matchingNum.click();
					return;
				}
			}

			// ArrowUp / ArrowDown navigate slides when not inside interactive controls
			if (
				(e.key === "ArrowUp" || e.key === "ArrowDown") &&
				tag !== "SELECT" &&
				tag !== "BUTTON" &&
				tag !== "INPUT"
			) {
				if (e.key === "ArrowUp") {
					const prevBtn = instance.container.querySelector(
						".fmd-footer .fmd-previous-btn",
					);
					if (
						prevBtn &&
						!prevBtn.disabled &&
						!prevBtn.classList.contains("fmd-btn-processing")
					) {
						e.preventDefault();
						instance.prevSlide(activeSlide);
					}
				} else if (e.key === "ArrowDown") {
					const nextBtn = instance.container.querySelector(
						".fmd-footer .fmd-next-btn",
					);
					if (
						nextBtn &&
						!nextBtn.disabled &&
						!nextBtn.classList.contains("fmd-btn-processing")
					) {
						e.preventDefault();
						if (activeSlide.tagName === "FORM") {
							const submitBtn = activeSlide.querySelector(".fmd-submit-btn");
							if (submitBtn) {
								submitBtn.click();
							}
						} else {
							instance.nextSlide(activeSlide);
						}
					}
				}
			}
		};
		eventRoot.addEventListener("keydown", onKeyDown);
		instance.registerCleanup(() => {
			eventRoot.removeEventListener("keydown", onKeyDown);
		});

		// Smooth wheel slide navigation in full-page mode
		if (instance.options.isFullPage) {
			let lastWheelTime = 0;
			let wheelGestureActive = false;
			let wheelIdleTimer = null;
			const onWheel = function (e) {
				const now = Date.now();
				// Reset macOS Safari trackpad inertia lock once momentum settles
				if (wheelIdleTimer) {
					clearTimeout(wheelIdleTimer);
				}
				wheelIdleTimer = setTimeout(() => {
					wheelGestureActive = false;
				}, 180);

				if (
					wheelGestureActive ||
					now - lastWheelTime < 900 ||
					Math.abs(e.deltaY) < 55
				) {
					return;
				}
				if (
					e.target &&
					e.target.closest &&
					(e.target.closest(".fmd-ui-dropdown-panel") ||
						e.target.closest(".fmd-ui-phone-panel") ||
						e.target.closest(".fmd-widget-dialog") ||
						e.target.tagName === "TEXTAREA")
				) {
					return;
				}
				const rootElem = instance.container.querySelector(".fmd-root");
				if (
					!rootElem ||
					rootElem.classList.contains("fmd-during-slide-transition")
				) {
					return;
				}
				const activeSlide =
					instance.container.querySelector(".fmd-slide-active");
				if (!activeSlide || activeSlide.classList.contains("fmd-end-slide")) {
					return;
				}

				const docEl = document.documentElement;
				const atTop = window.scrollY <= 4;
				const atBottom =
					window.innerHeight + window.scrollY >= docEl.scrollHeight - 4;

				if (e.deltaY > 0 && atBottom) {
					const nextBtn = instance.container.querySelector(
						".fmd-footer .fmd-next-btn",
					);
					if (
						nextBtn &&
						!nextBtn.disabled &&
						!nextBtn.classList.contains("fmd-btn-processing")
					) {
						lastWheelTime = now;
						wheelGestureActive = true;
						if (activeSlide.tagName === "FORM") {
							const submitBtn = activeSlide.querySelector(".fmd-submit-btn");
							if (submitBtn) {
								submitBtn.click();
							}
						} else {
							instance.nextSlide(activeSlide);
						}
					}
				} else if (e.deltaY < 0 && atTop) {
					const prevBtn = instance.container.querySelector(
						".fmd-footer .fmd-previous-btn",
					);
					if (
						prevBtn &&
						!prevBtn.disabled &&
						!prevBtn.classList.contains("fmd-btn-processing")
					) {
						lastWheelTime = now;
						wheelGestureActive = true;
						instance.prevSlide(activeSlide);
					}
				}
			};
			window.addEventListener("wheel", onWheel, { passive: true });
			instance.registerCleanup(() => {
				window.removeEventListener("wheel", onWheel);
				if (wheelIdleTimer) {
					clearTimeout(wheelIdleTimer);
				}
			});
		}
	};

	/**
	 * Load the Google reCAPTCHA v3 script asynchronously.
	 */
	loadRecaptchaScript = () => {
		const instance = this;

		if (!instance.options.recaptcha.siteKey || window.grecaptcha) {
			return;
		}

		// Return if script already loaded
		const scriptId = `captcha-${instance.options.recaptcha.siteKey}`;
		if (document.getElementById(scriptId)) {
			return;
		}

		// Load script
		const script = document.createElement("script");
		script.setAttribute("id", scriptId);
		script.src = `https://www.google.com/recaptcha/api.js?render=${instance.options.recaptcha.siteKey}&badge=${instance.options.recaptcha.badgePosition}`;
		document.head.appendChild(script);

		// Hide badge if needed
		if (instance.options.recaptcha.hideBadge) {
			const styleSheet = document.createElement("style");
			styleSheet.textContent = ".grecaptcha-badge { visibility: hidden; }";
			document.head.appendChild(styleSheet);
		}
	};

	/**
	 * Initialize settings, set data defined in the template, fetch and set data
	 * from remote source, and create the templates.
	 *
	 * @param {boolean} isFirstInit
	 */
	_init = (isFirstInit) => {
		const instance = this;

		// Load Google reCAPTCHA script if site key provided
		if (isFirstInit && instance.options.recaptcha.siteKey) {
			instance.loadRecaptchaScript();
		}

		// Set the state to defaults
		instance.setStateToDefaults();

		// Determine active template & per-language overrides when language switcher is used
		let activeTemplateSrc = instance._template;
		let activeLangMessages = instance.options.messages || null;
		let langOptionsNormalized = null;
		if (
			Array.isArray(instance.options.languages) &&
			instance.options.languages.length > 0
		) {
			langOptionsNormalized = instance.options.languages.map((entry) => {
				if (typeof entry === "string") {
					const code = entry
						.trim()
						.toLowerCase()
						.replace(/[^a-z0-9_-]/g, "");
					return { code, label: LANGUAGE_LABELS[code] || code.toUpperCase() };
				}
				const code = String(entry.code || "en")
					.trim()
					.toLowerCase()
					.replace(/[^a-z0-9_-]/g, "");
				return {
					code,
					label: entry.label || LANGUAGE_LABELS[code] || code.toUpperCase(),
					template: entry.template,
					messages: entry.messages,
				};
			});
			if (instance._activeLanguage) {
				const matched = langOptionsNormalized.find(
					(l) => l.code === instance._activeLanguage,
				);
				if (matched) {
					if (typeof matched.template === "string") {
						activeTemplateSrc = matched.template;
					}
					if (matched.messages && typeof matched.messages === "object") {
						activeLangMessages = { ...matched.messages };
					} else if (
						instance._initialLanguage &&
						instance._activeLanguage !== instance._initialLanguage
					) {
						activeLangMessages = null;
					}
				}
			}
		} else if (
			instance._activeLanguage &&
			instance._initialLanguage &&
			instance._activeLanguage !== instance._initialLanguage
		) {
			activeLangMessages = null;
		}

		// Initialize settings
		const parsedTemplateAndSettings = parseSettings(activeTemplateSrc);
		instance.template = parsedTemplateAndSettings.template;
		instance.state.settings = {
			...instance.state.settings,
			...parsedTemplateAndSettings.settings,
		};
		if (!instance._initialLanguage) {
			instance._initialLanguage = instance.state.settings.localization || "en";
		}
		if (langOptionsNormalized && langOptionsNormalized.length > 1) {
			instance.state.settings["language-switcher-options"] =
				langOptionsNormalized;
		}
		if (instance._activeLanguage) {
			instance.state.settings.localization = instance._activeLanguage;
			instance.state.settings.dir = isRtlLanguage(instance._activeLanguage)
				? "rtl"
				: "ltr";
		}
		instance._activeMessages = activeLangMessages;

		// Add the root and body in case of inline
		if (!instance.options.isFullPage) {
			let rootElemClass = "fmd-root fmd-root-inline";
			let rootElemStyle = "";

			// Handle padding inline bottom
			rootElemClass += " fmd-pb-custom";
			rootElemStyle += ` --fmd-content-padding-bottom-custom: ${instance.options.paddingInlineBottom}px;`;
			if (instance.options.paddingInlineBottom === 0) {
				rootElemClass += " fmd-pb-0";
			}

			// Handle padding inline horizontal
			rootElemClass += " fmd-px-custom";
			rootElemStyle += ` --fmd-content-padding-x-custom: ${instance.options.paddingInlineHorizontal}px;`;
			if (instance.options.paddingInlineHorizontal === 0) {
				rootElemClass += " fmd-px-0";
			}
			if (instance.options.paddingInlineHorizontal < 36) {
				rootElemClass += " fmd-compact-counter";
			}

			// Handle padding inline top
			rootElemClass += " fmd-pt-custom";
			rootElemStyle += ` --fmd-content-padding-top-custom: ${instance.options.paddingInlineTop}px;`;
			if (instance.options.paddingInlineTop === 0) {
				rootElemClass += " fmd-pt-0";
			}

			instance.container.innerHTML = [
				"<div",
				'	spellcheck="false"',
				`	class="${rootElemClass}"`,
				`	style="${rootElemStyle}"`,
				`	data-fmd-color-scheme="${instance.state.settings["color-scheme"]}"`,
				`	data-fmd-id="${instance.state.settings.id}"`,
				">",
				'	<div class="fmd-body">',
				"		<noscript>Please turn on JavaScript to see this page.</noscript>",
				'		<div class="fmd-main">',
				'			<div class="fmd-loader-container">',
				'				<div class="fmd-loader-spinner" role="status" aria-label="Loading"></div>',
				"			</div>",
				"		</div>",
				"	</div>",
				"</div>\n",
			].join("\n");
		}

		// Get or create response id
		if (instance.state.settings.page === "form-slides") {
			instance.getOrCreateResponseId();
		}

		// The following is done only for full page (not inline)
		if (instance.options.isFullPage) {
			// Set title and favicon
			if (instance.state.settings.title !== undefined) {
				document.title = instance.state.settings.title;
			}
			if (instance.state.settings.favicon !== undefined) {
				let faviconLink = document.querySelector('link[rel~="icon"]');
				if (!faviconLink) {
					faviconLink = document.createElement("link");
					faviconLink.rel = "icon";
					document.head.appendChild(faviconLink);
				}
				faviconLink.href = instance.state.settings.favicon;
			}

			// Swap out the main CSS stylesheet bidirectionally for RTL <-> LTR
			const mainStylesheetLink = document.querySelector(
				'link[href$="formsmd.min.css"], link[href$="formsmd.rtl.min.css"]',
			);
			if (mainStylesheetLink) {
				const curHref = mainStylesheetLink.getAttribute("href") || "";
				if (
					instance.state.settings.dir === "rtl" &&
					curHref.endsWith("formsmd.min.css")
				) {
					mainStylesheetLink.setAttribute(
						"href",
						curHref.replace("formsmd.min.css", "formsmd.rtl.min.css"),
					);
				} else if (
					instance.state.settings.dir !== "rtl" &&
					curHref.endsWith("formsmd.rtl.min.css")
				) {
					mainStylesheetLink.setAttribute(
						"href",
						curHref.replace("formsmd.rtl.min.css", "formsmd.min.css"),
					);
				}
			}
		}

		// Clean up previous listeners before re-initializing on restart
		if (!isFirstInit) {
			instance.runCleanups();
			instance._interactionListenersAttached = false;
		}
		if (!instance._preserveFormData) {
			instance._hasUserInput = false;
		}

		// Create and add the stylesheet to the ShadowRoot (if isolated) or <head>
		if (isFirstInit) {
			const stylesheet = document.createElement("style");
			stylesheet.setAttribute("type", "text/css");
			stylesheet.innerText = createStyles(instance.state.settings);
			const rootNode =
				typeof instance.container.getRootNode === "function"
					? instance.container.getRootNode()
					: null;
			const isShadow =
				typeof ShadowRoot !== "undefined" && rootNode instanceof ShadowRoot;
			if (isShadow) {
				rootNode.appendChild(stylesheet);
			} else {
				document.head.appendChild(stylesheet);
			}
			instance._styleEl = stylesheet;
		}

		// Add setting if browser is Safari
		try {
			if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) {
				instance.state.settings.browser = "safari";
			}
		} catch (error) {
			console.error(error);
		}

		// Add the necessary attributes from the settings to the root
		const rootElem = instance.container.querySelector(".fmd-root");
		const rootSettingsAttributesMap = {
			"browser": "data-fmd-browser",
			"button-alignment": "data-fmd-button-alignment",
			"dir": "dir",
			"field-size": "data-fmd-field-size",
			"font-size": "data-fmd-font-size",
			"form-style": "data-fmd-form-style",
			"header": "data-fmd-header",
			"headings": "data-fmd-headings",
			"id": "data-fmd-id",
			"label-style": "data-fmd-label-style",
			"localization": "lang",
			"placeholders": "data-fmd-placeholders",
			"rounded": "data-fmd-rounded",
			"vertical-alignment": "data-fmd-vertical-alignment",
		};
		if (instance.options.setColorSchemeAttrsAgain) {
			rootSettingsAttributesMap["color-scheme"] = "data-fmd-color-scheme";
			rootSettingsAttributesMap["color-scheme-scope"] =
				"data-fmd-color-scheme-scope";
			rootSettingsAttributesMap["color-scheme-toggle"] =
				"data-fmd-color-scheme-toggle";
		}
		for (const [key, value] of Object.entries(instance.state.settings)) {
			if (rootSettingsAttributesMap[key] !== undefined) {
				const attribute = rootSettingsAttributesMap[key];
				rootElem.setAttribute(attribute, value);
			}
		}

		// Set the preferred color scheme
		// This is done here again in case we are re-setting the "color-scheme"
		// attribute to the root
		if (
			instance.options.setColorSchemeAttrsAgain &&
			instance.state.settings["color-scheme-toggle"] === "show"
		) {
			instance.setPreferredColorScheme();
		}

		// Add the made in loader to the DOM body
		const localization = instance.state.settings.localization;
		nunjucks.configure({ autoescape: false });
		instance.container.querySelector(".fmd-body").innerHTML =
			nunjucks.renderString(madeInLoaderTemplate, {
				settings: instance.state.settings,
				translations: {
					loading: getTranslation(
						localization,
						"loading",
						instance._activeMessages,
					),
					madeInLoader: getTranslation(
						localization,
						"made-in-loader",
						instance._activeMessages,
					),
				},
			});

		// Set data defined in the template
		const parsedTemplateAndData = parseDataBlocks(instance.template);
		instance.template = parsedTemplateAndData.template;
		instance.state.data = {
			...instance.state.data,
			...parsedTemplateAndData.data,
		};

		// Populate hidden fields from settings / options / URL query params before rendering
		resolveHiddenFields(instance);

		// Fetch data from remote source
		// Then set to state and create the templates
		instance.getRemoteData().then((promiseResult) => {
			// Set fetched data to state
			if (promiseResult !== "") {
				// Create variables for settings needed (for better readability)
				const getFormat = instance.state.settings["get-format"];
				const getObjectsName = instance.state.settings["get-objects-name"];

				// JSON (set response data depending on the format)
				if (getFormat === "json") {
					const promiseResultJSON = JSON.parse(promiseResult);
					if (Array.isArray(promiseResultJSON)) {
						instance.state.data[getObjectsName] = promiseResultJSON;
					} else {
						instance.state.data = {
							...instance.state.data,
							...promiseResultJSON,
						};
					}
				}
				// CSV or TSV
				else {
					// Delimeter is comma by default (as CSV is the default format)
					let delimeter = ",";
					if (getFormat === "tsv") {
						delimeter = "\t";
					}

					// Parse and set response data
					const parsedSpreadsheetData = parseSpreadsheetData(
						promiseResult,
						delimeter,
					);
					instance.state.data = {
						...instance.state.data,
						...parsedSpreadsheetData.dataSpreadsheet,
					};
					instance.state.data[getObjectsName] =
						parsedSpreadsheetData.dataNormalized;
				}
			}

			// Create the body template and add to the DOM
			// The "header-render" and "footer-render" settings are also set here
			// (in the function being called)
			const bodyTemplateAndSettings = createBodyTemplate(
				instance.state.settings,
				instance.options.sanitize,
				instance._activeMessages,
			);
			const bodyTemplate = bodyTemplateAndSettings.template;
			instance.state.settings = bodyTemplateAndSettings.settings;
			instance.container.querySelector(".fmd-body").innerHTML = bodyTemplate;

			// Hide page progress, header and/or footer (if applicable)
			if (instance.state.settings["page-progress"] === "hide") {
				rootElem.setAttribute("data-fmd-page-progress", "hide");
			}
			if (!instance.state.settings["header-render"]) {
				rootElem.setAttribute("data-fmd-header", "hide");
			}
			if (!instance.state.settings["footer-render"]) {
				rootElem.setAttribute("data-fmd-footer", "hide");
			}

			// Create the content template and add to the DOM
			const contentTemplateAndBindDivs = createContentTemplate(
				instance.template,
				instance.state.settings,
				{
					...instance.state.data,
					...instance.state.formData,
				},
				instance.options.sanitize,
				instance._activeMessages,
			);
			instance.template = contentTemplateAndBindDivs.template;
			instance.state.bindDivTemplates =
				contentTemplateAndBindDivs.bindDivTemplates;
			instance.container
				.querySelector(".fmd-main-container")
				.insertAdjacentHTML("beforeend", instance.template);

			// Highlight code blocks
			instance.container.querySelectorAll("pre code").forEach((codeBlock) => {
				hljs.highlightElement(codeBlock);
			});

			// Add all the event listeners
			instance.addEventListeners(instance.container, true);

			// Set form data to state
			instance.setFormDataToState();

			// Apply hidden fields safely via innerText (never injected into Markdown/HTML)
			applyHiddenFieldsToState(instance);

			// Set form data from URL parameters BEFORE local storage
			if (!instance.options.prioritizeURLFormData) {
				try {
					instance.setFormDataFromURL(false);
				} catch (error) {
					console.error(error);
				}
			}

			// Set form data saved in local storage
			if (instance.options.saveState) {
				try {
					instance.setSavedFormData();
				} catch (error) {
					console.error(error);
				}
			}

			// Set form data from URL parameters AFTER local storage
			if (instance.options.prioritizeURLFormData) {
				try {
					instance.setFormDataFromURL(true);
				} catch (error) {
					console.error(error);
				}
			}

			// Restore answers preserved across a live language switch (without unsafe attribute selector interpolation)
			if (instance._preserveFormData) {
				const preserved = instance._preserveFormData;
				instance._preserveFormData = null;
				const namedInputsByKey = new Map();
				instance.container.querySelectorAll("[name]").forEach((el) => {
					const n = el.getAttribute("name");
					if (n && !namedInputsByKey.has(n)) {
						namedInputsByKey.set(n, el);
					}
				});
				for (const [k, v] of Object.entries(preserved)) {
					if (v !== undefined && v !== null && v !== "") {
						instance.state.formData[k] = v;
						const input = namedInputsByKey.get(k);
						if (input) {
							if (input.type === "radio" || input.type === "checkbox") {
								instance.setRadioCheckboxValue(
									k,
									input.classList.contains("fmd-form-num-check-input")
										? "fmd-form-num-check-input"
										: "fmd-form-str-check-input",
									input.type,
									v,
								);
							} else if (input.type !== "file") {
								input.value = String(v);
							}
						}
						instance.reRenderBindElems(k);
					}
				}
			}

			// Enhance rendered DOM with interactive UI details
			instance.enhanceInteractiveUI();

			// Hide loader and show content
			instance.container
				.querySelector(".fmd-loader-container")
				.classList.add("fmd-d-none");
			if (instance.state.settings.page !== "single") {
				const allSlides = instance.container.querySelectorAll(".fmd-slide");
				const targetIdx =
					typeof instance._preserveSlideIndex === "number"
						? Math.min(instance._preserveSlideIndex, allSlides.length - 1)
						: instance.options.startSlide;
				instance._preserveSlideIndex = null;
				const firstSlide = allSlides[targetIdx] || allSlides[0];
				firstSlide.classList.add("fmd-slide-active");
				instance.hasNewActiveSlide(firstSlide, targetIdx, true);
				instance._isLanguageSwitchInit = false;
			} else {
				instance.container
					.querySelector(".fmd-single")
					.classList.add("fmd-single-active");

				// Set heights of <textarea> elements (in case of default values)
				instance.container
					.querySelectorAll("textarea.fmd-form-str-input")
					.forEach((textarea) => {
						instance.setTextareaHeight(textarea);
					});
			}
		});
	};

	/**
	 * Register a cleanup callback invoked on re-init or destroy().
	 *
	 * @param {Function} fn
	 */
	registerCleanup = (fn) => {
		if (!this._cleanupFns) {
			this._cleanupFns = [];
		}
		if (typeof fn === "function") {
			this._cleanupFns.push(fn);
		}
	};

	/**
	 * Execute and clear all registered cleanup callbacks.
	 */
	runCleanups = () => {
		const instance = this;
		stopExtendedMediaStreams(instance);
		if (Array.isArray(instance._cleanupFns)) {
			instance._cleanupFns.forEach((fn) => {
				try {
					fn();
				} catch {
					// Ignore cleanup errors
				}
			});
			instance._cleanupFns = [];
		}
		// Revoke any object URLs created for file upload previews
		if (instance.container && instance.container.querySelectorAll) {
			instance.container
				.querySelectorAll(".fmd-form-file-exists")
				.forEach((el) => {
					if (el._objectUrl) {
						try {
							URL.revokeObjectURL(el._objectUrl);
						} catch {
							// Ignore
						}
						el._objectUrl = null;
					}
				});
		}
	};

	/**
	 * Tear down this Formsmd instance cleanly (removes injected <style>,
	 * window/document listeners, and active media streams).
	 */
	destroy = () => {
		const instance = this;
		instance.runCleanups();
		instance._interactionListenersAttached = false;
		if (instance._styleEl && instance._styleEl.parentNode) {
			instance._styleEl.parentNode.removeChild(instance._styleEl);
			instance._styleEl = null;
		}
	};

	/**
	 * Initialize for the first time.
	 */
	init = () => {
		const instance = this;

		if (
			applyFormGating(instance, () => {
				instance._init(true);
			})
		) {
			return;
		}
		instance._init(true);
	};
}

const FormsmdWidget = createFormsmdWidgetAPI(Formsmd);

exports.Formsmd = Formsmd;
exports.FormsmdWidget = FormsmdWidget;
