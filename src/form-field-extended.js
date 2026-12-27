// Modified from Forms.md (Apache-2.0) by bkhmko (2026)
"use strict";

const {
	isNumeric,
	isSafeUrl,
	renderNunjucksTemplate,
	unescape,
} = require("./helpers");
var nunjucks = require("nunjucks");

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND", "CLP", "ISK"]);

/**
 * Helper to split comma-separated list items with optional quoted values.
 *
 * @param {string} raw
 * @returns {Array.<{value: string, label: string}>}
 */
function parseListItems(raw) {
	const items = [];
	for (let item of raw.split(",")) {
		item = unescape(item.trim()).replace(/%2C/gi, ",");
		if (!item) {
			continue;
		}
		let itemValue = item;
		let itemLabel = item;
		itemLabel = itemLabel.replace(/"\s*(.*?)\s*"/s, function (match, content) {
			itemValue = content;
			return "";
		});
		items.push({ value: itemValue.trim(), label: itemLabel.trim() });
	}
	return items;
}

/**
 * Inject validation attributes into a start tag (<div ...> or <fieldset ...>).
 *
 * @param {string} startTag
 * @param {string} attrs
 * @returns {string}
 */
function injectStartTagAttrs(startTag, attrs) {
	const idx = startTag.indexOf(" ");
	const closeIdx = startTag.indexOf(">");
	const insertAt = idx !== -1 && idx < closeIdx ? idx : closeIdx;
	return `${startTag.slice(0, insertAt)} ${attrs}${startTag.slice(insertAt)}`;
}

/* ============================================================================
 * 1. Address field
 * ========================================================================== */

const addressFieldTemplate = `
{{ startTag }}
	<legend class="fmd-form-question">
		{{ validParams.question | safe }}
	</legend>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<input
		type="hidden"
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-json-input fmd-address-value"
		value=""
	>
	<div class="fmd-address-grid">
		<div class="fmd-address-field fmd-address-full">
			<label class="fmd-address-label" for="{{ inputId }}-street">Address{% if required %}*{% endif %}</label>
			<input
				type="text"
				name="{{ name }}Street"
				id="{{ inputId }}-street"
				class="fmd-form-control fmd-address-part"
				data-fmd-address-part="street"
				placeholder="65 Hansen Way"
				autocomplete="address-line1"
				{% if required %}required{% endif %}
				{% if validParams.disabled %}disabled{% endif %}
				{% if validParams.autofocus %}data-fmd-autofocus{% endif %}
			>
		</div>
		{% if not validParams.hideaddress2 %}
		<div class="fmd-address-field fmd-address-full">
			<label class="fmd-address-label" for="{{ inputId }}-street2">Address line 2</label>
			<input
				type="text"
				name="{{ name }}Street2"
				id="{{ inputId }}-street2"
				class="fmd-form-control fmd-address-part"
				data-fmd-address-part="street2"
				placeholder="Apartment 4"
				autocomplete="address-line2"
				{% if validParams.disabled %}disabled{% endif %}
			>
		</div>
		{% endif %}
		<div class="fmd-address-field">
			<label class="fmd-address-label" for="{{ inputId }}-city">City/Town{% if required %}*{% endif %}</label>
			<input
				type="text"
				name="{{ name }}City"
				id="{{ inputId }}-city"
				class="fmd-form-control fmd-address-part"
				data-fmd-address-part="city"
				placeholder="Palo Alto"
				autocomplete="address-level2"
				{% if required %}required{% endif %}
				{% if validParams.disabled %}disabled{% endif %}
			>
		</div>
		<div class="fmd-address-field">
			<label class="fmd-address-label" for="{{ inputId }}-state">State/Region/Province{% if required %}*{% endif %}</label>
			<input
				type="text"
				name="{{ name }}State"
				id="{{ inputId }}-state"
				class="fmd-form-control fmd-address-part"
				data-fmd-address-part="state"
				placeholder="California"
				autocomplete="address-level1"
				{% if required %}required{% endif %}
				{% if validParams.disabled %}disabled{% endif %}
			>
		</div>
		<div class="fmd-address-field">
			<label class="fmd-address-label" for="{{ inputId }}-zip">Zip/Post code{% if required %}*{% endif %}</label>
			<input
				type="text"
				name="{{ name }}Zip"
				id="{{ inputId }}-zip"
				class="fmd-form-control fmd-address-part"
				data-fmd-address-part="zip"
				placeholder="94304"
				autocomplete="postal-code"
				{% if required %}required{% endif %}
				{% if validParams.disabled %}disabled{% endif %}
			>
		</div>
		<div class="fmd-address-field">
			<label class="fmd-address-label" for="{{ inputId }}-country">Country{% if required %}*{% endif %}</label>
			<input
				type="text"
				name="{{ name }}Country"
				id="{{ inputId }}-country"
				class="fmd-form-control fmd-address-part"
				data-fmd-address-part="country"
				placeholder="United States"
				value="{{ validParams.defaultcountry }}"
				autocomplete="country-name"
				{% if required %}required{% endif %}
				{% if validParams.disabled %}disabled{% endif %}
			>
		</div>
	</div>
</fieldset>
`;

