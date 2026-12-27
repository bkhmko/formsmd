// Modified from Forms.md (Apache-2.0) by bkhmko (2026)
"use strict";

const { formFieldPattern } = require("./form-field-create");
const { isSafeUrl, renderNunjucksTemplate, unescape } = require("./helpers");
const { getTranslation } = require("./translations");
var nunjucks = require("nunjucks");

function escapeRegExp(str) {
	return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const validMediaLayouts = new Set([
	"stack",
	"float-left",
	"float-right",
	"split-left",
	"split-right",
	"wallpaper",
]);

function escapeAttr(val) {
	return String(val)
		.replace(/&/g, "&amp;")
		.replace(/"/g, "&quot;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

/**
 * Resolve a video URL into either an embed iframe URL (YouTube / Vimeo) or direct <video>.
 *
 * @param {string} rawUrl
 * @param {{autoplay: boolean, loop: boolean, muted: boolean}} opts
 * @returns {{kind: "iframe"|"video", src: string}}
 */
function resolveVideoSource(rawUrl, opts) {
	const url = String(rawUrl || "").trim();
	const ytMatch = url.match(
		/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/,
	);
	if (ytMatch) {
		const id = ytMatch[1];
		const params = new URLSearchParams();
		if (opts.autoplay) {
			params.set("autoplay", "1");
		}
		if (opts.muted) {
			params.set("mute", "1");
		}
		if (opts.loop) {
			params.set("loop", "1");
			params.set("playlist", id);
		}
		params.set("rel", "0");
		return {
			kind: "iframe",
			src: `https://www.youtube.com/embed/${id}?${params.toString()}`,
		};
	}
	const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
	if (vimeoMatch) {
		const id = vimeoMatch[1];
		const params = new URLSearchParams();
		if (opts.autoplay) {
			params.set("autoplay", "1");
		}
		if (opts.muted) {
			params.set("muted", "1");
		}
		if (opts.loop) {
			params.set("loop", "1");
		}
		const qs = params.toString();
		return {
			kind: "iframe",
			src: `https://player.vimeo.com/video/${id}${qs ? `?${qs}` : ""}`,
		};
	}
	return { kind: "video", src: url };
}

const slideTemplate = `
{% if isForm and isFormSlide %}
<form
	method="POST"
	action="javascript:void(0);"
	class="fmd-slide{% if isFirstSlide %} fmd-first-slide{% endif %}"
	{% if jump and not isFirstSlide %}data-fmd-jump="{{ jump }}"{% endif %}
	{% if pageProgress %}data-fmd-page-progress="{{ pageProgress }}"{% endif %}
	{% if disablePrevBtn %}data-fmd-disable-prev-btn{% endif %}
	{% if post %}data-fmd-post{% endif %}
	{% if calcsAttr %}data-fmd-calcs="{{ calcsAttr }}"{% endif %}
	{% if timeEstimate %}data-fmd-time-estimate="{{ timeEstimate }}"{% endif %}
	{% if group %}data-fmd-group="{{ group }}"{% endif %}
	{% if groupTitle %}data-fmd-group-title="{{ groupTitle }}"{% endif %}
	{% if autoAdvance %}data-fmd-auto-advance="{{ autoAdvance }}"{% endif %}
	{% if media and (media.src or media.videoSrc) %}data-fmd-media-layout="{{ media.layout }}"{% if media.focalPoint %} data-fmd-media-focal="{{ media.focalPoint }}"{% endif %}{% if media.brightness %} data-fmd-media-brightness="{{ media.brightness }}"{% endif %}{% endif %}
>
	{% if media and media.videoSrc %}
	<div class="fmd-slide-media fmd-slide-media-has-video">
		{% if media.videoKind == "iframe" %}
		<iframe src="{{ media.videoSrc }}" title="{{ media.alt or 'Slide video' }}" class="fmd-slide-media-video fmd-slide-media-iframe" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>
		{% else %}
		<video src="{{ media.videoSrc }}" class="fmd-slide-media-video" playsinline{% if media.videoAutoplay %} autoplay{% endif %}{% if media.videoLoop %} loop{% endif %}{% if media.videoMuted %} muted{% endif %}{% if media.videoControls %} controls{% endif %}></video>
		{% endif %}
	</div>
	{% elseif media and media.src %}
	<div class="fmd-slide-media">
		<img src="{{ media.src }}" alt="{{ media.alt }}" class="fmd-slide-media-img" loading="lazy">
	</div>
	{% endif %}
	<div class="fmd-grid">
		{{ content }}
		{% if startBtn %}
		<div class="fmd-next-controls fmd-d-flex{% if buttonAlignment %} fmd-justify-content-{{ buttonAlignment }}{% endif %}">
			<button type="submit" class="fmd-submit-btn fmd-btn fmd-btn-accent fmd-d-flex fmd-align-items-center fmd-justify-content-center">
				{{ startBtn }}
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512" class="fmd-icon fmd-ms-2 fmd-hide-rtl" aria-hidden="true" focusable="false"><path d="M273 239c9.4 9.4 9.4 24.6 0 33.9L113 433c-9.4 9.4-24.6 9.4-33.9 0s-9.4-24.6 0-33.9l143-143L79 113c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0L273 239z"/></svg>
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512" class="fmd-icon fmd-ms-2 fmd-hide-ltr" aria-hidden="true" focusable="false"><path d="M47 239c-9.4 9.4-9.4 24.6 0 33.9L207 433c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9L97.9 256 241 113c9.4-9.4 9.4-24.6 0-33.9s-24.6-9.4-33.9 0L47 239z"/></svg>
			</button>
		</div>
		{% else %}
		<div class="fmd-next-controls fmd-d-flex{% if buttonAlignment %} fmd-justify-content-{{ buttonAlignment }}{% endif %}">
			<button type="submit" class="fmd-submit-btn fmd-btn fmd-btn-accent fmd-d-flex fmd-align-items-center fmd-justify-content-center">
				{% if slideBtnText %}
				{{ slideBtnText }}
				{% elseif btnSettings.submitBtnText != "" %}
				{{ btnSettings.submitBtnText }}
				{% else %}
				{{ translations.formSubmitBtn }}
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" class="fmd-icon fmd-ms-2" aria-hidden="true" focusable="false"><path d="M441 103c9.4 9.4 9.4 24.6 0 33.9L177 401c-9.4 9.4-24.6 9.4-33.9 0L7 265c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l119 119L407 103c9.4-9.4 24.6-9.4 33.9 0z"/></svg>
				{% endif %}
			</button>
		</div>
		{% endif %}
	</div>
</form>
{% else %}
<div
	class="fmd-slide{% if isFirstSlide %} fmd-first-slide{% endif %}"
	{% if jump and not isFirstSlide %}data-fmd-jump="{{ jump }}"{% endif %}
	{% if pageProgress %}data-fmd-page-progress="{{ pageProgress }}"{% endif %}
	{% if disablePrevBtn %}data-fmd-disable-prev-btn{% endif %}
	{% if calcsAttr %}data-fmd-calcs="{{ calcsAttr }}"{% endif %}
	{% if timeEstimate %}data-fmd-time-estimate="{{ timeEstimate }}"{% endif %}
	{% if group %}data-fmd-group="{{ group }}"{% endif %}
	{% if groupTitle %}data-fmd-group-title="{{ groupTitle }}"{% endif %}
	{% if autoAdvance %}data-fmd-auto-advance="{{ autoAdvance }}"{% endif %}
	{% if media and (media.src or media.videoSrc) %}data-fmd-media-layout="{{ media.layout }}"{% if media.focalPoint %} data-fmd-media-focal="{{ media.focalPoint }}"{% endif %}{% if media.brightness %} data-fmd-media-brightness="{{ media.brightness }}"{% endif %}{% endif %}
>
	{% if media and media.videoSrc %}
	<div class="fmd-slide-media fmd-slide-media-has-video">
		{% if media.videoKind == "iframe" %}
		<iframe src="{{ media.videoSrc }}" title="{{ media.alt or 'Slide video' }}" class="fmd-slide-media-video fmd-slide-media-iframe" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>
		{% else %}
		<video src="{{ media.videoSrc }}" class="fmd-slide-media-video" playsinline{% if media.videoAutoplay %} autoplay{% endif %}{% if media.videoLoop %} loop{% endif %}{% if media.videoMuted %} muted{% endif %}{% if media.videoControls %} controls{% endif %}></video>
		{% endif %}
	</div>
	{% elseif media and media.src %}
	<div class="fmd-slide-media">
		<img src="{{ media.src }}" alt="{{ media.alt }}" class="fmd-slide-media-img" loading="lazy">
	</div>
	{% endif %}
	<div class="fmd-grid">
		{{ content }}
		{% if startBtn %}
		<div class="fmd-next-controls fmd-d-flex{% if buttonAlignment %} fmd-justify-content-{{ buttonAlignment }}{% endif %}">
			<button type="button" class="fmd-next-btn fmd-btn fmd-btn-accent fmd-d-flex fmd-align-items-center fmd-justify-content-center">
				{{ startBtn }}
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512" class="fmd-icon fmd-ms-2 fmd-hide-rtl" aria-hidden="true" focusable="false"><path d="M273 239c9.4 9.4 9.4 24.6 0 33.9L113 433c-9.4 9.4-24.6 9.4-33.9 0s-9.4-24.6 0-33.9l143-143L79 113c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0L273 239z"/></svg>
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512" class="fmd-icon fmd-ms-2 fmd-hide-ltr" aria-hidden="true" focusable="false"><path d="M47 239c-9.4 9.4-9.4 24.6 0 33.9L207 433c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9L97.9 256 241 113c9.4-9.4 9.4-24.6 0-33.9s-24.6-9.4-33.9 0L47 239z"/></svg>
			</button>
		</div>
		{% else %}
		<div class="fmd-next-controls fmd-d-flex{% if buttonAlignment %} fmd-justify-content-{{ buttonAlignment }}{% endif %}">
			<button type="button" class="fmd-next-btn fmd-btn fmd-btn-accent fmd-d-flex fmd-align-items-center fmd-justify-content-center">
				{% if slideBtnText %}{{ slideBtnText }}{% else %}{{ translations.nextBtn }}{% endif %}
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512" class="fmd-icon fmd-ms-2 fmd-hide-rtl" aria-hidden="true" focusable="false"><path d="M273 239c9.4 9.4 9.4 24.6 0 33.9L113 433c-9.4 9.4-24.6 9.4-33.9 0s-9.4-24.6 0-33.9l143-143L79 113c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0L273 239z"/></svg>
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512" class="fmd-icon fmd-ms-2 fmd-hide-ltr" aria-hidden="true" focusable="false"><path d="M47 239c-9.4 9.4-9.4 24.6 0 33.9L207 433c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9L97.9 256 241 113c9.4-9.4 9.4-24.6 0-33.9s-24.6-9.4-33.9 0L47 239z"/></svg>
			</button>
		</div>
		{% endif %}
	</div>
</div>
{% endif %}
`;

const endSlideTemplate = `
<div
	class="fmd-slide fmd-end-slide"
	{% if jump %}data-fmd-jump="{{ jump }}"{% endif %}
	{% if redirect %}data-fmd-redirect="{{ redirect }}"{% endif %}
	{% if share %}data-fmd-share="{{ share }}"{% endif %}
	{% if downloadSummary %}data-fmd-download-summary="true"{% endif %}
	{% if media and (media.src or media.videoSrc) %}data-fmd-media-layout="{{ media.layout }}"{% if media.focalPoint %} data-fmd-media-focal="{{ media.focalPoint }}"{% endif %}{% if media.brightness %} data-fmd-media-brightness="{{ media.brightness }}"{% endif %}{% endif %}
>
	{% if media and media.videoSrc %}
	<div class="fmd-slide-media fmd-slide-media-has-video">
		{% if media.videoKind == "iframe" %}
		<iframe src="{{ media.videoSrc }}" title="{{ media.alt or 'Slide video' }}" class="fmd-slide-media-video fmd-slide-media-iframe" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>
		{% else %}
		<video src="{{ media.videoSrc }}" class="fmd-slide-media-video" playsinline{% if media.videoAutoplay %} autoplay{% endif %}{% if media.videoLoop %} loop{% endif %}{% if media.videoMuted %} muted{% endif %}{% if media.videoControls %} controls{% endif %}></video>
		{% endif %}
	</div>
	{% elseif media and media.src %}
	<div class="fmd-slide-media">
		<img src="{{ media.src }}" alt="{{ media.alt }}" class="fmd-slide-media-img" loading="lazy">
	</div>
	{% endif %}
	<div class="fmd-grid">
		{{ content }}
		{% if btnSettings.showRestartBtn %}
		<div class="fmd-next-controls fmd-d-flex fmd-justify-content-center">
			<button type="button" class="fmd-restart-btn fmd-btn fmd-btn-accent fmd-d-flex fmd-align-items-center fmd-justify-content-center">
				{{ translations.restartBtn }}
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" class="fmd-icon fmd-ms-2" aria-hidden="true" focusable="false"><path d="M472 224c13.3 0 24-10.7 24-24V56c0-13.3-10.7-24-24-24s-24 10.7-24 24v80.1l-20-23.5C387 63.4 325.1 32 256 32C132.3 32 32 132.3 32 256s100.3 224 224 224c50.4 0 97-16.7 134.4-44.8c10.6-8 12.7-23 4.8-33.6s-23-12.7-33.6-4.8C332.2 418.9 295.7 432 256 432c-97.2 0-176-78.8-176-176s78.8-176 176-176c54.3 0 102.9 24.6 135.2 63.4l.1 .2 0 0L418.9 176H328c-13.3 0-24 10.7-24 24s10.7 24 24 24H472z"/></svg>
			</button>
		</div>
		{% endif %}
	</div>
</div>
`;

/**
 * Given a template, parse the slide and return a ready-to-use HTML string
 * (with Markdown content inside).
 *
 * Differences between first slide and start slides:
 *
 * - The first slide is the very first slide to render on the template.
 * - Start slides simply use a slightly altered template.
 * - The first slide cannot have a jump condition.
 * - A start slide may or may not be the first slide.
 *
 * @param {string} template
 * @param {boolean} isForm
 * @param {boolean} isFirstSlide
 * @param {{showRestartBtn: boolean, submitBtnText: string}} btnSettings
 * @param {string} localization
 * @returns {{template: string, slideType:"start"|"body"|"end"}} template with
 * parsed slides, type of the slide
 */
function decodeAttrEntities(val) {
	return String(val || "")
		.replace(/&#124;/g, "|")
		.replace(/&#92;/g, "\\")
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&amp;/g, "&");
}

function parseSlide(
	template,
	isForm,
	isFirstSlide,
	btnSettings,
	localization,
	messageOverrides,
) {
	const content = [];
	let isFormSlide = false;
	let jump = "";
	let pageProgress = "";
	let disablePrevBtn = false;
	let post = false;
	let buttonAlignment = "";
	let startBtn = "";
	let slideBtnText = "";
	let redirect = "";
	let slideType = "body";
	const calcs = [];
	let timeEstimate = "";
	let group = "";
	let groupTitle = "";
	let autoAdvance = "";
	let share = "";
	let downloadSummary = false;
	const media = {
		src: "",
		videoRaw: "",
		videoSrc: "",
		videoKind: "video",
		videoAutoplay: false,
		videoLoop: false,
		videoMuted: false,
		videoControls: true,
		layout: "stack",
		alt: "",
		focalPoint: "",
		brightness: "",
	};

	// Check if slide should be <form> or <div>
	if (isForm) {
		if (template.match(formFieldPattern)) {
			isFormSlide = true;
		}
	}

	// Go through each line
	const lines = template.split("\n");
	for (let rawLine of lines) {
		// Unescape the line first
		let line = unescape(rawLine);

		// Get the jump condition (if provided using the line "-> ...")
		if (line.trim().startsWith("->")) {
			line = line.trim();
			line = line.slice(2).trim();

			// Start slides are defined using the line "-> START"
			if (line.toLowerCase() === "start") {
				startBtn = getTranslation(localization, "start-btn", messageOverrides);
				slideType = "start";
			}
			// Start slides with custom start buttons are defined using the line
			// "-> START -> <start button text>"
			else if (line.match(/^start\s*->(.*)\s*$/i)) {
				startBtn = escapeAttr(line.slice(5).trim().slice(2).trim());
				slideType = "start";
			}
			// End slides are defined using the line "-> END"
			else if (line.toLowerCase() === "end") {
				slideType = "end";
			}
			// End slides that redirect to a link are defined using the line
			// "-> END -> <link to redirect to>"
			else if (line.match(/^end\s*->(.*)\s*$/i)) {
				let rawRedirect = line.slice(3).trim().slice(2).trim();
				// Restore any bind spans inside redirect URLs back into {{ field }} placeholders
				rawRedirect = rawRedirect.replace(
					/<span\s+data-fmd-bind-([a-zA-Z_$][a-zA-Z0-9_$]*)(?:\s+data-fmd-fallback="((?:\{% raw %\}[\s\S]*?\{% endraw %\}|[^"])*)")?[^>]*>.*?<\/span>/g,
					(m, varName, fb) => {
						if (!fb) {
							return `{{${varName}}}`;
						}
						const unwrapped = fb
							.replace(/^\{% raw %\}/, "")
							.replace(/\{% endraw %\}$/, "");
						return `{{${varName} ?? ${decodeAttrEntities(unwrapped)}}}`;
					},
				);
				if (isSafeUrl(rawRedirect)) {
					const escapedRedirect = escapeAttr(rawRedirect);
					redirect = /\{\{.*?\}\}/.test(rawRedirect)
						? `{% raw %}${escapedRedirect}{% endraw %}`
						: escapedRedirect;
				} else {
					redirect = "";
				}
				slideType = "end";
			}
			// Otherwise, set jump condition
			// Replace all double-quotes with single-quotes (for use in templates)
			else if (line) {
				jump = line.replace(/"/g, "'");
			}
		}
		// Get the page progress (if provided using the line "|> ...")
		else if (line.trim().startsWith("|>")) {
			line = line.trim();
			line = line.slice(2).trim();
			if (line.match(/^[0-9.]+%$/)) {
				pageProgress = line;
			} else if (line.match(/^[0-9]+\s*\/\s*[0-9]+$/)) {
				pageProgress = `calc(100% * (${line}))`;
			} else {
				console.warn(
					`[SLIDES] "${line}" is not a valid percentage or fraction, acceptable examples: 25%, 33.33%, 75%, 1/4, 1/3, 3/4, etc.`,
				);
			}
		}
		// Get the CTA alignment (if provided using the line "=| ..." or "|= ...")
		else if (line.trim().startsWith("=|") || line.trim().startsWith("|=")) {
			line = line.trim();
			line = line.slice(2).trim().toLowerCase();
			if (
				line === "start" ||
				line === "center" ||
				line === "end" ||
				line === "stretch"
			) {
				buttonAlignment = line;
			}
		}
		// Get the check for disabling the previous button in the footer (if
		// provided using the line "<< DISABLE")
		else if (line.match(/^\s*<<\s*disable\s*$/i)) {
			disablePrevBtn = true;
		}
		// Get the POST check (if provided using the line ">> POST")
		else if (line.match(/^\s*>>\s*post\s*$/i)) {
			if (isForm && isFormSlide) {
				post = true;
			} else {
				console.warn(
					'[SLIDES] ">> POST" will only work for forms AND on slides with at least one form field.',
				);
			}
		}
		// Get slide directives (provided using "@@ key = value" or "@@ flag")
		else if (line.trim().startsWith("@@")) {
			const directive = line.trim().slice(2).trim();
			const eqIdx = directive.indexOf("=");
			const key = (eqIdx !== -1 ? directive.slice(0, eqIdx) : directive)
				.trim()
				.toLowerCase();
			const value = eqIdx !== -1 ? directive.slice(eqIdx + 1).trim() : "true";
			if (key === "image" && value) {
				media.src = escapeAttr(value);
			} else if (key === "video" && value) {
				media.videoRaw = value;
			} else if (key === "video-autoplay") {
				media.videoAutoplay = value !== "false";
			} else if (key === "video-loop") {
				media.videoLoop = value !== "false";
			} else if (key === "video-muted") {
				media.videoMuted = value !== "false";
			} else if (key === "video-controls") {
				media.videoControls = value !== "false";
			} else if ((key === "image-layout" || key === "media-layout") && value) {
				const normalized = value.toLowerCase();
				if (validMediaLayouts.has(normalized)) {
					media.layout = normalized;
				} else {
					console.warn(
						`[SLIDES] "${value}" is not a valid image-layout (use stack, float-left, float-right, split-left, split-right, or wallpaper).`,
					);
				}
			} else if (key === "image-alt" || key === "media-alt") {
				media.alt = escapeAttr(value);
			} else if (key === "image-focal-point" && value) {
				media.focalPoint = escapeAttr(value);
			} else if (key === "image-brightness" && value) {
				const num = Number(value);
				if (!Number.isNaN(num) && num >= 0 && num <= 200) {
					media.brightness = String(Math.round(num));
				}
			} else if (key === "calc" && value) {
				calcs.push(value);
			} else if (key === "when" && value) {
				jump = value.replace(/"/g, "'");
			} else if (key === "time-estimate" && value) {
				timeEstimate = escapeAttr(value);
			} else if (key === "button-text" && value) {
				slideBtnText = escapeAttr(value);
			} else if (key === "group" && value) {
				group = escapeAttr(value);
			} else if (key === "group-title" && value) {
				groupTitle = escapeAttr(value);
			} else if (key === "auto-advance" && value) {
				const norm = value.toLowerCase();
				if (
					norm === "on" ||
					norm === "off" ||
					norm === "true" ||
					norm === "false"
				) {
					autoAdvance = norm === "on" || norm === "true" ? "on" : "off";
				}
			} else if (key === "share" && value) {
				share = escapeAttr(value);
			} else if (key === "download-summary") {
				downloadSummary = value !== "false";
			}
		}
		// Otherwise, add the raw line to the content
		else {
			content.push(rawLine);
		}
	}

	if (media.videoRaw) {
		const resolved = resolveVideoSource(media.videoRaw, {
			autoplay: media.videoAutoplay || media.layout === "wallpaper",
			loop: media.videoLoop || media.layout === "wallpaper",
			muted: media.videoMuted || media.layout === "wallpaper",
		});
		media.videoKind = resolved.kind;
		media.videoSrc = escapeAttr(resolved.src);
		if (media.layout === "wallpaper") {
			media.videoAutoplay = true;
			media.videoLoop = true;
			media.videoMuted = true;
			media.videoControls = false;
		}
	}
	const hasMedia = Boolean(media.src || media.videoSrc);
	const calcsAttr = calcs.length > 0 ? escapeAttr(JSON.stringify(calcs)) : "";

	// Use cached Nunjucks template
	let parsedTemplate = "";
	// For start slides, jump is ignored
	if (slideType === "start") {
		parsedTemplate = renderNunjucksTemplate(
			nunjucks,
			slideTemplate,
			{
				isForm: isForm,
				isFirstSlide: isFirstSlide,
				content: `\n<markdown>\n\n${content.join("\n").trim()}\n\n</markdown>\n`,
				isFormSlide: isFormSlide,
				jump: "",
				pageProgress: pageProgress,
				buttonAlignment: buttonAlignment,
				btnSettings: btnSettings,
				disablePrevBtn: disablePrevBtn,
				post: post,
				startBtn: startBtn,
				slideBtnText: "",
				calcsAttr: calcsAttr,
				timeEstimate: timeEstimate,
				group: group,
				groupTitle: groupTitle,
				autoAdvance: autoAdvance,
				media: hasMedia ? media : null,
				translations: {
					formSubmitBtn: getTranslation(
						localization,
						"form-submit-btn",
						messageOverrides,
					),
					nextBtn: getTranslation(localization, "next-btn", messageOverrides),
				},
			},
			true,
		);
	}
	// For body slides, start button is ignored
	else if (slideType === "body") {
		parsedTemplate = renderNunjucksTemplate(
			nunjucks,
			slideTemplate,
			{
				isForm: isForm,
				isFirstSlide: isFirstSlide,
				content: `\n<markdown>\n\n${content.join("\n").trim()}\n\n</markdown>\n`,
				isFormSlide: isFormSlide,
				jump: jump,
				pageProgress: pageProgress,
				buttonAlignment: buttonAlignment,
				btnSettings: btnSettings,
				disablePrevBtn: disablePrevBtn,
				post: post,
				startBtn: "",
				slideBtnText: slideBtnText,
				calcsAttr: calcsAttr,
				timeEstimate: timeEstimate,
				group: group,
				groupTitle: groupTitle,
				autoAdvance: autoAdvance,
				media: hasMedia ? media : null,
				translations: {
					formSubmitBtn: getTranslation(
						localization,
						"form-submit-btn",
						messageOverrides,
					),
					nextBtn: getTranslation(localization, "next-btn", messageOverrides),
				},
			},
			true,
		);
	}
	// For end slides, support optional conditional jump + redirect + media
	else if (slideType === "end") {
		parsedTemplate = renderNunjucksTemplate(
			nunjucks,
			endSlideTemplate,
			{
				content: `\n<markdown>\n\n${content.join("\n").trim()}\n\n</markdown>\n`,
				jump: jump,
				redirect: redirect,
				share: share,
				downloadSummary: downloadSummary,
				media: hasMedia ? media : null,
				btnSettings: btnSettings,
				translations: {
					restartBtn: getTranslation(
						localization,
						"restart-btn",
						messageOverrides,
					),
				},
			},
			true,
		);
	}

	return {
		template: parsedTemplate,
		slideType: slideType,
		hasCondition: Boolean(jump),
	};
}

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
function parseSlides(
	template,
	isForm,
	btnSettings,
	localization,
	slideDelimiter,
	messageOverrides,
) {
	const startSlides = [];
	const bodySlides = [];
	const conditionalEndSlides = [];
	let containsDefaultEndSlide = false;
	let endSlide = "";

	// Split only on standalone delimiter lines (so Markdown table separators like `| :--- |` don't split slides)
	const delimRegex = new RegExp(
		`^[ \\t]*${escapeRegExp(slideDelimiter)}[ \\t]*$`,
		"m",
	);
	const templateSplit = template.split(delimRegex);
	for (let i = 0; i < templateSplit.length; i++) {
		const slide = templateSplit[i];
		const isFirstSlide = i === 0 ? true : false;
		const parsedSlide = parseSlide(
			slide,
			isForm,
			isFirstSlide,
			btnSettings,
			localization,
			messageOverrides,
		);
		if (parsedSlide.slideType === "start") {
			startSlides.push(parsedSlide.template);
		} else if (parsedSlide.slideType === "body") {
			bodySlides.push(parsedSlide.template);
		} else if (parsedSlide.slideType === "end") {
			if (parsedSlide.hasCondition) {
				conditionalEndSlides.push(parsedSlide.template);
			} else {
				containsDefaultEndSlide = true;
				endSlide = parsedSlide.template;
			}
		}
	}

	// Combine the start slides (if any) and body slides
	const slides = startSlides.concat(bodySlides, conditionalEndSlides);

	// Default fallback end slide is always present
	// If no unconditional end slide was provided, use the default content
	if (!containsDefaultEndSlide) {
		endSlide = renderNunjucksTemplate(
			nunjucks,
			endSlideTemplate,
			{
				content: isForm
					? [
							`<div class="fmd-text-center">`,
							`	<h1 class="fmd-h2 fmd-mb-2">${getTranslation(localization, "form-submitted-title", messageOverrides)}</h1>`,
							`	<p class="fmd-fs-lead fmd-mb-1">${getTranslation(localization, "form-submitted-subtitle", messageOverrides)}</p>`,
							`</div>\n`,
						].join("\n")
					: [
							`<div class="fmd-text-center">`,
							`	<h1 class="fmd-h2 fmd-mb-2">${getTranslation(localization, "end-slide-title", messageOverrides)}</h1>`,
							`	<p class="fmd-fs-lead fmd-mb-1">${getTranslation(localization, "end-slide-subtitle", messageOverrides)}</p>`,
							`</div>\n`,
						].join("\n"),
				redirect: "",
				btnSettings: btnSettings,
				translations: {
					restartBtn: getTranslation(
						localization,
						"restart-btn",
						messageOverrides,
					),
				},
			},
			true,
		);
	}
	slides.push(endSlide);

	return slides.join("\n");
}

exports.parseSlide = parseSlide;
exports.parseSlides = parseSlides;
