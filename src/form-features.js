"use strict";

const { escape$1, safeEvalExpression } = require("./helpers");
const { placeholdersAndCallingCodes } = require("./phone-numbers");

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND", "CLP", "ISK"]);

/**
 * Convert an ISO 3166-1 alpha-2 country code ("US", "GB") to its flag emoji.
 *
 * @param {string} code
 * @returns {string}
 */
function isoToFlag(code) {
	if (!code || typeof code !== "string" || code.length !== 2) {
		return "🌐";
	}
	const upper = code.toUpperCase();
	const a = upper.charCodeAt(0);
	const b = upper.charCodeAt(1);
	if (a < 65 || a > 90 || b < 65 || b > 90) {
		return "🌐";
	}
	return String.fromCodePoint(127397 + a, 127397 + b);
}

/**
 * Resolve a readable English country name from an ISO-2 code.
 *
 * @param {string} code
 * @returns {string}
 */
let regionNamesInstance = null;
function getCountryName(code) {
	try {
		if (
			!regionNamesInstance &&
			typeof Intl !== "undefined" &&
			Intl.DisplayNames
		) {
			regionNamesInstance = new Intl.DisplayNames(["en"], { type: "region" });
		}
		if (regionNamesInstance) {
			return regionNamesInstance.of(code.toUpperCase()) || code;
		}
	} catch {
		// Fallback to ISO code
	}
	return code;
}

/* ============================================================================
 * 1. Variables, Scoring & Calculations (@score, @price, custom vars)
 * ========================================================================== */

/**
 * Parse a single calculation rule string such as:
 *   "score += 10 when confirm == 'Yes'"
 *   "price = seats * 29"
 *
 * @param {string} raw
 * @returns {{target: string, op: string, expr: string, when: string}|null}
 */
function parseCalcRule(raw) {
	const str = String(raw || "").trim();
	const match = str.match(
		/^([A-Za-z_][\w]*)\s*(\+=|-=|\*=|\/=|=)\s*(.+?)(?:\s+when\s+(.+))?$/i,
	);
	if (!match) {
		return null;
	}
	return {
		target: match[1].trim(),
		op: match[2].trim(),
		expr: match[3].trim(),
		when: match[4] ? match[4].trim() : "",
	};
}

/**
 * Recalculate all declared variables & slide calculation rules, sync them into
 * `instance.state.variables` and `instance.state.formData`, update live bindings,
 * and refresh any dynamic Payment cards (`data-fmd-amount-var`).
 *
 * @param {Object} instance
 */
function recalculateVariables(instance) {
	const baseFromData =
		instance.state.data &&
		instance.state.data._variables &&
		typeof instance.state.data._variables === "object"
			? instance.state.data._variables
			: {};
	const baseFromOpts =
		instance.options &&
		instance.options.variables &&
		typeof instance.options.variables === "object"
			? instance.options.variables
			: {};

	const vars = {
		...baseFromData,
		...baseFromOpts,
	};

	const slidesWithCalcs = instance.container.querySelectorAll(
		".fmd-slide[data-fmd-calcs]",
	);
	if (Object.keys(vars).length === 0 && slidesWithCalcs.length === 0) {
		return;
	}

	slidesWithCalcs.forEach((slide) => {
		let parsedRules = slide._fmdParsedCalcs;
		if (!parsedRules) {
			let rawRules = [];
			try {
				rawRules = JSON.parse(slide.getAttribute("data-fmd-calcs") || "[]");
			} catch {
				rawRules = [];
			}
			parsedRules = rawRules.map(parseCalcRule).filter(Boolean);
			slide._fmdParsedCalcs = parsedRules;
		}
		for (const rule of parsedRules) {
			const ctx = {
				...instance.state.data,
				...instance.state.formData,
				...vars,
			};
			if (rule.when) {
				if (!Boolean(safeEvalExpression(rule.when, ctx))) {
					continue;
				}
			}

			const evalResult = safeEvalExpression(rule.expr, ctx);
			const rendered =
				evalResult !== undefined && evalResult !== null
					? String(evalResult).trim()
					: "";
			const numVal = Number(rendered);
			const isNum = rendered !== "" && !Number.isNaN(numVal);
			const current = Number(vars[rule.target] || 0);

			if (rule.op === "+=") {
				vars[rule.target] = current + (isNum ? numVal : 0);
			} else if (rule.op === "-=") {
				vars[rule.target] = current - (isNum ? numVal : 0);
			} else if (rule.op === "*=") {
				vars[rule.target] = current * (isNum ? numVal : 1);
			} else if (rule.op === "/=") {
				vars[rule.target] = isNum && numVal !== 0 ? current / numVal : current;
			} else if (rule.op === "=") {
				vars[rule.target] = isNum ? numVal : rendered;
			}
		}
	});

	instance.state.variables = vars;
	for (const [key, val] of Object.entries(vars)) {
		const prev = instance.state.formData[key];
		instance.state.formData[key] = val;
		if (prev !== val) {
			instance.reRenderBindElems(key);
		}
	}

	// Sync dynamic Payment cards bound to a variable via data-fmd-amount-var
	instance.container
		.querySelectorAll(".fmd-payment-card[data-fmd-amount-var]")
		.forEach((card) => {
			const varName = card.getAttribute("data-fmd-amount-var");
			if (!varName || vars[varName] === undefined) {
				return;
			}
			const num = Number(vars[varName]);
			if (Number.isNaN(num)) {
				return;
			}
			const currency = (
				card.getAttribute("data-fmd-currency") || "USD"
			).toUpperCase();
			const formatted = ZERO_DECIMAL_CURRENCIES.has(currency)
				? String(Math.round(Math.max(0, num)))
				: Math.max(0, num).toFixed(2);
			const prevAmount = card.getAttribute("data-fmd-amount");
			const amountChanged = prevAmount !== null && prevAmount !== formatted;
			card.setAttribute("data-fmd-amount", formatted);
			const sym = card.getAttribute("data-fmd-currency-symbol") || "$";
			const priceEl = card.querySelector(".fmd-payment-price");
			if (priceEl) {
				const periodEl = priceEl.querySelector(".fmd-payment-period");
				const periodHtml = periodEl ? periodEl.outerHTML : "";
				priceEl.innerHTML = `${sym}${formatted}${periodHtml}`;
			}
			const checkoutLink = card.querySelector(".fmd-payment-checkout-link");
			if (checkoutLink) {
				const providerLabel =
					card.getAttribute("data-fmd-provider") || "Stripe";
				checkoutLink.textContent = `Pay ${sym}${formatted} with ${providerLabel.charAt(0).toUpperCase() + providerLabel.slice(1)} ↗`;
			}
			const hasLiveStripe = Boolean(
				card.getAttribute("data-fmd-stripe-key") ||
					(instance.options &&
						instance.options.payment &&
						instance.options.payment.stripePublishableKey),
			);
			const confirmBtn = card.querySelector(".fmd-payment-confirm-btn");

			// If amount changed after payment was already confirmed, invalidate the stale receipt
			if (amountChanged && card.classList.contains("fmd-payment-completed")) {
				card.classList.remove("fmd-payment-completed");
				const fieldEl = card.closest(".fmd-form-field");
				const fieldName = fieldEl && fieldEl.getAttribute("data-fmd-name");
				const hidden =
					fieldEl && fieldEl.querySelector(".fmd-form-payment-input");
				const receipt = card.querySelector(".fmd-payment-receipt");
				if (hidden) {
					hidden.value = "";
				}
				if (receipt) {
					receipt.textContent = "";
					receipt.classList.add("fmd-d-none");
				}
				if (fieldName) {
					instance.state.formData[fieldName] = "";
				}
				if (confirmBtn) {
					confirmBtn.disabled = false;
				}
			}

			if (
				confirmBtn &&
				!confirmBtn.disabled &&
				!card.getAttribute("data-fmd-checkout-url")
			) {
				confirmBtn.textContent = hasLiveStripe
					? `Pay ${sym}${formatted}`
					: `Authorize ${sym}${formatted} (Test mode)`;
			}
		});
}