/**
 * Create a structured address form field.
 */
function createAddressField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		true,
	);
	validParams.defaultcountry = "";

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "hideaddress2" && value) {
			validParams[key] = value;
		} else if (key === "defaultcountry" && value && typeof value === "string") {
			validParams[key] = value;
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="address"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, addressFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
	});
}

/* ============================================================================
 * 2. Slider field
 * ========================================================================== */

const sliderFieldTemplate = `
{{ startTag }}
	<label class="fmd-form-question" for="{{ inputId }}">
		{{ validParams.question | safe }}
	</label>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<div class="fmd-slider-wrapper" data-fmd-unit="{{ validParams.unit }}" data-fmd-unit-end="{{ validParams.unitend }}">
		<div class="fmd-slider-value-row">
			<div class="fmd-slider-value-pill">
				{% if validParams.unit %}<span class="fmd-slider-unit">{{ validParams.unit }}</span>{% endif %}
				<input
					type="text"
					inputmode="decimal"
					class="fmd-slider-value-input"
					id="{{ inputId }}-badge"
					aria-label="Enter a value"
					placeholder="Enter a value"
					value="{{ validParams.value }}"
					{% if validParams.disabled %}disabled{% endif %}
				>
				{% if validParams.unitend %}<span class="fmd-slider-unit-end">{{ validParams.unitend }}</span>{% endif %}
			</div>
		</div>
		<input
			name="{{ name }}"
			id="{{ inputId }}"
			type="range"
			class="fmd-form-slider-input"
			min="{{ validParams.min }}"
			max="{{ validParams.max }}"
			step="{{ validParams.step }}"
			value="{{ validParams.value }}"
			{% if validParams.disabled %}disabled{% endif %}
			{% if validParams.autofocus %}data-fmd-autofocus{% endif %}
		>
		<div class="fmd-slider-labels">
			<span>{% if validParams.labelstart %}{{ validParams.labelstart }}{% else %}{{ validParams.unit }}{{ validParams.min }}{{ validParams.unitend }}{% endif %}</span>
			<span>{% if validParams.labelend %}{{ validParams.labelend }}{% else %}{{ validParams.unit }}{{ validParams.max }}{{ validParams.unitend }}{% endif %}</span>
		</div>
	</div>
</div>
`;

/**
 * Create a slider range form field.
 */
function createSliderField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		false,
	);
	validParams.min = 0;
	validParams.max = 100;
	validParams.step = 1;
	validParams.unit = "";
	validParams.unitend = "";
	validParams.labelstart = "";
	validParams.labelend = "";

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "min" && isNumeric(value)) {
			validParams[key] = Number(value);
		} else if (key === "max" && isNumeric(value)) {
			validParams[key] = Number(value);
		} else if (key === "step" && isNumeric(value)) {
			validParams[key] = Number(value);
		} else if (key === "value" && isNumeric(value)) {
			validParams[key] = Number(value);
		} else if (key === "unit" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "unitend" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "labelstart" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "labelend" && typeof value === "string") {
			validParams[key] = value;
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	if (validParams.value === undefined) {
		validParams.value = Math.round((validParams.min + validParams.max) / 2);
	}

	const validationAttrs = `data-fmd-name="${name}" data-fmd-type="slider"`;
	return renderNunjucksTemplate(nunjucks, sliderFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
	});
}

