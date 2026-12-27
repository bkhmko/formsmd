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
let widgetDocFocusinAttached = false;
// Elements we marked `inert` behind the top-most modal (restored when it closes)
const inertedElements = new Set();
// Auto-triggers that fired while a modal was open; re-armed once no modal is open
const pendingTriggerFns = new Set();

const FOCUSABLE_SELECTOR =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

function getDeepActiveElement() {
	let el = typeof document !== "undefined" ? document.activeElement : null;
	while (el && el.shadowRoot && el.shadowRoot.activeElement) {
		el = el.shadowRoot.activeElement;
	}
	return el;
}

function isNodeInsideWidget(node, dialog, mount) {
	if (!node) {
		return false;
	}
	if (dialog.contains(node)) {
		return true;
	}
	if (mount && mount.shadowRoot && mount.shadowRoot.contains(node)) {
		return true;
	}
	return false;
}

function getFocusableIn(dialog, mount) {
	const results = [];
	const collectRoot = (root) => {
		if (!root || !root.querySelectorAll) {
			return;
		}
		root.querySelectorAll(FOCUSABLE_SELECTOR).forEach((el) => {
			if (el.closest(".fmd-slide:not(.fmd-slide-active)")) {
				return;
			}
			if (isFocusCandidate(el)) {
				results.push(el);
			}
		});
	};
	collectRoot(dialog);
	if (mount && mount.shadowRoot) {
		collectRoot(mount.shadowRoot);
	}
	return results;
}

function isFocusCandidate(el) {
	if (!el || typeof el.focus !== "function") {
		return false;
	}
	if (
		el.getAttribute("tabindex") === "-1" ||
		el.getAttribute("aria-hidden") === "true" ||
		el.closest('[aria-hidden="true"]') ||
		el.closest(".fmd-d-none")
	) {
		return false;
	}
	if (el.tagName === "IFRAME") {
		return true;
	}
	return el.offsetParent !== null || getComputedStyle(el).position === "fixed";
}

function pickInitialFocus(contentRoot, dialog) {
	const activeSlide = contentRoot.querySelector(
		".fmd-slide-active, .fmd-gate-screen",
	);
	if (activeSlide) {
		const candidates = activeSlide.querySelectorAll(
			'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
		);
		for (const el of candidates) {
			if (isFocusCandidate(el)) {
				return el;
			}
		}
	}
	return contentRoot.querySelector("iframe") || dialog;
}

function focusSafely(el) {
	if (!el || typeof el.focus !== "function") {
		return;
	}
	try {
		el.focus({ preventScroll: true });
	} catch {
		el.focus();
	}
}

function getTopModal() {
	for (let i = openWidgetStack.length - 1; i >= 0; i--) {
		if (openWidgetStack[i].isModal) {
			return openWidgetStack[i];
		}
	}
	return null;
}

// Make everything behind the top-most modal `inert`, so mouse, Tab and
// screen readers can't reach the host page (or widgets underneath).
function syncInertBackground() {
	if (typeof document === "undefined" || !document.body) {
		return;
	}
	const topModal = getTopModal();
	const shouldBeInert = new Set();
	if (topModal) {
		for (const child of Array.from(document.body.children)) {
			if (child === topModal.root) {
				continue;
			}
			if (child.tagName === "SCRIPT" || child.tagName === "STYLE") {
				continue;
			}
			shouldBeInert.add(child);
		}
	}
	for (const el of Array.from(inertedElements)) {
		if (!shouldBeInert.has(el)) {
			el.inert = false;
			el.removeAttribute("inert");
			inertedElements.delete(el);
		}
	}
	for (const el of shouldBeInert) {
		if (!inertedElements.has(el) && !el.hasAttribute("inert")) {
			el.inert = true;
			el.setAttribute("inert", "");
			inertedElements.add(el);
		}
	}
}

function syncWidgetStackSideEffects() {
	syncBodyScrollLock();
	syncInertBackground();
	if (!getTopModal() && pendingTriggerFns.size > 0) {
		const fns = Array.from(pendingTriggerFns);
		pendingTriggerFns.clear();
		// Let the closing animation finish before re-firing a deferred trigger
		setTimeout(() => fns.forEach((fn) => fn()), 400);
	}
}