/* ============================================================================
 * 2. Choice Enhancements (Randomize, Inline Other, Exclusive None, Min/Max)
 * ========================================================================== */

/**
 * Re-letter A/B/C key badges inside a choice grid after shuffle or extra options.
 *
 * @param {HTMLElement} field
 */
function reletterChoiceBadges(field) {
	const checks = field.querySelectorAll(".fmd-form-check");
	checks.forEach((check, idx) => {
		const label = check.querySelector(".fmd-form-check-label");
		if (!label || check.classList.contains("fmd-form-img-check")) {
			return;
		}
		let badge = label.querySelector(".fmd-choice-key");
		if (!badge) {
			badge = document.createElement("span");
			badge.className = "fmd-choice-key";
			badge.setAttribute("aria-hidden", "true");
			label.prepend(badge);
		}
		badge.textContent =
			idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
	});
}

/**
 * Initialize choice enhancements: randomize, Other text input,
 * exclusive None option, and min/max selection limits.
 *
 * @param {Object} instance
 */
function initChoiceEnhancements(instance) {
	instance.container
		.querySelectorAll(
			'.fmd-form-field[data-fmd-type="radio"], .fmd-form-field[data-fmd-type="checkbox"]',
		)
		.forEach((field) => {
			if (field.dataset.fmdChoiceEnhInit) {
				return;
			}
			const hasRandomize = field.hasAttribute("data-fmd-randomize");
			const otherLabel = field.getAttribute("data-fmd-other-option");
			const noneLabel = field.getAttribute("data-fmd-none-option");
			const minAttr = field.getAttribute("data-fmd-min-selections");
			const maxAttr = field.getAttribute("data-fmd-max-selections");

			if (!hasRandomize && !otherLabel && !noneLabel && !minAttr && !maxAttr) {
				return;
			}
			field.dataset.fmdChoiceEnhInit = "1";

			const name = field.getAttribute("data-fmd-name");
			const isMultiple = field.getAttribute("data-fmd-type") === "checkbox";
			const grid = field.querySelector(".fmd-check-grid");
			if (!grid) {
				return;
			}

			// 2a. Fisher-Yates randomize existing choice cards (cached per field across language re-inits)
			if (hasRandomize) {
				const items = Array.from(grid.querySelectorAll(".fmd-form-check"));
				if (!instance._choiceOrderCache) {
					instance._choiceOrderCache = {};
				}
				const cacheKey = name || "";
				const cached = cacheKey ? instance._choiceOrderCache[cacheKey] : null;
				if (cached && cached.length === items.length) {
					cached.forEach((origIdx) => {
						if (items[origIdx]) {
							grid.appendChild(items[origIdx]);
						}
					});
				} else {
					const indices = items.map((_, idx) => idx);
					for (let i = indices.length - 1; i > 0; i--) {
						const j = Math.floor(Math.random() * (i + 1));
						[indices[i], indices[j]] = [indices[j], indices[i]];
					}
					if (cacheKey) {
						instance._choiceOrderCache[cacheKey] = indices;
					}
					indices.forEach((origIdx) => {
						grid.appendChild(items[origIdx]);
					});
				}
			}

			// Helper to create an extra choice card (Other or None)
			const appendChoiceCard = (idSuffix, value, labelText, extraClass) => {
				const firstInput = grid.querySelector(".fmd-form-check-input");
				const baseId = firstInput
					? firstInput.id.replace(/-\d+$/, "")
					: `id_${name}`;
				const isDisabled = firstInput ? firstInput.disabled : false;

				const wrap = document.createElement("div");
				wrap.className = `fmd-form-check ${extraClass}`;

				const inp = document.createElement("input");
				inp.name = name;
				inp.id = `${baseId}-${idSuffix}`;
				inp.type = isMultiple ? "checkbox" : "radio";
				inp.className = "fmd-form-str-check-input fmd-form-check-input";
				inp.value = value;
				if (isDisabled) {
					inp.disabled = true;
				}

				const lbl = document.createElement("label");
				lbl.className = "fmd-form-check-label";
				lbl.setAttribute("for", inp.id);
				lbl.appendChild(document.createTextNode(labelText));
				lbl.insertAdjacentHTML(
					"beforeend",
					'<span class="fmd-form-check-mark"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" class="fmd-icon" aria-hidden="true" focusable="false"><path d="M441 103c9.4 9.4 9.4 24.6 0 33.9L177 401c-9.4 9.4-24.6 9.4-33.9 0L7 265c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l119 119L407 103c9.4-9.4 9.4-24.6 0-33.9z"/></svg></span>',
				);

				wrap.appendChild(inp);
				wrap.appendChild(lbl);
				grid.appendChild(wrap);
				return { wrap, inp, lbl };
			};

			// 2b. Inline "Other" option with text input
			let otherInputEl = null;
			let otherTextEl = null;
			if (otherLabel) {
				const { wrap, inp } = appendChoiceCard(
					"other",
					"__other__",
					otherLabel,
					"fmd-form-check-other",
				);
				inp.setAttribute("data-fmd-is-other", "true");
				otherInputEl = inp;

				const textWrap = document.createElement("div");
				textWrap.className = "fmd-other-text-wrap fmd-d-none";
				const textInput = document.createElement("input");
				textInput.type = "text";
				textInput.className = "fmd-form-control fmd-other-text-input";
				textInput.placeholder = "Type your answer...";
				textInput.setAttribute("aria-label", `${otherLabel} text`);
				textWrap.appendChild(textInput);
				wrap.appendChild(textWrap);
				otherTextEl = textInput;

				const syncOtherValue = () => {
					const customVal = textInput.value.trim();
					inp.value = customVal || otherLabel;
					instance.syncChoiceFieldState(field);
					if (customVal) {
						instance.removeFieldErrors(field);
					}
					recalculateVariables(instance);
				};

				textInput.addEventListener("input", syncOtherValue);
				textInput.addEventListener("click", (e) => e.stopPropagation());
				textInput.addEventListener("keydown", (e) => {
					// Stop single-character choice shortcuts while typing in Other,
					// but allow Escape and Enter to work normally.
					if (e.key !== "Escape" && e.key !== "Enter") {
						e.stopPropagation();
					}
				});

				field.addEventListener("change", () => {
					if (inp.checked) {
						textWrap.classList.remove("fmd-d-none");
						textInput.focus();
					} else {
						textWrap.classList.add("fmd-d-none");
					}
					syncOtherValue();
				});
			}

			// 2c. Exclusive "None of the above" option
			let noneInputEl = null;
			if (noneLabel) {
				const { inp } = appendChoiceCard(
					"none",
					noneLabel,
					noneLabel,
					"fmd-form-check-none",
				);
				inp.setAttribute("data-fmd-is-none", "true");
				noneInputEl = inp;

				field.addEventListener("change", (e) => {
					const target = e.target;
					if (!target || !target.classList.contains("fmd-form-check-input")) {
						return;
					}
					const allInputs = Array.from(
						field.querySelectorAll(".fmd-form-check-input"),
					);
					if (target === noneInputEl && noneInputEl.checked) {
						allInputs.forEach((other) => {
							if (other !== noneInputEl && other.checked) {
								other.checked = false;
							}
						});
						if (otherTextEl) {
							const w = otherTextEl.closest(".fmd-other-text-wrap");
							if (w) {
								w.classList.add("fmd-d-none");
							}
						}
					} else if (target !== noneInputEl && target.checked && noneInputEl) {
						noneInputEl.checked = false;
					}
					instance.syncChoiceFieldState(field);
					recalculateVariables(instance);
				});
			}

			// 2d. Min / Max selection limits (checkboxes)
			const minSel = minAttr !== null ? Number(minAttr) : null;
			const maxSel = maxAttr !== null ? Number(maxAttr) : null;
			if (isMultiple && (minSel !== null || maxSel !== null)) {
				let hintText = "";
				if (minSel !== null && maxSel !== null) {
					hintText =
						minSel === maxSel
							? `Choose exactly ${minSel}`
							: `Choose between ${minSel} and ${maxSel}`;
				} else if (minSel !== null) {
					hintText = `Choose at least ${minSel}`;
				} else if (maxSel !== null) {
					hintText = `Choose up to ${maxSel}`;
				}

				if (hintText) {
					let formText = field.querySelector(".fmd-form-text");
					if (!formText) {
						formText = document.createElement("div");
						formText.className = "fmd-form-text";
						const wrapper = field.querySelector(".fmd-check-grid-wrapper");
						if (wrapper) {
							field.insertBefore(formText, wrapper);
						}
					}
					formText.textContent = hintText;
				}

				const enforceMax = () => {
					if (maxSel === null) {
						return;
					}
					const all = Array.from(
						field.querySelectorAll(".fmd-form-check-input"),
					);
					const checkedCount = all.filter(
						(i) => i.checked && i !== noneInputEl,
					).length;
					all.forEach((i) => {
						if (i === noneInputEl) {
							return;
						}
						if (!i.checked && checkedCount >= maxSel) {
							i.disabled = true;
							i.setAttribute("data-fmd-max-locked", "1");
						} else if (i.getAttribute("data-fmd-max-locked") === "1") {
							i.disabled = false;
							i.removeAttribute("data-fmd-max-locked");
						}
					});
				};

				field.addEventListener("change", enforceMax);
				enforceMax();
			}

			// Re-letter A/B/C badges in final visual order
			reletterChoiceBadges(field);

			// Bind newly added inputs to Formsmd formData listener if needed
			if (otherInputEl || noneInputEl) {
				field.addEventListener("change", () => {
					instance.syncChoiceFieldState(field);
					recalculateVariables(instance);
				});
			}
		});
}