/* ============================================================================
 * 3. Ranking field
 * ========================================================================== */

const rankingFieldTemplate = `
{{ startTag }}
	<legend class="fmd-form-question">
		{{ validParams.question | safe }}
	</legend>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<div class="fmd-ranking-caption">Drag and drop to rank options</div>
	<input
		type="hidden"
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-ranking-input"
		value="{{ defaultOrder }}"
	>
	<ol class="fmd-ranking-list" role="list">
		{% for choice in validParams.choices %}
		<li
			class="fmd-ranking-item"
			tabindex="0"
			draggable="{% if validParams.disabled %}false{% else %}true{% endif %}"
			data-fmd-rank-value="{{ choice.value }}"
		>
			<select
				class="fmd-ranking-select"
				aria-label="Rank for {{ choice.label }}"
				{% if validParams.disabled %}disabled{% endif %}
			>
				{% for opt in validParams.choices %}
				<option value="{{ loop.index }}"{% if loop.index == loop.parent.index %} selected{% endif %}>{{ loop.index }}</option>
				{% endfor %}
			</select>
			<span class="fmd-ranking-label">{{ choice.label }}</span>
			<span class="fmd-ranking-grip" aria-hidden="true">
				<svg xmlns="http://www.w3.org/2000/svg" width="12" height="16" viewBox="0 0 12 16" fill="currentColor"><circle cx="3.5" cy="3" r="1.25"/><circle cx="8.5" cy="3" r="1.25"/><circle cx="3.5" cy="8" r="1.25"/><circle cx="8.5" cy="8" r="1.25"/><circle cx="3.5" cy="13" r="1.25"/><circle cx="8.5" cy="13" r="1.25"/></svg>
			</span>
		</li>
		{% endfor %}
	</ol>
</fieldset>
`;

/**
 * Create a drag-and-drop ranking form field.
 */
function createRankingField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		true,
	);
	validParams.choices = [];

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "choices" && value && typeof value === "string") {
			validParams.choices = parseListItems(value);
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="ranking"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, rankingFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
		defaultOrder: validParams.choices.map((c) => c.value).join(","),
	});
}

/* ============================================================================
 * 4. Matrix field
 * ========================================================================== */

const matrixFieldTemplate = `
{{ startTag }}
	<legend class="fmd-form-question">
		{{ validParams.question | safe }}
	</legend>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<input
		type="hidden"
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-matrix-value"
		value="{}"
	>
	<div class="fmd-matrix-wrapper">
		<table class="fmd-matrix-table">
			<thead>
				<tr>
					<th scope="col" class="fmd-matrix-corner"></th>
					{% for col in validParams.columns %}
					<th scope="col" class="fmd-matrix-col-header">{{ col.label }}</th>
					{% endfor %}
				</tr>
			</thead>
			<tbody>
				{% for row in validParams.rows %}
				{% set rowIdx = loop.index0 %}
				<tr class="fmd-matrix-row" data-fmd-matrix-row="{{ row.value }}">
					<th scope="row" class="fmd-matrix-row-header">{{ row.label }}</th>
					{% for col in validParams.columns %}
					<td class="fmd-matrix-cell">
						<label class="fmd-matrix-choice" aria-label="{{ row.label }}: {{ col.label }}">
							<input
								type="{% if validParams.multiple %}checkbox{% else %}radio{% endif %}"
								name="{{ name }}__row_{{ rowIdx }}"
								class="fmd-matrix-input"
								data-fmd-matrix-field="{{ name }}"
								data-fmd-row="{{ row.value }}"
								value="{{ col.value }}"
								{% if validParams.disabled %}disabled{% endif %}
							>
							<span class="fmd-matrix-indicator{% if validParams.multiple %} fmd-matrix-indicator-square{% endif %}"></span>
						</label>
					</td>
					{% endfor %}
				</tr>
				{% endfor %}
			</tbody>
		</table>
	</div>
</fieldset>
`;

/**
 * Create a matrix grid form field.
 */
