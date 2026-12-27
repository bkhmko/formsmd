"use strict";

/**
 * Embed Widget Modes:
 *   - FormsmdWidget.popup(template, options)   -> Centered modal overlay
 *   - FormsmdWidget.slider(template, options)  -> Slide-in drawer (left/right)
 *   - FormsmdWidget.sidetab(template, options) -> Fixed vertical edge tab + drawer
 *   - FormsmdWidget.popover(template, options) -> Floating bottom-right bubble + card
 */

let widgetSeq = 0;

// Shared stack of open widgets so Escape closes ONLY the top-most widget,
// Tab traps focus inside modal widgets, and body scroll lock is ref-counted.
const openWidgetStack = [];
let savedBodyOverflow = null;
let widgetDocKeydownAttached = false;

const FOCUSABLE_SELECTOR =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableIn(container) {
	return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
		(el) => {
			if (
				el.offsetParent === null &&
				getComputedStyle(el).position !== "fixed"
			) {
				return false;
			}
			return (
				!el.closest(".fmd-d-none") &&
				!el.closest(".fmd-slide:not(.fmd-slide-active)")
			);
		},
	);
}

function syncBodyScrollLock() {
	if (typeof document === "undefined" || !document.body) {
		return;
	}
	const hasModal = openWidgetStack.some((w) => w.isModal);
	if (hasModal) {
		if (savedBodyOverflow === null) {
			savedBodyOverflow = document.body.style.overflow || "";
			document.body.style.overflow = "hidden";
		}
	} else if (savedBodyOverflow !== null) {
		document.body.style.overflow = savedBodyOverflow;
		savedBodyOverflow = null;
	}
}

function handleWidgetDocKeydown(e) {
	if (openWidgetStack.length === 0) {
		return;
	}
	const top = openWidgetStack[openWidgetStack.length - 1];
	if (!top || !top.root.isConnected) {
		openWidgetStack.pop();
		syncBodyScrollLock();
		return;
	}

	if (e.key === "Escape") {
		if (e.defaultPrevented) {
			return;
		}
		// Close inner open dropdowns/phone pickers first instead of killing the widget
		const openInner = top.dialog.querySelector(
			".fmd-ui-dropdown.fmd-is-open, .fmd-ui-phone-country.fmd-is-open",
		);
		if (openInner) {
			openInner.classList.remove("fmd-is-open");
			const trig = openInner.querySelector("button[aria-expanded]");
			if (trig) {
				trig.setAttribute("aria-expanded", "false");
				trig.focus();
			}
			e.preventDefault();
			return;
		}
		e.preventDefault();
		top.close();
		return;
	}

	// Focus trap for modal widgets (popup, slider, sidetab)
	if (e.key === "Tab" && top.isModal) {
		const focusables = getFocusableIn(top.dialog);
		if (focusables.length === 0) {
			e.preventDefault();
			top.dialog.focus();
			return;
		}
		const first = focusables[0];
		const last = focusables[focusables.length - 1];
		if (!top.dialog.contains(document.activeElement)) {
			e.preventDefault();
			first.focus();
		} else if (e.shiftKey && document.activeElement === first) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && document.activeElement === last) {
			e.preventDefault();
			first.focus();
		}
	}
}

/**
 * Create a mounted Formsmd widget instance in one of 4 embed modes.
 *
 * @param {Function} FormsmdClass
 * @param {"popup"|"slider"|"sidetab"|"popover"} mode
 * @param {string} template
 * @param {Object} [options]
 * @returns {{open: Function, close: Function, toggle: Function, destroy: Function, element: HTMLElement, instance: Object|null}}
 */