/**
 * Validate choice selection limits (minSelections / maxSelections) and required Other text.
 *
 * @param {Object} instance
 * @param {HTMLFormElement} form
 * @param {Array.<HTMLElement>} formFieldsWithError
 * @returns {boolean}
 */
function validateChoiceEnhancements(instance, form, formFieldsWithError) {
	let valid = true;
	form
		.querySelectorAll(
			".fmd-form-field[data-fmd-min-selections], .fmd-form-field[data-fmd-max-selections], .fmd-form-field[data-fmd-other-option]",
		)
		.forEach((field) => {
			if (field.classList.contains("fmd-d-none")) {
				return;
			}
			const name = field.getAttribute("data-fmd-name");
			const errorId = `${instance.getIdPrefix()}id_${name}-error`;
			const checked = Array.from(
				field.querySelectorAll(".fmd-form-check-input:checked"),
			);
			const noneChecked = checked.some(
				(i) => i.getAttribute("data-fmd-is-none") === "true",
			);

			const minAttr = field.getAttribute("data-fmd-min-selections");
			const maxAttr = field.getAttribute("data-fmd-max-selections");

			if (
				!noneChecked &&
				minAttr !== null &&
				checked.length > 0 &&
				checked.length < Number(minAttr)
			) {
				valid = false;
				if (!formFieldsWithError.includes(field)) {
					formFieldsWithError.push(field);
				}
				instance.addFieldError(
					field,
					errorId,
					`Please select at least ${minAttr} options`,
				);
			} else if (
				!noneChecked &&
				minAttr !== null &&
				field.hasAttribute("data-fmd-required") &&
				checked.length < Number(minAttr)
			) {
				valid = false;
				if (!formFieldsWithError.includes(field)) {
					formFieldsWithError.push(field);
				}
				instance.addFieldError(
					field,
					errorId,
					`Please select at least ${minAttr} options`,
				);
			}

			if (
				!noneChecked &&
				maxAttr !== null &&
				checked.length > Number(maxAttr)
			) {
				valid = false;
				if (!formFieldsWithError.includes(field)) {
					formFieldsWithError.push(field);
				}
				instance.addFieldError(
					field,
					errorId,
					`Please select at most ${maxAttr} options`,
				);
			}

			// Validate that inline "Other" option has non-empty text when checked
			const otherInput = field.querySelector(
				'.fmd-form-check-input[data-fmd-is-other="true"]:checked',
			);
			if (otherInput) {
				const otherText = field.querySelector(".fmd-other-text-input");
				if (otherText && otherText.value.trim() === "") {
					valid = false;
					if (!formFieldsWithError.includes(field)) {
						formFieldsWithError.push(field);
					}
					instance.addFieldError(field, errorId, "Please specify your answer");
					otherText.focus();
				}
			}
		});
	return valid;
}

/* ============================================================================
 * 3. Searchable Phone Country Flag Picker (🇺🇸 ⌄ dropdown)
 * ========================================================================== */

// Single shared outside-click listener across all phone flag pickers (prevents leaks)
const activePhonePickers = new Set();
let phonePickerDocListenerAttached = false;

function handlePhonePickerDocClick(e) {
	const path = typeof e.composedPath === "function" ? e.composedPath() : [];
	activePhonePickers.forEach((entry) => {
		if (!entry.wrapper.isConnected) {
			activePhonePickers.delete(entry);
			return;
		}
		if (!path.includes(entry.wrapper) && !entry.wrapper.contains(e.target)) {
			entry.close();
		}
	});
}

/**
 * Upgrade native `.fmd-form-countrycode-select` into a flag + chevron
 * searchable country dropdown while staying synced with the native <select>.
 *
 * @param {Object} instance
 */