function createMatrixField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		true,
	);
	validParams.rows = [];
	validParams.columns = [];

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "multiple" && value) {
			validParams[key] = value;
		} else if (key === "rows" && value && typeof value === "string") {
			validParams.rows = parseListItems(value);
		} else if (key === "columns" && value && typeof value === "string") {
			validParams.columns = parseListItems(value);
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="matrix"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, matrixFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
	});
}

/* ============================================================================
 * 5. Signature pad field
 * ========================================================================== */

const signatureFieldTemplate = `
{{ startTag }}
	<label class="fmd-form-question" for="{{ inputId }}">
		{{ validParams.question | safe }}
	</label>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<input
		type="hidden"
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-signature-input"
		value=""
	>
	<div class="fmd-signature-container{% if validParams.disabled %} fmd-disabled{% endif %}" data-fmd-sig-mode="type">
		<div class="fmd-signature-tabs" role="tablist" aria-label="Signature input mode">
			<button type="button" role="tab" id="{{ inputId }}-tab-type" aria-controls="{{ inputId }}-panel-type" aria-selected="true" class="fmd-signature-tab fmd-is-active" data-fmd-sig-tab="type"{% if validParams.disabled %} disabled{% endif %}>
				<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
				<span>Type</span>
			</button>
			<button type="button" role="tab" id="{{ inputId }}-tab-draw" aria-controls="{{ inputId }}-panel-draw" aria-selected="false" class="fmd-signature-tab" data-fmd-sig-tab="draw"{% if validParams.disabled %} disabled{% endif %}>
				<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>
				<span>Draw</span>
			</button>
			<button type="button" role="tab" id="{{ inputId }}-tab-upload" aria-controls="{{ inputId }}-panel-upload" aria-selected="false" class="fmd-signature-tab" data-fmd-sig-tab="upload"{% if validParams.disabled %} disabled{% endif %}>
				<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
				<span>Upload</span>
			</button>
		</div>
		<div class="fmd-signature-box">
			<div id="{{ inputId }}-panel-type" role="tabpanel" aria-labelledby="{{ inputId }}-tab-type" class="fmd-signature-panel fmd-signature-panel-type">
				<span class="fmd-signature-type-label">Type your name</span>
				<input
					type="text"
					class="fmd-signature-type-input"
					aria-label="Type your signature"
					placeholder=""
					autocomplete="name"
					{% if validParams.disabled %}disabled{% endif %}
				>
			</div>
			<div id="{{ inputId }}-panel-draw" role="tabpanel" aria-labelledby="{{ inputId }}-tab-draw" class="fmd-signature-panel fmd-signature-panel-draw fmd-d-none">
				<canvas class="fmd-signature-canvas" width="680" height="180" aria-label="Signature drawing area"></canvas>
				<span class="fmd-signature-placeholder" aria-hidden="true">{{ validParams.placeholder }}</span>
			</div>
			<div id="{{ inputId }}-panel-upload" role="tabpanel" aria-labelledby="{{ inputId }}-tab-upload" class="fmd-signature-panel fmd-signature-panel-upload fmd-d-none">
				<label class="fmd-signature-upload-label">
					<input type="file" class="fmd-signature-upload-input" accept="image/*"{% if validParams.disabled %} disabled{% endif %}>
					<span>Choose signature image</span>
				</label>
				<img class="fmd-signature-upload-preview fmd-d-none" alt="Uploaded signature preview">
			</div>
			<div class="fmd-signature-baseline" aria-hidden="true"></div>
			{% if not validParams.disabled %}
			<button type="button" class="fmd-signature-clear-btn fmd-d-none">Clear</button>
			{% endif %}
		</div>
		<div class="fmd-signature-footnote">You'll be able to review the terms and conditions before submitting your signature.</div>
	</div>
</div>
`;

/**
 * Create a canvas signature pad form field.
 */
function createSignatureField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		false,
	);
	validParams.placeholder = "Sign here";

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "placeholder" && value && typeof value === "string") {
			validParams[key] = value;
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="signature"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, signatureFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
	});
}

/* ============================================================================
 * 6 & 7. Video & Audio Answer fields (MediaRecorder + upload fallback)
 * ========================================================================== */

