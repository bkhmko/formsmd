"use strict";

// Regression tests for bugs found by the pressure-test audit.

const { Composer } = require("../src/composer");
const { Formsmd, FormsmdWidget } = require("../src/main");
const { renderNunjucksTemplate } = require("../src/helpers");
const nunjucks = require("nunjucks");

function flushAsync(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms || 60));
}

function mountForm(template, options) {
	const mount = document.createElement("div");
	document.body.appendChild(mount);
	const f = new Formsmd(template, mount, {
		saveState: false,
		...(options || {}),
	});
	f.init();
	return { f, mount };
}

describe("Pressure-test regressions", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
		localStorage.clear();
		sessionStorage.clear();
		window.history.replaceState({}, "", "/");
		delete window.__pwned;
	});

	test("Welcome button text and time estimate can't inject HTML", async () => {
		const c = new Composer({ id: "xss-start" });
		c.startSlide({
			buttonText: '<img src=x onerror="window.__pwned=1">Go',
			timeEstimate: '<img src=x onerror="window.__pwned=2">',
		});
		c.h1("Hello");
		c.slide({});
		c.textInput("a", { question: "A" });
		const { mount } = mountForm(c.template, { sanitize: true });
		await flushAsync();
		expect(mount.querySelector("img[onerror]")).toBeNull();
		expect(window.__pwned).toBeUndefined();
		const estimate = mount.querySelector(".fmd-time-estimate span");
		if (estimate) {
			expect(estimate.textContent).toContain("<img");
		}
	});

	test("Nunjucks sandbox blocks constructor lookups built from strings", () => {
		const out = renderNunjucksTemplate(
			nunjucks,
			"{{ range['constr'+'uctor']('return 1+1')() }}|{{ cycler['constructor'] }}",
			{},
			false,
		);
		expect(out).not.toContain("2");
		expect(out).not.toMatch(/function/i);
	});

	test("Composer escapes literal pipes but keeps recall fallbacks working", () => {
		const c = new Composer({ id: "pipes" });
		c.textInput("x", {
			question: "Pick A | B, hi {$ nick | friend $}",
			description: "line one\nline two",
		});
		expect(c.template).toContain("A &#124; B");
		expect(c.template).toContain("{$ nick | friend $}");
		expect(c.template).not.toMatch(/line one\nline two/);
	});

	test("Ranking fields don't pre-fill formData (required stays unmet)", async () => {
		const c = new Composer({ id: "rank" });
		c.slide({});
		c.rankingInput("prio", {
			question: "Rank these",
			choices: ["A", "B", "C"],
			required: true,
		});
		const { f } = mountForm(c.template);
		await flushAsync();
		const v = f.state.formData.prio;
		expect(
			v === undefined || v === "" || (Array.isArray(v) && v.length === 0),
		).toBe(true);
	});

	test("Timed popover waits for an open popup to close, then opens", async () => {
		const c = new Composer({ id: "stack" });
		c.slide({});
		c.textInput("a", { question: "A" });
		const popup = FormsmdWidget.popup(c.template, { autoOpen: true });
		const popover = FormsmdWidget.popover(c.template, { openAfterMs: 10 });
		await flushAsync(80);
		expect(popover.element.classList.contains("fmd-widget-is-open")).toBe(
			false,
		);
		popup.close();
		await flushAsync(500);
		expect(popover.element.classList.contains("fmd-widget-is-open")).toBe(true);
		popover.destroy();
		popup.destroy();
	});

	test("Modal widgets make the host page inert and restore it (also on destroy)", async () => {
		const hostBtn = document.createElement("button");
		hostBtn.textContent = "Host";
		document.body.appendChild(hostBtn);
		hostBtn.focus();
		const c = new Composer({ id: "inert" });
		c.slide({});
		c.textInput("a", { question: "A" });
		const popup = FormsmdWidget.popup(c.template, { autoOpen: true });
		await flushAsync();
		expect(hostBtn.hasAttribute("inert")).toBe(true);
		expect(popup.element.hasAttribute("inert")).toBe(false);
		popup.destroy();
		expect(hostBtn.hasAttribute("inert")).toBe(false);
		expect(document.activeElement).toBe(hostBtn);
	});

	test("Shadow DOM widgets keep the widget class chain inside the shadow root", async () => {
		const c = new Composer({ id: "shadow" });
		c.slide({});
		c.textInput("a", { question: "A" });
		const pop = FormsmdWidget.popover(c.template, { isolate: "shadow" });
		pop.open();
		await flushAsync();
		const mount = pop.element.querySelector(".fmd-widget-mount");
		const scope = mount.shadowRoot.querySelector(".fmd-shadow-scope");
		expect(scope.classList.contains("fmd-widget-popover")).toBe(true);
		expect(
			scope.querySelector(".fmd-widget-mount .fmd-root-inline"),
		).not.toBeNull();
		pop.destroy();
	});

	test("Launcher button color survives host !important rules", () => {
		const c = new Composer({ id: "color" });
		c.slide({});
		c.textInput("a", { question: "A" });
		const pop = FormsmdWidget.popover(c.template, { buttonColor: "#ff6600" });
		const btn = pop.element.querySelector(".fmd-widget-popover-btn");
		expect(btn.style.getPropertyPriority("background-color")).toBe("important");
		pop.destroy();
	});
});