function initPhoneFlagPickers(instance) {
	if (!phonePickerDocListenerAttached && typeof document !== "undefined") {
		document.addEventListener("click", handlePhonePickerDocClick);
		phonePickerDocListenerAttached = true;
	}

	instance.container
		.querySelectorAll("select.fmd-form-countrycode-select")
		.forEach((select, pickerIdx) => {
			if (select.closest(".fmd-ui-phone-country")) {
				return;
			}
			const wrapper = document.createElement("div");
			wrapper.className = "fmd-ui-phone-country";
			select.parentNode.insertBefore(wrapper, select);
			wrapper.appendChild(select);
			select.classList.add("fmd-ui-dropdown-native-hidden");
			select.setAttribute("tabindex", "-1");
			select.setAttribute("aria-hidden", "true");

			// Lazily compute options array on first open
			let cachedOptions = null;
			const getOptions = () => {
				if (!cachedOptions) {
					cachedOptions = Array.from(select.options).map((opt) => {
						const rawValue = opt.value || "US +1";
						const code = rawValue.split(" ")[0].trim().toUpperCase() || "US";
						const meta = placeholdersAndCallingCodes[code] || {};
						return {
							rawValue,
							code,
							flag: isoToFlag(code),
							name: getCountryName(code),
							dial: meta.callingCode || rawValue.split(" ")[1] || "",
						};
					});
				}
				return cachedOptions;
			};

			const listId = `${select.id || `fmd_phone_${pickerIdx}`}-listbox`;

			const trigger = document.createElement("button");
			trigger.type = "button";
			trigger.className = "fmd-ui-phone-trigger";
			trigger.setAttribute("aria-haspopup", "listbox");
			trigger.setAttribute("aria-expanded", "false");
			trigger.setAttribute("aria-controls", listId);
			if (select.disabled) {
				trigger.disabled = true;
			}

			const flagSpan = document.createElement("span");
			flagSpan.className = "fmd-ui-phone-flag";
			trigger.appendChild(flagSpan);
			trigger.insertAdjacentHTML(
				"beforeend",
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="fmd-ui-phone-chevron" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
			);

			const panel = document.createElement("div");
			panel.className = "fmd-ui-phone-panel";

			const search = document.createElement("input");
			search.type = "text";
			search.className = "fmd-ui-phone-search";
			search.placeholder = "Search countries...";
			search.setAttribute("role", "combobox");
			search.setAttribute("aria-autocomplete", "list");
			search.setAttribute("aria-expanded", "false");
			search.setAttribute("aria-label", "Search countries");
			search.setAttribute("aria-controls", listId);
			search.setAttribute("autocomplete", "off");
			panel.appendChild(search);

			const list = document.createElement("div");
			list.className = "fmd-ui-phone-list";
			list.id = listId;
			list.setAttribute("role", "listbox");
			panel.appendChild(list);

			wrapper.appendChild(trigger);
			wrapper.appendChild(panel);

			let highlightedIndex = -1;

			const syncTrigger = () => {
				const curRaw = select.value || "US +1";
				const code = curRaw.split(" ")[0].trim().toUpperCase() || "US";
				flagSpan.textContent = isoToFlag(code);
				trigger.setAttribute("aria-label", `Country: ${getCountryName(code)}`);
			};

			const updateHighlight = () => {
				const items = list.querySelectorAll(".fmd-ui-phone-option");
				items.forEach((item, idx) => {
					const active = idx === highlightedIndex;
					item.classList.toggle("fmd-is-highlighted", active);
					if (active) {
						search.setAttribute("aria-activedescendant", item.id);
						if (item.scrollIntoView) {
							item.scrollIntoView({ block: "nearest" });
						}
					}
				});
			};

			const selectOption = (opt) => {
				select.value = opt.rawValue;
				select.dispatchEvent(new Event("input", { bubbles: true }));
				select.dispatchEvent(new Event("change", { bubbles: true }));
				syncTrigger();
				close();
				trigger.focus();
			};

			const renderList = (query) => {
				const options = getOptions();
				const q = (query || "").trim().toLowerCase();
				const filtered = q
					? options.filter(
							(o) =>
								o.name.toLowerCase().includes(q) ||
								o.code.toLowerCase().includes(q) ||
								o.dial.includes(q),
						)
					: options;
				list.innerHTML = "";
				highlightedIndex = filtered.length > 0 ? 0 : -1;
				if (filtered.length === 0) {
					search.removeAttribute("aria-activedescendant");
					return;
				}
				filtered.forEach((opt, idx) => {
					const btn = document.createElement("button");
					btn.type = "button";
					btn.id = `${listId}-opt-${idx}`;
					btn.className = "fmd-ui-phone-option";
					btn.setAttribute("role", "option");
					const isSelected = opt.rawValue === select.value;
					btn.setAttribute("aria-selected", isSelected ? "true" : "false");
					if (isSelected) {
						btn.classList.add("fmd-is-selected");
					}
					if (idx === highlightedIndex) {
						btn.classList.add("fmd-is-highlighted");
						search.setAttribute("aria-activedescendant", btn.id);
					}
					btn.innerHTML = `<span class="fmd-ui-phone-opt-flag">${opt.flag}</span><span class="fmd-ui-phone-opt-name">${escape$1(opt.name, true)}</span><span class="fmd-ui-phone-opt-dial">${escape$1(opt.dial, true)}</span>`;
					btn.addEventListener("click", () => selectOption(opt));
					list.appendChild(btn);
				});
			};

			const open = () => {
				if (trigger.disabled) {
					return;
				}
				search.value = "";
				renderList("");
				wrapper.classList.add("fmd-is-open");
				trigger.setAttribute("aria-expanded", "true");
				search.setAttribute("aria-expanded", "true");
				// Flip panel upward if near bottom of widget mount (crossing Shadow DOM boundary) or viewport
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
					310,
					Math.max(240, panel.offsetHeight || panel.scrollHeight || 300),
				);
				panel.classList.toggle(
					"fmd-panel-flip-up",
					spaceBelow < neededHeight && spaceAbove > spaceBelow,
				);
				search.focus();
			};

			const close = () => {
				wrapper.classList.remove("fmd-is-open");
				panel.classList.remove("fmd-panel-flip-up");
				trigger.setAttribute("aria-expanded", "false");
				search.setAttribute("aria-expanded", "false");
			};

			trigger.addEventListener("click", () => {
				if (wrapper.classList.contains("fmd-is-open")) {
					close();
				} else {
					open();
				}
			});

			wrapper.addEventListener("keydown", (e) => {
				if (e.key === "Escape" && wrapper.classList.contains("fmd-is-open")) {
					e.preventDefault();
					e.stopPropagation();
					close();
					trigger.focus();
				}
			});

			search.addEventListener("input", () => renderList(search.value));
			search.addEventListener("keydown", (e) => {
				const items = list.querySelectorAll(".fmd-ui-phone-option");
				if (e.key === "ArrowDown") {
					e.preventDefault();
					e.stopPropagation();
					if (items.length > 0) {
						highlightedIndex = (highlightedIndex + 1) % items.length;
						updateHighlight();
					}
				} else if (e.key === "ArrowUp") {
					e.preventDefault();
					e.stopPropagation();
					if (items.length > 0) {
						highlightedIndex =
							(highlightedIndex - 1 + items.length) % items.length;
						updateHighlight();
					}
				} else if (e.key === "Enter") {
					e.preventDefault();
					e.stopPropagation();
					if (highlightedIndex >= 0 && items[highlightedIndex]) {
						items[highlightedIndex].click();
					}
				} else if (e.key === "Escape") {
					e.preventDefault();
					e.stopPropagation();
					close();
					trigger.focus();
				} else {
					e.stopPropagation();
				}
			});

			const entry = { wrapper, close };
			activePhonePickers.add(entry);
			if (typeof instance.registerCleanup === "function") {
				instance.registerCleanup(() => {
					activePhonePickers.delete(entry);
				});
			}

			select.addEventListener("change", syncTrigger);
			syncTrigger();
		});
}

/* ============================================================================
 * 4. Time-to-complete estimate on Welcome Screen
 * ========================================================================== */

/**
 * Render subtle "⏱ Takes X min" caption under the Start button.
 *
 * @param {Object} instance
 */
function initTimeEstimates(instance) {
	const totalQuestions = instance.container.querySelectorAll(
		".fmd-slide:not(.fmd-end-slide) .fmd-form-field",
	).length;

	instance.container
		.querySelectorAll(".fmd-slide[data-fmd-time-estimate]")
		.forEach((slide) => {
			if (slide.querySelector(".fmd-time-estimate")) {
				return;
			}
			const raw = slide.getAttribute("data-fmd-time-estimate") || "";
			let text = raw;
			if (raw.toLowerCase() === "auto") {
				if (totalQuestions <= 2) {
					text = "Takes 30 sec";
				} else {
					const mins = Math.max(1, Math.round(totalQuestions * 0.25));
					text = `Takes ${mins} min`;
				}
			}
			const controls = slide.querySelector(".fmd-next-controls");
			if (!controls || !text) {
				return;
			}
			const el = document.createElement("div");
			el.className = "fmd-time-estimate";
			el.innerHTML =
				'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
			const span = document.createElement("span");
			span.textContent = text;
			el.appendChild(span);
			controls.insertAdjacentElement("afterend", el);
		});
}

/* ============================================================================
 * 5. Automatic Drop-off / Partial Submission Capture
 * ========================================================================== */

/**
 * Automatically beacon partial form progress on page leave / tab hide
 * when `options.autoSavePartial` is enabled and at least one field is answered.
 *
 * @param {Object} instance
 */