const mediaFieldTemplate = `
{{ startTag }}
	<legend class="fmd-form-question">
		{{ validParams.question | safe }}
	</legend>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<div
		class="fmd-media-recorder{% if validParams.disabled %} fmd-disabled{% endif %}"
		data-fmd-media-mode="{{ mode }}"
		data-fmd-max-duration="{{ validParams.maxduration }}"
	>
		<button type="button" class="fmd-media-trigger-btn"{% if validParams.disabled %} disabled{% endif %}>
			{% if mode == "video" %}
			<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
			<span>Add video answer</span>
			{% else %}
			<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
			<span>Add audio answer</span>
			{% endif %}
		</button>
		<div class="fmd-media-panel fmd-d-none">
			<div class="fmd-media-stage">
				{% if mode == "video" %}
				<video class="fmd-media-live fmd-d-none" autoplay muted playsinline></video>
				<video class="fmd-media-playback fmd-d-none" controls playsinline></video>
				{% else %}
				<canvas class="fmd-audio-waveform fmd-d-none" width="600" height="120"></canvas>
				<audio class="fmd-media-playback fmd-d-none" controls></audio>
				{% endif %}
				<div class="fmd-media-idle">
					<div class="fmd-media-icon" aria-hidden="true">
						{% if mode == "video" %}
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
						{% else %}
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
						{% endif %}
					</div>
					<div class="fmd-media-idle-text">
						Record {% if mode == "video" %}a video{% else %}an audio{% endif %} answer (up to {{ validParams.maxduration }}s)
					</div>
				</div>
				<div class="fmd-media-timer fmd-d-none">
					<span class="fmd-media-rec-dot"></span>
					<span class="fmd-media-timer-text">00:00 / {{ maxDurationFormatted }}</span>
				</div>
			</div>
			<div class="fmd-media-controls">
				<button type="button" class="fmd-btn fmd-btn-accent fmd-media-start-btn"{% if validParams.disabled %} disabled{% endif %}>
					Start recording
				</button>
				<button type="button" class="fmd-btn fmd-btn-accent fmd-media-stop-btn fmd-d-none">
					Stop recording
				</button>
				<button type="button" class="fmd-media-retake-btn fmd-d-none">
					Retake
				</button>
				<label class="fmd-media-upload-fallback">
					<input
						type="file"
						name="{{ name }}"
						id="{{ inputId }}"
						class="fmd-media-file-input"
						accept="{% if mode == 'video' %}video/*{% else %}audio/*{% endif %}"
						{% if validParams.disabled %}disabled{% endif %}
					>
					<span>Or upload {% if mode == "video" %}video{% else %}audio{% endif %}</span>
				</label>
				<button type="button" class="fmd-media-cancel-btn">Cancel</button>
			</div>
			<div class="fmd-media-status" aria-live="polite"></div>
		</div>
	</div>
</fieldset>
`;

/**
 * Create a video or audio recording form field.
 */
function createMediaField(
	name,
	mode,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		true,
	);
	validParams.maxduration = 120;

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "maxduration" && isNumeric(value)) {
			validParams[key] = Math.max(5, Math.min(600, Math.round(Number(value))));
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	const mins = String(Math.floor(validParams.maxduration / 60)).padStart(
		2,
		"0",
	);
	const secs = String(validParams.maxduration % 60).padStart(2, "0");

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="media" data-fmd-media-mode="${mode}"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, mediaFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		mode: mode,
		required: required,
		validParams: validParams,
		maxDurationFormatted: `${mins}:${secs}`,
	});
}

/* ============================================================================
 * 8. Payment block (Checkout redirect or test-mode confirmation — no raw PAN)
 * ========================================================================== */