function createWidget(FormsmdClass, mode, template, options) {
	if (!widgetDocKeydownAttached && typeof document !== "undefined") {
		document.addEventListener("keydown", handleWidgetDocKeydown);
		widgetDocKeydownAttached = true;
	}

	const opts = options || {};
	const position = opts.position === "left" ? "left" : "right";
	const buttonText =
		opts.buttonText ||
		(mode === "sidetab"
			? "Feedback"
			: mode === "popover"
				? "Chat"
				: "Open form");
	const autoOpen =
		opts.autoOpen !== undefined
			? Boolean(opts.autoOpen)
			: mode === "popup" || mode === "slider";
	const isPopover = mode === "popover";
	const isModal = !isPopover;

	const root = document.createElement("div");
	root.className = `fmd-widget-root fmd-widget-${mode} fmd-widget-pos-${position}`;

	const backdrop = document.createElement("div");
	backdrop.className = "fmd-widget-backdrop";

	const dialog = document.createElement("div");
	dialog.className = "fmd-widget-dialog";
	dialog.setAttribute("role", "dialog");
	dialog.setAttribute("aria-modal", isModal ? "true" : "false");
	dialog.setAttribute("aria-label", opts.ariaLabel || buttonText || "Form");
	dialog.setAttribute("tabindex", "-1");

	const closeBtn = document.createElement("button");
	closeBtn.type = "button";
	closeBtn.className = "fmd-widget-close-btn";
	closeBtn.setAttribute("aria-label", "Close form");
	closeBtn.innerHTML =
		'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

	const mount = document.createElement("div");
	mount.className = "fmd-widget-mount";

	dialog.appendChild(closeBtn);
	dialog.appendChild(mount);

	if (isModal) {
		root.appendChild(backdrop);
	}
	root.appendChild(dialog);

	let launcherBtn = null;
	if (mode === "sidetab") {
		launcherBtn = document.createElement("button");
		launcherBtn.type = "button";
		launcherBtn.className = "fmd-widget-sidetab-btn";
		launcherBtn.textContent = buttonText;
		launcherBtn.setAttribute("aria-expanded", "false");
		if (opts.buttonColor) {
			launcherBtn.style.backgroundColor = opts.buttonColor;
		}
		root.appendChild(launcherBtn);
	} else if (isPopover) {
		launcherBtn = document.createElement("button");
		launcherBtn.type = "button";
		launcherBtn.className = "fmd-widget-popover-btn";
		launcherBtn.setAttribute("aria-label", buttonText);
		launcherBtn.setAttribute("aria-expanded", "false");
		launcherBtn.innerHTML =
			'<span class="fmd-widget-popover-icon fmd-widget-popover-icon-open" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>' +
			'<span class="fmd-widget-popover-icon fmd-widget-popover-icon-close" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span>';
		if (opts.buttonColor) {
			launcherBtn.style.backgroundColor = opts.buttonColor;
		}
		root.appendChild(launcherBtn);
	}

	document.body.appendChild(root);

	let formsmdInstance = null;
	let isOpen = false;
	let destroyTimer = null;
	let previousFocusEl = null;

	const defaultPadX = isPopover ? 24 : 48;
	const defaultPadY = isPopover ? 20 : 32;

	const ensureInitialized = () => {
		if (formsmdInstance) {
			return;
		}
		const formOptions = {
			paddingInlineHorizontal: defaultPadX,
			paddingInlineTop: defaultPadY,
			paddingInlineBottom: defaultPadY,
			...(opts.formOptions || {}),
			isFullPage: false,
		};
		// Scope every widget instance with a unique `#! id = ...` so its input IDs
		// and <label for="..."> associations never collide with other forms/widgets
		// mounted on the same page.
		let scopedTemplate = String(template || "");
		if (!opts.preserveId) {
			const widgetId = opts.id || `fmd_widget_${mode}_${++widgetSeq}`;
			scopedTemplate = `#! id = ${widgetId}\n${scopedTemplate.replace(/^\s*#!\s*id\s*=.*$/gim, "")}`;
		}
		formsmdInstance = new FormsmdClass(scopedTemplate, mount, formOptions);
		if (typeof opts.onCompletion === "function") {
			formsmdInstance.onCompletion = opts.onCompletion;
		}
		formsmdInstance.init();
	};

	const stackEntry = {
		root,
		dialog,
		isModal,
		close: () => close(),
	};

	const removeFromStack = () => {
		const idx = openWidgetStack.indexOf(stackEntry);
		if (idx !== -1) {
			openWidgetStack.splice(idx, 1);
		}
		syncBodyScrollLock();
	};

	const open = () => {
		if (destroyTimer) {
			clearTimeout(destroyTimer);
			destroyTimer = null;
		}
		if (!isOpen && typeof document !== "undefined") {
			previousFocusEl = document.activeElement;
		}
		const wasUninitialized = !formsmdInstance;
		ensureInitialized();
		if (wasUninitialized) {
			// Flush layout before toggling open class so Safari animates cleanly on first click
			void dialog.offsetWidth;
		}
		isOpen = true;
		root.classList.add("fmd-widget-is-open");
		if (launcherBtn) {
			launcherBtn.setAttribute("aria-expanded", "true");
			if (isPopover) {
				launcherBtn.setAttribute("aria-label", "Close form");
			}
		}
		removeFromStack();
		openWidgetStack.push(stackEntry);
		syncBodyScrollLock();

		// Move keyboard focus into the opened dialog
		setTimeout(() => {
			if (!isOpen || !dialog.isConnected) {
				return;
			}
			const activeSlide = dialog.querySelector(
				".fmd-slide-active, .fmd-gate-screen",
			);
			const focusTarget =
				(activeSlide &&
					activeSlide.querySelector(
						'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])',
					)) ||
				dialog;
			if (focusTarget && typeof focusTarget.focus === "function") {
				try {
					focusTarget.focus({ preventScroll: true });
				} catch {
					focusTarget.focus();
				}
			}
		}, 30);

		if (typeof opts.onOpen === "function") {
			opts.onOpen();
		}
	};

	const close = () => {
		if (!isOpen) {
			return;
		}
		isOpen = false;
		root.classList.remove("fmd-widget-is-open");
		if (launcherBtn) {
			launcherBtn.setAttribute("aria-expanded", "false");
			if (isPopover) {
				launcherBtn.setAttribute("aria-label", buttonText);
			}
		}
		removeFromStack();

		// Restore focus to the element that triggered the widget
		const restoreTarget =
			previousFocusEl && previousFocusEl.isConnected
				? previousFocusEl
				: launcherBtn && launcherBtn.isConnected
					? launcherBtn
					: null;
		if (restoreTarget && typeof restoreTarget.focus === "function") {
			try {
				restoreTarget.focus({ preventScroll: true });
			} catch {
				restoreTarget.focus();
			}
		}

		if (typeof opts.onClose === "function") {
			opts.onClose();
		}
		if (opts.destroyOnClose) {
			destroyTimer = setTimeout(() => {
				if (!isOpen) {
					destroy();
				}
			}, 320);
		}
	};

	const toggle = () => {
		if (isOpen) {
			close();
		} else {
			open();
		}
	};

	closeBtn.addEventListener("click", close);
	backdrop.addEventListener("click", close);
	if (launcherBtn) {
		launcherBtn.addEventListener("click", toggle);
	}

	const destroy = () => {
		if (destroyTimer) {
			clearTimeout(destroyTimer);
			destroyTimer = null;
		}
		isOpen = false;
		removeFromStack();
		if (formsmdInstance && typeof formsmdInstance.destroy === "function") {
			formsmdInstance.destroy();
		}
		formsmdInstance = null;
		root.remove();
	};

	if (autoOpen) {
		open();
	}

	return {
		open,
		close,
		toggle,
		destroy,
		element: root,
		get instance() {
			return formsmdInstance;
		},
	};
}

/**
 * Factory to build the public FormsmdWidget namespace bound to Formsmd.
 *
 * @param {Function} FormsmdClass
 */
function createFormsmdWidgetAPI(FormsmdClass) {
	return {
		popup: (template, options) =>
			createWidget(FormsmdClass, "popup", template, options),
		slider: (template, options) =>
			createWidget(FormsmdClass, "slider", template, options),
		sidetab: (template, options) =>
			createWidget(FormsmdClass, "sidetab", template, options),
		popover: (template, options) =>
			createWidget(FormsmdClass, "popover", template, options),
	};
}

exports.createFormsmdWidgetAPI = createFormsmdWidgetAPI;