function initAutoPartialCapture(instance) {
	if (!instance.options || !instance.options.autoSavePartial) {
		return;
	}
	if (instance._autoPartialBound) {
		return;
	}
	instance._autoPartialBound = true;

	let lastSentSnapshot = "";

	const sendPartial = () => {
		const postUrl = instance.state.settings["post-url"];
		if (!postUrl || !instance._hasUserInput) {
			return;
		}
		const activeSlide = instance.container.querySelector(".fmd-slide-active");
		if (activeSlide && activeSlide.classList.contains("fmd-end-slide")) {
			return;
		}
		const varKeys = new Set(Object.keys(instance.state.variables || {}));
		const hiddenKeys = new Set(Object.keys(instance.state.hiddenFields || {}));
		const answeredFields = Object.entries(instance.state.formData).filter(
			([k, v]) =>
				!varKeys.has(k) &&
				!hiddenKeys.has(k) &&
				!k.endsWith("CountryCode") &&
				v !== undefined &&
				v !== null &&
				v !== "" &&
				!(Array.isArray(v) && v.length === 0),
		);
		if (answeredFields.length === 0) {
			return;
		}
		const entries = Object.entries(instance.state.formData).filter(
			([, v]) =>
				v !== undefined &&
				v !== null &&
				v !== "" &&
				!(Array.isArray(v) && v.length === 0),
		);
		const snapshot = JSON.stringify(entries);
		if (snapshot === lastSentSnapshot) {
			return;
		}
		lastSentSnapshot = snapshot;

		const fd = new FormData();
		for (const [k, v] of entries) {
			if (Array.isArray(v)) {
				v.forEach((item) => fd.append(k, String(item)));
			} else if (typeof v === "object") {
				fd.append(k, JSON.stringify(v));
			} else {
				fd.append(k, String(v));
			}
		}
		fd.append("_partial", "true");
		fd.append("_end", "");
		fd.append("_rid", instance.getOrCreateResponseId());
		fd.append("_submitted", new Date().toUTCString());

		if (typeof navigator !== "undefined" && navigator.sendBeacon) {
			try {
				if (navigator.sendBeacon(postUrl, fd) !== false) {
					return;
				}
			} catch {
				// Fall through to keepalive fetch
			}
		}
		try {
			fetch(postUrl, {
				method: "POST",
				body: fd,
				keepalive: true,
			}).catch(() => {});
		} catch {
			// Ignore unload errors
		}
	};

	instance._sendAutoPartial = sendPartial;

	const onVisibilityChange = () => {
		if (document.visibilityState === "hidden") {
			sendPartial();
		}
	};

	window.addEventListener("pagehide", sendPartial);
	document.addEventListener("visibilitychange", onVisibilityChange);

	if (typeof instance.registerCleanup === "function") {
		instance.registerCleanup(() => {
			window.removeEventListener("pagehide", sendPartial);
			document.removeEventListener("visibilitychange", onVisibilityChange);
			instance._autoPartialBound = false;
		});
	}
}

/* ============================================================================
 * 6. Form Gating (Close Date, Response Cap, Password Gate)
 * ========================================================================== */

/**
 * Check closeAfter / maxResponses / password gates before rendering the form.
 * Returns `true` if a gate screen was rendered (caller should pause normal render
 * until `onUnlock` is invoked).
 *
 * @param {Object} instance
 * @param {Function} onUnlock
 * @returns {boolean}
 */
function applyFormGating(instance, onUnlock) {
	const opts = instance.options || {};
	if (instance._gateUnlocked) {
		return false;
	}

	let isClosed = false;
	let closedReason = "";

	// Check duplicate submission guard
	if (opts.preventDuplicateSubmissions) {
		try {
			let idPrefix =
				instance.state && instance.state.settings && instance.state.settings.id
					? `${instance.state.settings.id}:`
					: "";
			if (!idPrefix && typeof instance._template === "string") {
				const idMatch = instance._template.match(
					/^\s*#!\s*id\s*=\s*([a-zA-Z][\w:.-]*)/m,
				);
				if (idMatch && idMatch[1]) {
					idPrefix = `${idMatch[1]}:`;
				}
			}
			const dupKey = `formsmd:${idPrefix}${window.location.hostname}${window.location.pathname}submitted`;
			if (localStorage.getItem(dupKey) === "1") {
				isClosed = true;
				closedReason =
					opts.duplicateSubmissionMessage ||
					"You have already submitted a response to this form.";
			}
		} catch {
			// Ignore storage errors
		}
	}

	// Check close date
	if (!isClosed && opts.closeAfter) {
		const closeDate =
			opts.closeAfter instanceof Date
				? opts.closeAfter
				: new Date(opts.closeAfter);
		if (
			!Number.isNaN(closeDate.getTime()) &&
			Date.now() >= closeDate.getTime()
		) {
			isClosed = true;
			closedReason =
				opts.closedMessage || "This form is no longer accepting responses.";
		}
	}

	// Check response limit
	if (
		!isClosed &&
		typeof opts.maxResponses === "number" &&
		typeof opts.currentResponses === "number" &&
		opts.currentResponses >= opts.maxResponses
	) {
		isClosed = true;
		closedReason =
			opts.closedMessage ||
			"This form has reached its maximum number of responses.";
	}

	const getBodyHost = () => {
		if (opts.isFullPage) {
			return instance.container.querySelector(".fmd-body") || document.body;
		}
		let root = instance.container.querySelector(".fmd-root");
		if (!root) {
			root = document.createElement("div");
			root.className = "fmd-root fmd-root-inline";
			root.innerHTML = '<div class="fmd-body"></div>';
			instance.container.innerHTML = "";
			instance.container.appendChild(root);
		}
		return root.querySelector(".fmd-body") || root;
	};

	if (isClosed) {
		const host = getBodyHost();
		const title = escape$1(opts.closedTitle || "This form is now closed", true);
		const safeReason = escape$1(closedReason, true);
		host.innerHTML = `
			<div class="fmd-main">
				<div class="fmd-main-container">
					<div class="fmd-gate-screen" role="status">
						<div class="fmd-gate-icon" aria-hidden="true">
							<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
						</div>
						<h1 class="fmd-gate-title">${title}</h1>
						<p class="fmd-gate-subtitle">${safeReason}</p>
					</div>
				</div>
			</div>
		`;
		return true;
	}

	if (opts.password) {
		const host = getBodyHost();
		const promptTitle = escape$1(
			opts.passwordPrompt || "This form is password protected",
			true,
		);
		host.innerHTML = `
			<div class="fmd-main">
				<div class="fmd-main-container">
					<form class="fmd-gate-screen fmd-gate-password-form" novalidate>
						<div class="fmd-gate-icon" aria-hidden="true">
							<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
						</div>
						<h1 class="fmd-gate-title">${promptTitle}</h1>
						<p class="fmd-gate-subtitle">Enter the password to continue.</p>
						<div class="fmd-gate-input-wrap">
							<input type="password" class="fmd-form-control fmd-gate-password-input" placeholder="Enter password..." autocomplete="current-password">
						</div>
						<div class="fmd-gate-error fmd-d-none" role="alert">Incorrect password. Please try again.</div>
						<div class="fmd-gate-actions">
							<button type="submit" class="fmd-btn fmd-btn-accent fmd-gate-submit-btn">Unlock</button>
						</div>
					</form>
				</div>
			</div>
		`;

		const gateForm = host.querySelector(".fmd-gate-password-form");
		const pwInput = host.querySelector(".fmd-gate-password-input");
		const errEl = host.querySelector(".fmd-gate-error");
		setTimeout(() => {
			if (pwInput && pwInput.isConnected) {
				pwInput.focus();
			}
		}, 20);

		gateForm.addEventListener("submit", async (e) => {
			e.preventDefault();
			const entered = pwInput.value;
			let ok = false;
			if (typeof opts.password === "function") {
				try {
					ok = Boolean(await opts.password(entered));
				} catch {
					ok = false;
				}
			} else {
				ok = entered === String(opts.password);
			}
			if (ok) {
				instance._gateUnlocked = true;
				onUnlock();
			} else {
				errEl.classList.remove("fmd-d-none");
				pwInput.focus();
				pwInput.select();
			}
		});

		return true;
	}

	return false;
}

/* ============================================================================
 * 7. Hidden Fields & URL Prefill Extraction
 * ========================================================================== */

/**
 * Resolve hidden fields from template setting (`#! hidden-fields = utm_source, ref`),
 * `options.hiddenFields` (array, key/value map, or `true` for all query params),
 * and current `window.location.search`, populating `instance.state.hiddenFields`,
 * `instance.state.data`, and `instance.state.formData`.
 *
 * @param {Object} instance
 * @returns {Object.<string, string>}
 */