const paymentFieldTemplate = `
{{ startTag }}
	<legend class="fmd-form-question">
		{{ validParams.question | safe }}
	</legend>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<input
		type="hidden"
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-payment-input"
		value=""
	>
	<div
		class="fmd-payment-card{% if validParams.disabled %} fmd-disabled{% endif %}"
		data-fmd-amount="{{ validParams.amount }}"
		{% if validParams.amountvar %}data-fmd-amount-var="{{ validParams.amountvar }}"{% endif %}
		data-fmd-currency="{{ validParams.currency }}"
		data-fmd-currency-symbol="{{ currencySymbol }}"
		data-fmd-provider="{{ validParams.provider }}"
		data-fmd-checkout-url="{{ validParams.checkouturl }}"
		{% if validParams.stripekey %}data-fmd-stripe-key="{{ validParams.stripekey }}"{% endif %}
		{% if validParams.intenturl %}data-fmd-intent-url="{{ validParams.intenturl }}"{% endif %}
	>
		<div class="fmd-payment-header">
			<div>
				<div class="fmd-payment-item">{{ validParams.itemname }}</div>
				<div class="fmd-payment-provider">Secured via {{ providerLabel }}{% if validParams.recurring %} · Recurring {{ validParams.recurring }}{% endif %}</div>
			</div>
			<div class="fmd-payment-price">
				{{ currencySymbol }}{{ validParams.amount }}{% if validParams.recurring %}<span class="fmd-payment-period">/{{ validParams.recurring }}</span>{% endif %}
			</div>
		</div>
		<div class="fmd-payment-body">
			<div class="fmd-payment-stripe-mount fmd-d-none"></div>
			<div class="fmd-payment-error fmd-d-none" role="alert"></div>
			<div class="fmd-payment-actions">
				{% if validParams.checkouturl %}
				<a href="{{ validParams.checkouturl }}" target="_blank" rel="noopener noreferrer" class="fmd-btn fmd-btn-accent fmd-payment-checkout-link">
					Pay {{ currencySymbol }}{{ validParams.amount }} with {{ providerLabel }} ↗
				</a>
				<button type="button" class="fmd-payment-confirm-btn">I've completed payment</button>
				{% else %}
				<button type="button" class="fmd-btn fmd-btn-accent fmd-payment-confirm-btn"{% if validParams.disabled %} disabled{% endif %}>
					Authorize {{ currencySymbol }}{{ validParams.amount }} (Test mode)
				</button>
				{% endif %}
			</div>
			<div class="fmd-payment-receipt fmd-d-none" aria-live="polite"></div>
		</div>
	</div>
</fieldset>
`;

/**
 * Create a payment checkout form field.
 */
function createPaymentField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		true,
	);
	validParams.amount = "0.00";
	validParams.amountvar = "";
	validParams.currency = "USD";
	validParams.itemname = "Order total";
	validParams.provider = "stripe";
	validParams.recurring = "";
	validParams.checkouturl = "";
	validParams.stripekey = "";
	validParams.intenturl = "";

	let rawAmount = 0;
	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "amount" && isNumeric(value)) {
			rawAmount = Number(value);
		} else if (key === "amountvar" && typeof value === "string") {
			validParams[key] = value.trim();
		} else if (key === "currency" && typeof value === "string") {
			validParams[key] = value.toUpperCase();
		} else if (key === "itemname" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "provider" && typeof value === "string") {
			validParams[key] = value.toLowerCase();
		} else if (key === "recurring" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "checkouturl" && typeof value === "string") {
			validParams[key] = isSafeUrl(value) ? value : "";
		} else if (key === "stripekey" && typeof value === "string") {
			validParams[key] = value.trim();
		} else if (key === "intenturl" && typeof value === "string") {
			validParams[key] = isSafeUrl(value) ? value.trim() : "";
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}
	validParams.amount = ZERO_DECIMAL_CURRENCIES.has(validParams.currency)
		? String(Math.round(rawAmount))
		: rawAmount.toFixed(2);

	const symbols = {
		USD: "$",
		EUR: "€",
		GBP: "£",
		JPY: "¥",
		CAD: "CA$",
		AUD: "A$",
	};
	const currencySymbol =
		symbols[validParams.currency] || `${validParams.currency} `;
	const providerLabels = {
		stripe: "Stripe",
		paypal: "PayPal",
		demo: "Test Checkout",
	};
	const providerLabel =
		providerLabels[validParams.provider] || validParams.provider;

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="payment"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, paymentFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
		currencySymbol: currencySymbol,
		providerLabel: providerLabel,
	});
}

/* ============================================================================
 * 9. Scheduling field (Calendly / Cal.com / Google Calendar embed OR native slot picker)
 * ========================================================================== */