// Safety net for the modal focus trap: if focus lands anywhere outside the
// top-most modal (e.g. tabbing out of an isolated iframe, which the parent
// keydown handler never sees), pull it back into the dialog.
function handleWidgetDocFocusin(e) {
	const topModal = getTopModal();
	if (!topModal || !topModal.root.isConnected) {
		return;
	}
	const target = e.target;
	if (target === window || target === document) {
		return;
	}
	if (topModal.root.contains(target)) {
		return;
	}
	if (
		topModal.mount &&
		topModal.mount.shadowRoot &&
		topModal.mount.shadowRoot.contains(target)
	) {
		return;
	}
	// Only reclaim focus from host content we put behind the modal. Overlays
	// appended later (Google Picker, captcha challenges) must stay usable.
	let fromBackground = false;
	for (const el of inertedElements) {
		if (el.contains(target)) {
			fromBackground = true;
			break;
		}
	}
	if (fromBackground) {
		focusSafely(topModal.closeBtn || topModal.dialog);
	}
}

function escapeHtmlAttr(val) {
	return String(val || "")
		.replace(/&/g, "&amp;")
		.replace(/"/g, "&quot;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

function safeJsonForInlineScript(val) {
	return JSON.stringify(val)
		.replace(/</g, "\\u003c")
		.replace(/>/g, "\\u003e")
		.replace(/\u2028/g, "\\u2028")
		.replace(/\u2029/g, "\\u2029");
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
		syncWidgetStackSideEffects();
		return;
	}

	if (e.key === "Escape") {
		if (e.defaultPrevented) {
			return;
		}
		// Close inner open dropdowns/phone pickers first (including inside Shadow DOM)
		const queryRoot =
			top.mount && top.mount.shadowRoot ? top.mount.shadowRoot : top.dialog;
		const openInner =
			queryRoot.querySelector(
				".fmd-ui-dropdown.fmd-is-open, .fmd-ui-phone-country.fmd-is-open",
			) ||
			top.dialog.querySelector(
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

	// Focus trap for modal widgets (popup, slider, sidetab) — Shadow DOM aware
	if (e.key === "Tab" && top.isModal) {
		const focusables = getFocusableIn(top.dialog, top.mount);
		if (focusables.length === 0) {
			e.preventDefault();
			top.dialog.focus();
			return;
		}
		const first = focusables[0];
		const last = focusables[focusables.length - 1];
		const active = getDeepActiveElement();
		if (!isNodeInsideWidget(active, top.dialog, top.mount)) {
			e.preventDefault();
			first.focus();
		} else if (e.shiftKey && active === first) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && active === last) {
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
	if (!widgetDocFocusinAttached && typeof document !== "undefined") {
		document.addEventListener("focusin", handleWidgetDocFocusin);
		widgetDocFocusinAttached = true;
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
	const hasAutoTrigger = Boolean(
		opts.trigger ||
			typeof opts.openAfterMs === "number" ||
			typeof opts.openOnScrollPercent === "number" ||
			opts.openOnExitIntent,
	);
	const autoOpen =
		opts.autoOpen !== undefined
			? Boolean(opts.autoOpen)
			: hasAutoTrigger
				? false
				: mode === "popup" || mode === "slider";
	const isPopover = mode === "popover";
	const isModal = !isPopover;
	const isolateMode =
		opts.isolate === "shadow" || opts.isolate === "iframe"
			? opts.isolate
			: "none";
	const autoCloseMs =
		opts.autoClose === true
			? 2500
			: typeof opts.autoClose === "number" && opts.autoClose > 0
				? opts.autoClose
				: 0;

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
			launcherBtn.style.setProperty(
				"background-color",
				String(opts.buttonColor),
				"important",
			);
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
			launcherBtn.style.setProperty(
				"background-color",
				String(opts.buttonColor),
				"important",
			);
		}
		root.appendChild(launcherBtn);
	}

	document.body.appendChild(root);

	let formsmdInstance = null;
	let isOpen = false;
	let destroyTimer = null;
	let autoCloseTimer = null;
	let autoCloseInterval = null;
	let autoCloseNoticeEl = null;
	let previousFocusEl = null;
	let iframeMsgHandler = null;
	const widgetInstanceNum = ++widgetSeq;
	const widgetId = opts.id || `fmd_widget_${mode}_${widgetInstanceNum}`;
	const triggerCleanups = [];

	const defaultPadX = isPopover ? 24 : 48;
	const defaultPadY = isPopover ? 20 : 32;

	const clearAutoClose = () => {
		if (autoCloseTimer) {
			clearTimeout(autoCloseTimer);
			autoCloseTimer = null;
		}
		if (autoCloseInterval) {
			clearInterval(autoCloseInterval);
			autoCloseInterval = null;
		}
		if (autoCloseNoticeEl && autoCloseNoticeEl.parentNode) {
			autoCloseNoticeEl.parentNode.removeChild(autoCloseNoticeEl);
			autoCloseNoticeEl = null;
		}
	};

	const scheduleAutoClose = () => {
		if (!autoCloseMs) {
			return;
		}
		clearAutoClose();
		let remainingSecs = Math.max(1, Math.ceil(autoCloseMs / 1000));
		const notice = document.createElement("div");
		notice.className = "fmd-widget-autoclose-notice";
		notice.setAttribute("aria-live", "polite");
		notice.textContent = `Closing in ${remainingSecs}s…`;
		dialog.appendChild(notice);
		autoCloseNoticeEl = notice;

		autoCloseInterval = setInterval(() => {
			remainingSecs -= 1;
			if (remainingSecs > 0 && autoCloseNoticeEl) {
				autoCloseNoticeEl.textContent = `Closing in ${remainingSecs}s…`;
			}
		}, 1000);

		autoCloseTimer = setTimeout(() => {
			clearAutoClose();
			close();
		}, autoCloseMs);
	};

	const ensureInitialized = () => {
		if (formsmdInstance || mount.dataset.fmdIframeInit) {
			return;
		}
		const mergedHidden =
			opts.hidden && typeof opts.hidden === "object"
				? {
						...(opts.formOptions &&
						typeof opts.formOptions.hiddenFields === "object" &&
						!Array.isArray(opts.formOptions.hiddenFields)
							? opts.formOptions.hiddenFields
							: {}),
						...opts.hidden,
					}
				: undefined;
		const formOptions = {
			paddingInlineHorizontal: defaultPadX,
			paddingInlineTop: defaultPadY,
			paddingInlineBottom: defaultPadY,
			...(opts.formOptions || {}),
			...(mergedHidden ? { hiddenFields: mergedHidden } : {}),
			isFullPage: false,
		};
		// Scope every widget instance with a unique `#! id = ...` so its input IDs
		// and <label for="..."> associations never collide with other forms/widgets
		// mounted on the same page.
		let scopedTemplate = String(template || "");
		if (!opts.preserveId) {
			scopedTemplate = `#! id = ${widgetId}\n${scopedTemplate.replace(/^\s*#!\s*id\s*=.*$/gim, "")}`;
		}

		// Iframe CSS isolation mode
		if (isolateMode === "iframe") {
			mount.dataset.fmdIframeInit = "1";
			const cssLink =
				opts.cssUrl ||
				(
					document.querySelector('link[rel="stylesheet"][href*="formsmd"]') ||
					{}
				).href ||
				"";
			const jsScript =
				opts.jsUrl ||
				(document.querySelector('script[src*="formsmd.bundle"]') || {}).src ||
				"";
			const iframe = document.createElement("iframe");
			iframe.className = "fmd-widget-iframe";
			iframe.title = opts.ariaLabel || buttonText || "Form";
			iframe.setAttribute("frameborder", "0");
			const safeTplJson = safeJsonForInlineScript(scopedTemplate);
			const safeOptsJson = safeJsonForInlineScript({
				...formOptions,
				isFullPage: true,
			});
			const safeWidgetIdJson = safeJsonForInlineScript(widgetId);
			const safeCssHref = escapeHtmlAttr(cssLink);
			const safeJsSrc = escapeHtmlAttr(jsScript);
			iframe.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${safeCssHref ? `<link rel="stylesheet" href="${safeCssHref}">` : ""}<style>html,body{margin:0;padding:0;height:100%;overflow:auto;}.fmd-root{min-height:100%;}</style></head><body><div class="fmd-root"><div class="fmd-body"></div></div>${safeJsSrc ? `<script src="${safeJsSrc}"><\/script>` : ""}<script>window.addEventListener("DOMContentLoaded",function(){if(typeof Formsmd==="undefined"){return;}var inst=new Formsmd(${safeTplJson},document,${safeOptsJson});inst.onCompletion=function(json){window.parent.postMessage({type:"fmd:widget-complete",widgetId:${safeWidgetIdJson},json:json||{}},"*");};document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!e.defaultPrevented){window.parent.postMessage({type:"fmd:widget-escape",widgetId:${safeWidgetIdJson}},"*");}});inst.init();});<\/script></body></html>`;
			mount.innerHTML = "";
			mount.appendChild(iframe);
			iframeMsgHandler = (ev) => {
				if (!ev || ev.source !== iframe.contentWindow) {
					return;
				}
				const d = ev.data;
				if (!d || d.widgetId !== widgetId) {
					return;
				}
				if (d.type === "fmd:widget-complete") {
					if (typeof opts.onCompletion === "function") {
						opts.onCompletion(d.json);
					}
					scheduleAutoClose();
				} else if (d.type === "fmd:widget-escape") {
					close();
				}
			};
			window.addEventListener("message", iframeMsgHandler);
			return;
		}

		// Shadow DOM CSS isolation mode
		let targetMount = mount;
		if (isolateMode === "shadow" && typeof mount.attachShadow === "function") {
			const shadow = mount.shadowRoot || mount.attachShadow({ mode: "open" });
			shadow.innerHTML = "";
			// Clone formsmd stylesheets into shadow root so host CSS cannot leak in
			document
				.querySelectorAll('link[rel="stylesheet"][href*="formsmd"]')
				.forEach((lnk) => {
					const clone = document.createElement("link");
					clone.rel = "stylesheet";
					clone.href = lnk.href;
					shadow.appendChild(clone);
				});
			const baseStyle = document.createElement("style");
			baseStyle.textContent =
				":host{all:initial;display:block;width:100%;height:100%;box-sizing:border-box;}.fmd-shadow-host{width:100%;height:100%;box-sizing:border-box;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;}";
			shadow.appendChild(baseStyle);
			// Recreate the widget's class chain inside the shadow tree, so selectors
			// like `.fmd-widget-popover .fmd-widget-mount .fmd-root-inline` still match.
			const shadowScope = document.createElement("div");
			shadowScope.className = `fmd-shadow-scope fmd-widget-${mode} fmd-widget-pos-${position}`;
			const shadowHost = document.createElement("div");
			shadowHost.className = "fmd-widget-mount fmd-shadow-host";
			shadowScope.appendChild(shadowHost);
			shadow.appendChild(shadowScope);
			targetMount = shadowHost;
		}

		formsmdInstance = new FormsmdClass(
			scopedTemplate,
			targetMount,
			formOptions,
		);
		const userOnCompletion =
			typeof opts.onCompletion === "function" ? opts.onCompletion : null;
		formsmdInstance.onCompletion = (json) => {
			if (userOnCompletion) {
				userOnCompletion(json);
			}
			scheduleAutoClose();
		};
		formsmdInstance.init();
	};

	const stackEntry = {
		root,
		dialog,
		mount,
		closeBtn,
		isModal,
		close: () => close(),
	};

	const removeFromStack = () => {
		const idx = openWidgetStack.indexOf(stackEntry);
		if (idx !== -1) {
			openWidgetStack.splice(idx, 1);
		}
		syncWidgetStackSideEffects();
	};

	const restoreFocus = () => {
		const restoreTarget =
			previousFocusEl &&
			previousFocusEl.isConnected &&
			!root.contains(previousFocusEl)
				? previousFocusEl
				: launcherBtn && launcherBtn.isConnected
					? launcherBtn
					: null;
		focusSafely(restoreTarget);
	};

	const open = () => {
		clearTriggers();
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
		const idxInStack = openWidgetStack.indexOf(stackEntry);
		if (idxInStack !== -1) {
			openWidgetStack.splice(idxInStack, 1);
		}
		// A non-modal widget opened while a modal is up sits *below* that modal:
		// it must not steal focus or swallow the modal's Escape.
		const coveredByModal = !isModal && Boolean(getTopModal());
		if (coveredByModal) {
			const firstModalIdx = openWidgetStack.findIndex((w) => w.isModal);
			openWidgetStack.splice(firstModalIdx, 0, stackEntry);
		} else {
			openWidgetStack.push(stackEntry);
		}
		syncWidgetStackSideEffects();

		// Move keyboard focus into the opened dialog (Shadow DOM & iframe aware)
		if (!coveredByModal) {
			setTimeout(() => {
				if (!isOpen || !dialog.isConnected) {
					return;
				}
				focusSafely(pickInitialFocus(mount.shadowRoot || dialog, dialog));
			}, 30);
		}

		if (typeof opts.onOpen === "function") {
			opts.onOpen();
		}
	};

	const close = () => {
		clearAutoClose();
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
		restoreFocus();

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

	let fireTriggerRef = null;
	const clearTriggers = () => {
		pendingTriggerFns.delete(fireTriggerRef);
		while (triggerCleanups.length > 0) {
			const fn = triggerCleanups.pop();
			try {
				fn();
			} catch {
				// Ignore
			}
		}
	};

	const destroy = () => {
		clearTriggers();
		clearAutoClose();
		if (destroyTimer) {
			clearTimeout(destroyTimer);
			destroyTimer = null;
		}
		if (iframeMsgHandler) {
			window.removeEventListener("message", iframeMsgHandler);
			iframeMsgHandler = null;
		}
		const wasOpen = isOpen;
		isOpen = false;
		pendingTriggerFns.delete(fireTriggerRef);
		root.classList.remove("fmd-widget-is-open");
		removeFromStack();
		if (wasOpen) {
			restoreFocus();
		}
		if (formsmdInstance && typeof formsmdInstance.destroy === "function") {
			formsmdInstance.destroy();
		}
		formsmdInstance = null;
		root.remove();
	};

	// Auto-open triggers (time delay, scroll %, exit intent) with optional oncePerSession guard
	if (hasAutoTrigger && !autoOpen) {
		const onceKey =
			opts.onceKey ||
			(opts.oncePerSession
				? `fmd:widget-triggered:${widgetId}:${window.location.pathname}`
				: "");
		let alreadyTriggered = false;
		if (onceKey) {
			try {
				alreadyTriggered = sessionStorage.getItem(onceKey) === "1";
			} catch {
				alreadyTriggered = false;
			}
		}

		const fireTrigger = () => {
			if (alreadyTriggered || isOpen || !root.isConnected) {
				return;
			}
			// Never pop a triggered widget over (or invisibly under) an open modal:
			// defer it and re-fire once that modal closes.
			if (getTopModal()) {
				pendingTriggerFns.add(fireTrigger);
				return;
			}
			alreadyTriggered = true;
			if (onceKey) {
				try {
					sessionStorage.setItem(onceKey, "1");
				} catch {
					// Ignore
				}
			}
			clearTriggers();
			open();
		};
		fireTriggerRef = fireTrigger;

		const triggers = [];
		if (Array.isArray(opts.trigger)) {
			triggers.push(...opts.trigger);
		} else if (opts.trigger && typeof opts.trigger === "object") {
			triggers.push(opts.trigger);
		}
		if (typeof opts.openAfterMs === "number" && opts.openAfterMs >= 0) {
			triggers.push({ type: "time", delay: opts.openAfterMs });
		}
		if (
			typeof opts.openOnScrollPercent === "number" &&
			opts.openOnScrollPercent > 0
		) {
			triggers.push({ type: "scroll", percent: opts.openOnScrollPercent });
		}
		if (opts.openOnExitIntent) {
			triggers.push({ type: "exit" });
		}

		if (!alreadyTriggered) {
			for (const trig of triggers) {
				if (!trig || !trig.type) {
					continue;
				}
				if (trig.type === "time" || trig.type === "delay") {
					const ms = Math.max(0, Number(trig.delay ?? trig.ms ?? 3000));
					const tid = setTimeout(fireTrigger, ms);
					triggerCleanups.push(() => clearTimeout(tid));
				} else if (trig.type === "scroll") {
					const targetPct = Math.min(
						100,
						Math.max(1, Number(trig.percent ?? 50)),
					);
					const onScroll = () => {
						const docEl = document.documentElement;
						const maxScroll = Math.max(
							1,
							(docEl.scrollHeight || document.body.scrollHeight) -
								window.innerHeight,
						);
						const scrolledPct = ((window.scrollY || 0) / maxScroll) * 100;
						if (scrolledPct >= targetPct) {
							fireTrigger();
						}
					};
					window.addEventListener("scroll", onScroll, { passive: true });
					triggerCleanups.push(() =>
						window.removeEventListener("scroll", onScroll),
					);
				} else if (trig.type === "exit" || trig.type === "exitIntent") {
					const onMouseOut = (ev) => {
						if (!ev.relatedTarget && ev.clientY <= 0) {
							fireTrigger();
						}
					};
					document.addEventListener("mouseout", onMouseOut);
					triggerCleanups.push(() =>
						document.removeEventListener("mouseout", onMouseOut),
					);
				}
			}
		}
	}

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