function resolveHiddenFields(instance) {
	const opts = instance.options || {};
	const settings = instance.state.settings || {};
	const hidden = {};
	const blocked = new Set(["__proto__", "constructor", "prototype"]);

	const isSafeKey = (k) =>
		typeof k === "string" &&
		/^[a-zA-Z_$][a-zA-Z0-9_$-]*$/.test(k) &&
		!blocked.has(k) &&
		!(k in Object.prototype);

	// Collect allowed names and default values
	const declaredNames = new Set();
	if (typeof settings["hidden-fields"] === "string") {
		settings["hidden-fields"]
			.split(",")
			.map((s) => s.trim())
			.filter(isSafeKey)
			.forEach((s) => declaredNames.add(s));
	}

	let captureAll = false;
	if (opts.hiddenFields === true) {
		captureAll = true;
	} else if (Array.isArray(opts.hiddenFields)) {
		opts.hiddenFields
			.map((s) => String(s || "").trim())
			.filter(isSafeKey)
			.forEach((s) => declaredNames.add(s));
	} else if (opts.hiddenFields && typeof opts.hiddenFields === "object") {
		for (const [k, v] of Object.entries(opts.hiddenFields)) {
			if (isSafeKey(k)) {
				declaredNames.add(k);
				if (v !== undefined && v !== null) {
					hidden[k] = String(v);
				}
			}
		}
	}

	// Overlay matching URL query parameters (supporting both bare `key` and `${id}:key`)
	if (typeof window !== "undefined" && window.location) {
		const urlParams = new URLSearchParams(window.location.search || "");
		const formId = settings.id || "";
		for (const [rawKey, val] of urlParams.entries()) {
			let key = rawKey;
			if (formId && rawKey.startsWith(`${formId}:`)) {
				key = rawKey.slice(formId.length + 1);
			}
			if (!isSafeKey(key)) {
				continue;
			}
			if (captureAll || declaredNames.has(key)) {
				hidden[key] = val;
			}
		}
	}

	// Ensure declared hidden fields without values exist as empty string
	for (const name of declaredNames) {
		if (!Object.prototype.hasOwnProperty.call(hidden, name)) {
			hidden[name] = "";
		}
	}

	// Store in state.hiddenFields ONLY (never inject raw URL strings into Nunjucks/Markdown!).
	// Runtime values are applied safely via innerText by applyHiddenFieldsToState().
	instance.state.hiddenFields = hidden;
	return hidden;
}

/**
 * Apply resolved hidden fields safely into `state.formData` and live bind spans
 * (using `innerText`, never Markdown/HTML parsing), without overwriting existing
 * form inputs or declared template variables.
 *
 * @param {Object} instance
 */
function applyHiddenFieldsToState(instance) {
	const hidden = instance.state.hiddenFields || {};
	const declaredVars =
		instance.state.data &&
		instance.state.data._variables &&
		typeof instance.state.data._variables === "object"
			? instance.state.data._variables
			: {};
	const optVars =
		instance.options &&
		instance.options.variables &&
		typeof instance.options.variables === "object"
			? instance.options.variables
			: {};

	for (const [k, v] of Object.entries(hidden)) {
		// Never allow URL query params to clobber real form inputs or declared variables
		if (
			Object.prototype.hasOwnProperty.call(instance.state.fieldTypes, k) ||
			Object.prototype.hasOwnProperty.call(declaredVars, k) ||
			Object.prototype.hasOwnProperty.call(optVars, k)
		) {
			continue;
		}
		instance.state.formData[k] = v;
		instance.reRenderBindElems(k);
	}
}

/* ============================================================================
 * 8. Analytics Lifecycle Hooks (Callbacks, CustomEvents & GTM dataLayer)
 * ========================================================================== */

/**
 * Emit a structured analytics event to `options.analytics` callbacks,
 * `window.dataLayer` (when enabled), and a `CustomEvent` on the container.
 *
 * @param {Object} instance
 * @param {"start"|"question_view"|"question_answer"|"dropoff"|"submit"} eventType
 * @param {Object} payload
 */
function emitAnalyticsEvent(instance, eventType, payload) {
	const analytics =
		instance.options && typeof instance.options.analytics === "object"
			? instance.options.analytics
			: null;
	const fullPayload = {
		formId: (instance.state.settings && instance.state.settings.id) || "",
		timestamp: Date.now(),
		...(payload || {}),
	};

	const callbackMap = {
		start: "onFormStart",
		question_view: "onQuestionView",
		question_answer: "onQuestionAnswer",
		dropoff: "onDropOff",
		submit: "onSubmit",
	};
	const cbName = callbackMap[eventType];
	if (analytics && cbName && typeof analytics[cbName] === "function") {
		try {
			analytics[cbName](fullPayload);
		} catch (err) {
			console.error(`[ANALYTICS] ${cbName} error:`, err);
		}
	}

	if (
		analytics &&
		analytics.dataLayer &&
		typeof window !== "undefined" &&
		Array.isArray(window.dataLayer)
	) {
		try {
			// Redact raw PII (formData, field values, hiddenFields) from GTM dataLayer unless explicitly opted in
			let dlPayload = fullPayload;
			if (!analytics.includePii) {
				const { formData, value, hiddenFields, ...safeRest } = fullPayload;
				dlPayload = safeRest;
				if (formData && typeof formData === "object") {
					dlPayload.answeredFieldCount = Object.keys(formData).length;
				}
				if (value !== undefined) {
					dlPayload.hasValue = Boolean(
						value !== "" &&
							value !== null &&
							!(Array.isArray(value) && value.length === 0),
					);
				}
				if (hiddenFields && typeof hiddenFields === "object") {
					dlPayload.hiddenFieldKeys = Object.keys(hiddenFields);
				}
			}
			window.dataLayer.push({
				event: `fmd_${eventType}`,
				...dlPayload,
			});
		} catch {
			// Ignore dataLayer push failures
		}
	}

	if (
		instance.container &&
		typeof instance.container.dispatchEvent === "function" &&
		typeof CustomEvent === "function"
	) {
		try {
			const domEventName = `fmd:${eventType.replace(/_/g, "-")}`;
			instance.container.dispatchEvent(
				new CustomEvent(domEventName, { detail: fullPayload, bubbles: true }),
			);
		} catch {
			// Ignore dispatch errors
		}
	}
}

/**
 * Initialize analytics drop-off listener on pagehide/visibilitychange.
 *
 * @param {Object} instance
 */
function initAnalyticsTracking(instance) {
	if (instance._analyticsBound) {
		return;
	}
	instance._analyticsBound = true;
	// Preserve existing session analytics state across live language switches
	if (!instance._analyticsState) {
		instance._analyticsState = {
			startedAt: Date.now(),
			slideEnteredAt: Date.now(),
			started: false,
			submitted: false,
			dropoffSent: false,
			lastSlideIndex: 0,
			lastQuestion: "",
		};
	}

	const emitDropOffIfNeeded = () => {
		const st = instance._analyticsState;
		if (!st || st.submitted || st.dropoffSent || !instance._hasUserInput) {
			return;
		}
		const varKeys = new Set(Object.keys(instance.state.variables || {}));
		const hiddenKeys = new Set(Object.keys(instance.state.hiddenFields || {}));
		const answeredCount = Object.entries(instance.state.formData || {}).filter(
			([k, v]) =>
				!varKeys.has(k) &&
				!hiddenKeys.has(k) &&
				!k.endsWith("CountryCode") &&
				v !== undefined &&
				v !== null &&
				v !== "" &&
				!(Array.isArray(v) && v.length === 0),
		).length;
		if (answeredCount === 0) {
			return;
		}
		st.dropoffSent = true;
		emitAnalyticsEvent(instance, "dropoff", {
			slideIndex: st.lastSlideIndex,
			lastQuestion: st.lastQuestion,
			answeredCount,
			totalTimeMs: Date.now() - st.startedAt,
		});
	};

	window.addEventListener("pagehide", emitDropOffIfNeeded);

	if (typeof instance.registerCleanup === "function") {
		instance.registerCleanup(() => {
			window.removeEventListener("pagehide", emitDropOffIfNeeded);
			instance._analyticsBound = false;
		});
	}
}