const schedulingFieldTemplate = `
{{ startTag }}
	<legend class="fmd-form-question">
		{{ validParams.question | safe }}
	</legend>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<input
		type="hidden"
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-scheduling-input"
		value=""
	>
	{% if validParams.url %}
	<div class="fmd-schedule-embed-card">
		<iframe
			src="{{ validParams.url }}"
			class="fmd-schedule-iframe"
			title="Schedule a meeting"
			loading="lazy"
		></iframe>
		<div class="fmd-schedule-embed-footer">
			<label class="fmd-schedule-confirm-check">
				<input type="checkbox" class="fmd-schedule-embed-confirm">
				<span>I've booked my time slot</span>
			</label>
			<a href="{{ validParams.url }}" target="_blank" rel="noopener noreferrer">Open in new tab ↗</a>
		</div>
	</div>
	{% else %}
	<div
		class="fmd-schedule-picker{% if validParams.disabled %} fmd-disabled{% endif %}"
		data-fmd-duration="{{ validParams.duration }}"
		data-fmd-slots="{{ validParams.slots }}"
		{% if validParams.provider %}data-fmd-schedule-provider="{{ validParams.provider }}"{% endif %}
		{% if validParams.slotsurl %}data-fmd-slots-url="{{ validParams.slotsurl }}"{% endif %}
		{% if validParams.bookurl %}data-fmd-book-url="{{ validParams.bookurl }}"{% endif %}
	>
		<div class="fmd-schedule-meta">
			<span class="fmd-schedule-duration">{{ validParams.duration }} min meeting</span>
			<span class="fmd-schedule-tz"></span>
		</div>
		<div class="fmd-schedule-panes">
			<div class="fmd-schedule-dates" role="listbox" aria-label="Select a date"></div>
			<div class="fmd-schedule-times" role="listbox" aria-label="Select a time"></div>
		</div>
		<div class="fmd-schedule-selected fmd-d-none" aria-live="polite"></div>
	</div>
	{% endif %}
</fieldset>
`;

/**
 * Create a scheduling / booking form field.
 */
function createSchedulingField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		true,
	);
	validParams.url = "";
	validParams.duration = 30;
	validParams.slots = "09:00 AM,10:30 AM,01:00 PM,02:30 PM,04:00 PM";
	validParams.provider = "";
	validParams.slotsurl = "";
	validParams.bookurl = "";

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "url" && typeof value === "string") {
			validParams[key] = isSafeUrl(value) ? value : "";
		} else if (key === "duration" && isNumeric(value)) {
			validParams[key] = Math.max(5, Math.round(Number(value)));
		} else if (key === "slots" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "provider" && typeof value === "string") {
			validParams[key] = value.toLowerCase();
		} else if (key === "slotsurl" && typeof value === "string") {
			validParams[key] = isSafeUrl(value) ? value.trim() : "";
		} else if (key === "bookurl" && typeof value === "string") {
			validParams[key] = isSafeUrl(value) ? value.trim() : "";
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="scheduling"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, schedulingFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
	});
}

/* ============================================================================
 * 10. AI Follow-up ("Clarify with AI") field
 * ========================================================================== */

const aiFollowupTemplate = `
{{ startTag }}
	<label class="fmd-form-question fmd-ai-question" for="{{ inputId }}">
		{{ validParams.question | safe }}
	</label>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<div class="fmd-ai-loading fmd-d-none" aria-live="polite">
		<span class="fmd-ai-shimmer"></span>
		<span>Tailoring follow-up question…</span>
	</div>
	<textarea
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-str-input fmd-form-control fmd-ai-textarea"
		placeholder="{{ validParams.placeholder }}"
		{% if required %}required{% endif %}
		{% if validParams.disabled %}disabled{% endif %}
		{% if validParams.autofocus %}data-fmd-autofocus{% endif %}
	></textarea>
	<div class="fmd-ai-hint"><strong>Enter ↵</strong> for a new line · <strong>Cmd/Ctrl + Enter</strong> to continue</div>
</div>
`;

/**
 * Create a "Clarify with AI" dynamic follow-up form field.
 */