/* ============================================================================
 * 9. End-Screen Extras (Social Share, Copy Link, Download Response Summary)
 * ========================================================================== */

/**
 * Build a plain-text summary of the respondent's answers using slide question labels.
 *
 * @param {Object} instance
 * @returns {string}
 */
function buildResponseSummaryText(instance) {
	const title =
		(instance.state.settings && instance.state.settings.title) ||
		"Form Response Summary";
	const lines = [title, "=".repeat(Math.min(60, title.length)), ""];
	lines.push(`Submitted: ${new Date().toLocaleString()}`);
	lines.push("");

	const seen = new Set();
	instance.container.querySelectorAll(".fmd-form-field").forEach((field) => {
		const namedEl = field.querySelector("[name]");
		const name =
			field.getAttribute("data-fmd-name") ||
			(namedEl && namedEl.getAttribute("name")) ||
			"";
		if (!name || seen.has(name)) {
			return;
		}
		seen.add(name);
		const val = instance.state.formData[name];
		if (
			val === undefined ||
			val === null ||
			val === "" ||
			(Array.isArray(val) && val.length === 0)
		) {
			return;
		}
		const qEl = field.querySelector(".fmd-form-question");
		let label = name;
		if (qEl) {
			const clone = qEl.cloneNode(true);
			clone
				.querySelectorAll(".fmd-question-counter, .fmd-visually-hidden, sup")
				.forEach((el) => el.remove());
			label = clone.textContent.trim() || name;
		}
		const formatted = Array.isArray(val)
			? val.join(", ")
			: typeof val === "object"
				? JSON.stringify(val)
				: String(val);
		lines.push(`${label}`);
		lines.push(`  ${formatted}`);
		lines.push("");
	});

	return lines.join("\n").trim() + "\n";
}

/**
 * Render social share buttons, copy-link button, and/or download-summary button
 * on end slides when configured via directives (`@@ share`, `@@ download-summary`)
 * or `options.endScreen`.
 *
 * @param {Object} instance
 */
function initEndScreenExtras(instance) {
	const endOpts =
		instance.options && typeof instance.options.endScreen === "object"
			? instance.options.endScreen
			: {};

	instance.container.querySelectorAll(".fmd-end-slide").forEach((slide) => {
		if (slide.querySelector(".fmd-end-extras")) {
			return;
		}
		const rawShare = slide.getAttribute("data-fmd-share") || "";
		let shareList = [];
		if (rawShare) {
			shareList =
				rawShare === "true"
					? ["copy", "twitter", "linkedin", "email"]
					: rawShare
							.split(",")
							.map((s) => s.trim().toLowerCase())
							.filter(Boolean);
		} else if (endOpts.share) {
			shareList = Array.isArray(endOpts.share)
				? endOpts.share.map((s) => String(s).toLowerCase())
				: ["copy", "twitter", "linkedin", "email"];
		}

		const showDownload =
			slide.getAttribute("data-fmd-download-summary") === "true" ||
			Boolean(endOpts.downloadSummary);

		if (shareList.length === 0 && !showDownload) {
			return;
		}

		const extras = document.createElement("div");
		extras.className = "fmd-end-extras";

		if (showDownload) {
			const dlBtn = document.createElement("button");
			dlBtn.type = "button";
			dlBtn.className = "fmd-btn fmd-end-action-btn fmd-end-download-btn";
			dlBtn.innerHTML =
				'<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Download my responses</span>';
			dlBtn.addEventListener("click", () => {
				const text = buildResponseSummaryText(instance);
				const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
				const url = URL.createObjectURL(blob);
				const a = document.createElement("a");
				const base =
					(instance.state.settings && instance.state.settings.id) || "response";
				a.href = url;
				a.download = `${base}-summary.txt`;
				document.body.appendChild(a);
				a.click();
				a.remove();
				setTimeout(() => {
					try {
						URL.revokeObjectURL(url);
					} catch {
						// Ignore
					}
				}, 500);
			});
			extras.appendChild(dlBtn);
		}

		if (shareList.length > 0) {
			// Default shareUrl strips query params so hidden fields / UTMs / PII aren't leaked
			const defaultShareUrl =
				typeof window !== "undefined" && window.location
					? `${window.location.origin}${window.location.pathname}`
					: "";
			const shareUrl = endOpts.shareUrl || defaultShareUrl;
			const shareText =
				endOpts.shareText ||
				(instance.state.settings && instance.state.settings.title) ||
				"Check out this form";
			const encodedUrl = encodeURIComponent(shareUrl);
			const encodedText = encodeURIComponent(shareText);

			const shareBar = document.createElement("div");
			shareBar.className = "fmd-end-share-bar";
			shareBar.setAttribute("role", "group");
			shareBar.setAttribute("aria-label", "Share");

			for (const channel of shareList) {
				if (channel === "copy") {
					const copyBtn = document.createElement("button");
					copyBtn.type = "button";
					copyBtn.className = "fmd-btn fmd-end-action-btn fmd-end-share-copy";
					copyBtn.textContent = "Copy link";
					copyBtn.addEventListener("click", () => {
						const flash = (msg) => {
							copyBtn.textContent = msg;
							setTimeout(() => {
								copyBtn.textContent = "Copy link";
							}, 2000);
						};
						if (navigator.clipboard && navigator.clipboard.writeText) {
							navigator.clipboard
								.writeText(shareUrl)
								.then(() => flash("Copied!"))
								.catch(() => flash("Copy failed"));
						} else {
							flash("Copy unavailable");
						}
					});
					shareBar.appendChild(copyBtn);
				} else if (channel === "twitter" || channel === "x") {
					const a = document.createElement("a");
					a.className = "fmd-btn fmd-end-action-btn";
					a.href = `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`;
					a.target = "_blank";
					a.rel = "noopener noreferrer";
					a.textContent = "Share on X";
					shareBar.appendChild(a);
				} else if (channel === "linkedin") {
					const a = document.createElement("a");
					a.className = "fmd-btn fmd-end-action-btn";
					a.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
					a.target = "_blank";
					a.rel = "noopener noreferrer";
					a.textContent = "LinkedIn";
					shareBar.appendChild(a);
				} else if (channel === "email") {
					const a = document.createElement("a");
					a.className = "fmd-btn fmd-end-action-btn";
					a.href = `mailto:?subject=${encodedText}&body=${encodedUrl}`;
					a.textContent = "Email";
					shareBar.appendChild(a);
				}
			}
			extras.appendChild(shareBar);
		}

		const grid = slide.querySelector(".fmd-grid");
		if (grid) {
			grid.appendChild(extras);
		}
	});
}

/* ============================================================================
 * 10. Anti-Spam Providers (Cloudflare Turnstile & hCaptcha)
 * ========================================================================== */

function loadExternalScriptOnce(id, src) {
	return new Promise((resolve, reject) => {
		if (typeof document === "undefined") {
			resolve();
			return;
		}
		const existing = document.getElementById(id);
		if (existing) {
			if (existing.dataset.fmdLoaded === "1") {
				resolve();
			} else {
				existing.addEventListener("load", () => resolve(), { once: true });
				existing.addEventListener("error", (e) => reject(e), { once: true });
			}
			return;
		}
		const script = document.createElement("script");
		script.id = id;
		script.src = src;
		script.async = true;
		script.defer = true;
		script.addEventListener("load", () => {
			script.dataset.fmdLoaded = "1";
			resolve();
		});
		script.addEventListener("error", (e) => reject(e));
		document.head.appendChild(script);
	});
}

/**
 * Mount Cloudflare Turnstile and/or hCaptcha slots inside the final form slide
 * when `options.turnstile.siteKey` or `options.hcaptcha.siteKey` is configured.
 *
 * @param {Object} instance
 */