function createAIFollowupField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		false,
	);
	validParams.placeholder = "Type your answer here...";
	validParams.sourcefield = "";
	validParams.endpoint = "";
	validParams.prompt = "";

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "placeholder" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "sourcefield" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "endpoint" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "prompt" && typeof value === "string") {
			validParams[key] = value;
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="ai-followup" data-fmd-source-field="${validParams.sourcefield}" data-fmd-ai-endpoint="${validParams.endpoint}" data-fmd-ai-prompt="${validParams.prompt.replace(/"/g, "&quot;")}"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, aiFollowupTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
	});
}

/* ============================================================================
 * 11. Google Drive Picker field (Google Picker API + Drive URL / file fallback)
 * ========================================================================== */

const googleDriveFieldTemplate = `
{{ startTag }}
	<legend class="fmd-form-question">
		{{ validParams.question | safe }}
	</legend>
	{% if validParams.description %}
	<p class="fmd-form-description">
		{{ validParams.description }}
	</p>
	{% endif %}
	<input
		type="hidden"
		name="{{ name }}"
		id="{{ inputId }}"
		class="fmd-form-gdrive-input"
		value=""
	>
	<div
		class="fmd-gdrive-card{% if validParams.disabled %} fmd-disabled{% endif %}"
		data-fmd-client-id="{{ validParams.clientid }}"
		data-fmd-api-key="{{ validParams.apikey }}"
		data-fmd-app-id="{{ validParams.appid }}"
	>
		<div class="fmd-gdrive-top">
			<button type="button" class="fmd-btn fmd-btn-accent fmd-gdrive-pick-btn"{% if validParams.disabled %} disabled{% endif %}>
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="fmd-icon fmd-me-2" aria-hidden="true"><path d="M12 2L2 19h20L12 2z"/><path d="M7.5 19L15 6"/><path d="M16.5 19H2"/></svg>
				Select from Google Drive
			</button>
			<span class="fmd-gdrive-or">or paste a Drive link below</span>
		</div>
		<div class="fmd-gdrive-url-row">
			<input
				type="url"
				class="fmd-form-control fmd-gdrive-url-input"
				placeholder="https://drive.google.com/file/d/..."
				{% if validParams.disabled %}disabled{% endif %}
			>
		</div>
		<div class="fmd-gdrive-selected fmd-d-none" aria-live="polite"></div>
	</div>
</fieldset>
`;

/**
 * Create a Google Drive Picker form field.
 */
function createGoogleDriveField(
	name,
	required,
	parsedAttrs,
	params,
	formDelimiter,
	id,
	localization,
	formFieldSetup,
) {
	const { startTag, validParams, restParams } = formFieldSetup(
		required,
		parsedAttrs,
		params,
		formDelimiter,
		localization,
		true,
	);
	validParams.clientid = "";
	validParams.apikey = "";
	validParams.appid = "";

	for (const [key, value] of Object.entries(restParams)) {
		if (key === "disabled" && value) {
			validParams[key] = value;
		} else if (key === "clientid" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "apikey" && typeof value === "string") {
			validParams[key] = value;
		} else if (key === "appid" && typeof value === "string") {
			validParams[key] = value;
		} else {
			console.warn(
				`[FORM-FIELDS] "${name}": "${key} = ${value}" is not a valid parameter`,
			);
		}
	}

	let validationAttrs = `data-fmd-name="${name}" data-fmd-type="google-drive"`;
	if (required) {
		validationAttrs += " data-fmd-required";
	}

	return renderNunjucksTemplate(nunjucks, googleDriveFieldTemplate, {
		startTag: injectStartTagAttrs(startTag, validationAttrs),
		name: name,
		inputId: id !== "" ? `${id}:id_${name}` : `id_${name}`,
		required: required,
		validParams: validParams,
	});
}

exports.createAddressField = createAddressField;
exports.createSliderField = createSliderField;
exports.createRankingField = createRankingField;
exports.createMatrixField = createMatrixField;
exports.createSignatureField = createSignatureField;
exports.createMediaField = createMediaField;
exports.createPaymentField = createPaymentField;
exports.createSchedulingField = createSchedulingField;
exports.createAIFollowupField = createAIFollowupField;
exports.createGoogleDriveField = createGoogleDriveField;