function initAntiSpamWidgets(instance) {
	const opts = instance.options || {};
	const hasTurnstile = Boolean(opts.turnstile && opts.turnstile.siteKey);
	const hasHcaptcha = Boolean(opts.hcaptcha && opts.hcaptcha.siteKey);
	if (!hasTurnstile && !hasHcaptcha) {
		return;
	}

	const formSlides = instance.container.querySelectorAll("form.fmd-slide");
	const targetSlide =
		formSlides.length > 0 ? formSlides[formSlides.length - 1] : null;
	const targetControls = targetSlide
		? targetSlide.querySelector(".fmd-next-controls")
		: null;

	instance._antiSpamState = {
		turnstileToken: "",
		turnstileWidgetId: null,
		hcaptchaToken: "",
		hcaptchaWidgetId: null,
	};

	if (hasTurnstile) {
		const slot = document.createElement("div");
		slot.className = "fmd-captcha-slot fmd-turnstile-slot";
		if (targetControls) {
			targetControls.insertAdjacentElement("beforebegin", slot);
		} else {
			instance.container.appendChild(slot);
		}
		const mountTurnstile = () => {
			if (window.turnstile && slot.isConnected && instance._antiSpamState) {
				instance._antiSpamState.turnstileWidgetId = window.turnstile.render(
					slot,
					{
						"sitekey": opts.turnstile.siteKey,
						"theme": opts.turnstile.theme || "auto",
						"size": opts.turnstile.size || "normal",
						"callback": (token) => {
							if (instance._antiSpamState) {
								instance._antiSpamState.turnstileToken = token || "";
							}
						},
						"expired-callback": () => {
							if (instance._antiSpamState) {
								instance._antiSpamState.turnstileToken = "";
							}
						},
					},
				);
			}
		};
		if (typeof window !== "undefined" && window.turnstile) {
			mountTurnstile();
		} else {
			loadExternalScriptOnce(
				"fmd-turnstile-script",
				"https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
			)
				.then(mountTurnstile)
				.catch((err) => console.error("Turnstile failed to load:", err));
		}
	}

	if (hasHcaptcha) {
		const slot = document.createElement("div");
		slot.className = "fmd-captcha-slot fmd-hcaptcha-slot";
		if (targetControls) {
			targetControls.insertAdjacentElement("beforebegin", slot);
		} else {
			instance.container.appendChild(slot);
		}
		const mountHcaptcha = () => {
			if (window.hcaptcha && slot.isConnected && instance._antiSpamState) {
				instance._antiSpamState.hcaptchaWidgetId = window.hcaptcha.render(
					slot,
					{
						"sitekey": opts.hcaptcha.siteKey,
						"theme": opts.hcaptcha.theme || "light",
						"size": opts.hcaptcha.size || "normal",
						"callback": (token) => {
							if (instance._antiSpamState) {
								instance._antiSpamState.hcaptchaToken = token || "";
							}
						},
						"expired-callback": () => {
							if (instance._antiSpamState) {
								instance._antiSpamState.hcaptchaToken = "";
							}
						},
					},
				);
			}
		};
		if (typeof window !== "undefined" && window.hcaptcha) {
			mountHcaptcha();
		} else {
			loadExternalScriptOnce(
				"fmd-hcaptcha-script",
				"https://js.hcaptcha.com/1/api.js?render=explicit",
			)
				.then(mountHcaptcha)
				.catch((err) => console.error("hCaptcha failed to load:", err));
		}
	}
	if (typeof instance.registerCleanup === "function") {
		instance.registerCleanup(() => {
			const st = instance._antiSpamState;
			if (!st) {
				return;
			}
			if (
				st.turnstileWidgetId !== null &&
				st.turnstileWidgetId !== undefined &&
				typeof window !== "undefined" &&
				window.turnstile &&
				typeof window.turnstile.remove === "function"
			) {
				try {
					window.turnstile.remove(st.turnstileWidgetId);
				} catch {
					// Ignore
				}
			}
			if (
				st.hcaptchaWidgetId !== null &&
				st.hcaptchaWidgetId !== undefined &&
				typeof window !== "undefined" &&
				window.hcaptcha &&
				typeof window.hcaptcha.remove === "function"
			) {
				try {
					window.hcaptcha.remove(st.hcaptchaWidgetId);
				} catch {
					// Ignore
				}
			}
			instance._antiSpamState = null;
		});
	}
}

/**
 * Reset single-use Turnstile / hCaptcha tokens after a POST attempt so retries
 * never submit a stale/already-spent token.
 *
 * @param {Object} instance
 */
function resetAntiSpamWidgets(instance) {
	const st = instance._antiSpamState;
	if (!st) {
		return;
	}
	st.turnstileToken = "";
	st.hcaptchaToken = "";
	if (
		st.turnstileWidgetId !== null &&
		st.turnstileWidgetId !== undefined &&
		typeof window !== "undefined" &&
		window.turnstile &&
		typeof window.turnstile.reset === "function"
	) {
		try {
			window.turnstile.reset(st.turnstileWidgetId);
		} catch {
			// Ignore
		}
	}
	if (
		st.hcaptchaWidgetId !== null &&
		st.hcaptchaWidgetId !== undefined &&
		typeof window !== "undefined" &&
		window.hcaptcha &&
		typeof window.hcaptcha.reset === "function"
	) {
		try {
			window.hcaptcha.reset(st.hcaptchaWidgetId);
		} catch {
			// Ignore
		}
	}
}

/**
 * Append Turnstile and/or hCaptcha response tokens to a submission FormData.
 * Only attaches tokens on final submissions (`isFinal === true`).
 *
 * @param {Object} instance
 * @param {FormData} formData
 * @param {boolean} [isFinal]
 * @returns {Promise<void>}
 */
async function collectAntiSpamTokens(instance, formData, isFinal) {
	if (isFinal === false) {
		return;
	}
	const opts = instance.options || {};
	const st = instance._antiSpamState || {};

	if (opts.turnstile && opts.turnstile.siteKey) {
		let token = st.turnstileToken || "";
		if (
			!token &&
			typeof window !== "undefined" &&
			window.turnstile &&
			st.turnstileWidgetId !== null &&
			st.turnstileWidgetId !== undefined &&
			typeof window.turnstile.getResponse === "function"
		) {
			try {
				token = window.turnstile.getResponse(st.turnstileWidgetId) || "";
			} catch {
				// Ignore
			}
		}
		formData.append(opts.turnstile.fieldName || "cf-turnstile-response", token);
	}

	if (opts.hcaptcha && opts.hcaptcha.siteKey) {
		let token = st.hcaptchaToken || "";
		if (
			!token &&
			typeof window !== "undefined" &&
			window.hcaptcha &&
			st.hcaptchaWidgetId !== null &&
			st.hcaptchaWidgetId !== undefined &&
			typeof window.hcaptcha.getResponse === "function"
		) {
			try {
				token = window.hcaptcha.getResponse(st.hcaptchaWidgetId) || "";
			} catch {
				// Ignore
			}
		}
		formData.append(opts.hcaptcha.fieldName || "h-captcha-response", token);
	}
}

exports.isoToFlag = isoToFlag;
exports.recalculateVariables = recalculateVariables;
exports.initChoiceEnhancements = initChoiceEnhancements;
exports.validateChoiceEnhancements = validateChoiceEnhancements;
exports.initPhoneFlagPickers = initPhoneFlagPickers;
exports.initTimeEstimates = initTimeEstimates;
exports.initAutoPartialCapture = initAutoPartialCapture;
exports.applyFormGating = applyFormGating;
exports.resolveHiddenFields = resolveHiddenFields;
exports.applyHiddenFieldsToState = applyHiddenFieldsToState;
exports.emitAnalyticsEvent = emitAnalyticsEvent;
exports.initAnalyticsTracking = initAnalyticsTracking;
exports.buildResponseSummaryText = buildResponseSummaryText;
exports.initEndScreenExtras = initEndScreenExtras;
exports.initAntiSpamWidgets = initAntiSpamWidgets;
exports.collectAntiSpamTokens = collectAntiSpamTokens;
exports.resetAntiSpamWidgets = resetAntiSpamWidgets;
exports.loadExternalScriptOnce = loadExternalScriptOnce;
