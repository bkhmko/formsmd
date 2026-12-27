"use strict";

const { parseBindSpans } = require("../src/div-span-parse");
const { parseDateFormat, interpolateRedirectUrl } = require("../src/helpers");
const { parseSettings } = require("../src/settings-parse");
const { parseSlide } = require("../src/slides-parse");
const { getTranslation, isRtlLanguage } = require("../src/translations");
const { buildResponseSummaryText } = require("../src/form-features");
const { Composer } = require("../src/composer");
const { Formsmd, FormsmdWidget } = require("../src/main");

function flushAsync() {
	return new Promise((resolve) => setTimeout(resolve, 60));
}

describe("Frontend form-runner features (1-10)", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
		localStorage.clear();
		sessionStorage.clear();
		window.history.replaceState({}, "", "/");
	});

	test("1. Hidden fields & URL prefill populate recall, state, and bare URL params", async () => {
		window.history.replaceState(
			{},
			"",
			"/?utm_source=newsletter&plan=pro&fullName=Alex",
		);
		const c = new Composer({
			id: "hidden-test",
			hiddenFields: "utm_source, plan",
			postUrl: "/api/submit",
		});
		c.slide({});
		c.p("Campaign: {$ utm_source $} · Plan: {$ plan | starter $}");
		c.textInput("fullName", { question: "Your name" });

		const mount = document.createElement("div");
		document.body.appendChild(mount);
		const f = new Formsmd(c.template, mount, {
			saveState: false,
			urlPrefill: true,
			hiddenFields: { utm_source: "direct", team: "growth" },
		});
		f.init();
		await flushAsync();

		expect(f.state.hiddenFields.utm_source).toBe("newsletter");
		expect(f.state.hiddenFields.plan).toBe("pro");
		expect(f.state.hiddenFields.team).toBe("growth");
		expect(f.state.formData.utm_source).toBe("newsletter");
		expect(f.state.formData.fullName).toBe("Alex");
		expect(mount.textContent).toContain("Campaign: newsletter");
		expect(mount.textContent).toContain("Plan: pro");
		f.destroy();
	});

	test("2. Answer recall fallbacks & safe redirect URL interpolation", async () => {
		expect(parseBindSpans("Hi {$ name | there $}!")).toContain(
			'data-fmd-fallback="there"',
		);
		expect(
			interpolateRedirectUrl(
				"https://example.com/thanks?name={{ name ?? Guest }}&score={{ score }}",
				{ score: 42 },
			),
		).toBe("https://example.com/thanks?name=Guest&score=42");
		expect(
			interpolateRedirectUrl("javascript:alert({{ x }})", { x: "1" }),
		).toBe("");

		const c = new Composer({ id: "fallback-test" });
		c.slide({});
		c.textInput("nick", { question: "Nickname" });
		c.slide({});
		c.p("Hello {$ nick | friend $}!");

		const mount = document.createElement("div");
		document.body.appendChild(mount);
		const f = new Formsmd(c.template, mount, { saveState: false });
		f.init();
		await flushAsync();

		const span = mount.querySelector("span[data-fmd-bind-nick]");
		expect(span.innerText).toBe("friend");

		const inp = mount.querySelector('input[name="nick"]');
		inp.value = "Sam";
		inp.dispatchEvent(new Event("input", { bubbles: true }));
		expect(span.innerText).toBe("Sam");

		inp.value = "";
		inp.dispatchEvent(new Event("input", { bubbles: true }));
		expect(span.innerText).toBe("friend");
		f.destroy();
	});

	test("3. Configurable date formats & optional calendar toggle", async () => {
		expect(parseDateFormat("DD/MM/YYYY")).toEqual({
			order: ["D", "M", "Y"],
			sep: "/",
			format: "DD/MM/YYYY",
		});
		expect(parseDateFormat("YYYY-MM-DD")).toEqual({
			order: ["Y", "M", "D"],
			sep: "-",
			format: "YYYY-MM-DD",
		});

		const c = new Composer({ id: "date-fmt-test" });
		c.slide({});
		c.dateInput("dob", {
			question: "Date of birth",
			format: "DD.MM.YYYY",
			calendar: true,
		});

		const mount = document.createElement("div");
		document.body.appendChild(mount);
		const f = new Formsmd(c.template, mount, { saveState: false });
		f.init();
		await flushAsync();

		const parts = Array.from(mount.querySelectorAll(".fmd-ui-date-part"));
		expect(parts.map((p) => p.placeholder)).toEqual(["DD", "MM", "YYYY"]);
		expect(mount.querySelector(".fmd-ui-date-sep").textContent).toBe(".");
		expect(mount.querySelector(".fmd-ui-date-cal-btn")).not.toBeNull();

		// Type DD=25, MM=12, YYYY=2026 -> ISO 2026-12-25
		parts[0].value = "25";
		parts[0].dispatchEvent(new Event("input", { bubbles: true }));
		parts[1].value = "12";
		parts[1].dispatchEvent(new Event("input", { bubbles: true }));
		parts[2].value = "2026";
		parts[2].dispatchEvent(new Event("input", { bubbles: true }));
		expect(mount.querySelector('input[name="dob"]').value).toBe("2026-12-25");
		f.destroy();
	});

	test("4. Question Groups (2a, 2b) and Auto-advance toggle", async () => {
		const c = new Composer({ id: "group-auto-test", autoAdvance: "off" });
		c.slide({});
		c.choiceInput("color", {
			question: "Favorite color?",
			choices: ["Red", "Blue"],
		});
		c.questionGroup("profile", "About You", (gSlide) => {
			gSlide({});
			c.textInput("firstName", { question: "First name" });
			gSlide({});
			c.textInput("lastName", { question: "Last name" });
		});
		c.slide({});
		c.textInput("notes", { question: "Anything else?" });

		const mount = document.createElement("div");
		document.body.appendChild(mount);
		const f = new Formsmd(c.template, mount, { saveState: false });
		f.init();
		await flushAsync();

		const counters = Array.from(
			mount.querySelectorAll(".fmd-question-counter"),
		).map((el) => el.textContent);
		expect(counters).toEqual(["1", "2a", "2b", "3"]);
		expect(mount.querySelector(".fmd-group-badge").textContent).toBe(
			"About You",
		);

		// Auto-advance is off, so selecting a radio keeps slide 0 active
		const radio = mount.querySelector('input[name="color"]');
		radio.checked = true;
		radio.dispatchEvent(new Event("input", { bubbles: true }));
		await new Promise((r) => setTimeout(r, 450));
		expect(f.state.slideData.currentIndex).toBe(0);
		f.destroy();
	});

	test("5. Per-form message overrides & live multi-language switcher", async () => {
		expect(
			getTranslation("en", "form-submit-btn", {
				"form-submit-btn": "Continue →",
			}),
		).toBe("Continue →");
		expect(isRtlLanguage("ar")).toBe(true);
		expect(isRtlLanguage("fr")).toBe(false);

		const c = new Composer({
			id: "i18n-test",
			languageSwitcher: "en, fr, ar",
		});
		c.slide({});
		c.textInput("alias", { question: "Alias" });

		const mount = document.createElement("div");
		document.body.appendChild(mount);
		const f = new Formsmd(c.template, mount, {
			saveState: false,
			messages: { "form-submit-btn": "Send now" },
		});
		f.init();
		await flushAsync();

		expect(mount.querySelector(".fmd-submit-btn").textContent).toContain(
			"Send now",
		);
		const switcher = mount.querySelector(".fmd-lang-switcher");
		expect(switcher).not.toBeNull();
		expect(switcher.options.length).toBe(3);

		// Enter value then switch to Arabic (RTL) and verify value + dir preserved
		const inp = mount.querySelector('input[name="alias"]');
		inp.value = "Nova";
		inp.dispatchEvent(new Event("input", { bubbles: true }));

		switcher.value = "ar";
		switcher.dispatchEvent(new Event("change", { bubbles: true }));
		await flushAsync();

		expect(mount.querySelector(".fmd-root").getAttribute("dir")).toBe("rtl");
		expect(mount.querySelector(".fmd-root").getAttribute("lang")).toBe("ar");
		expect(f.state.formData.alias).toBe("Nova");
		expect(mount.querySelector('input[name="alias"]').value).toBe("Nova");
		f.destroy();
	});

	test("6. Analytics lifecycle hooks, CustomEvents, and dataLayer", async () => {
		window.dataLayer = [];
		const events = [];
		const c = new Composer({ id: "analytics-test" });
		c.slide({});
		c.textInput("company", { question: "Company" });
		c.endSlide({ share: true, downloadSummary: true });
		c.h1("All done!");

		const mount = document.createElement("div");
		document.body.appendChild(mount);
		mount.addEventListener("fmd:start", (e) => events.push(`dom:${e.type}`));

		const f = new Formsmd(c.template, mount, {
			saveState: false,
			analytics: {
				dataLayer: true,
				onFormStart: () => events.push("start"),
				onQuestionView: (p) => events.push(`view:${p.questionName}`),
				onQuestionAnswer: (p) =>
					events.push(`answer:${p.questionName}=${p.value}`),
				onSubmit: (p) => events.push(`submit:${p.formData.company}`),
			},
		});
		f.init();
		await flushAsync();

		expect(events).toContain("start");
		expect(events).toContain("dom:fmd:start");
		expect(events).toContain("view:company");

		const inp = mount.querySelector('input[name="company"]');
		inp.value = "Acme";
		inp.dispatchEvent(new Event("input", { bubbles: true }));
		inp.dispatchEvent(new Event("change", { bubbles: true }));
		expect(events).toContain("answer:company=Acme");

		// Summary text includes answered question
		const summary = buildResponseSummaryText(f);
		expect(summary).toContain("Company");
		expect(summary).toContain("Acme");

		// End screen extras rendered (download + share buttons)
		expect(mount.querySelector(".fmd-end-download-btn")).not.toBeNull();
		expect(mount.querySelector(".fmd-end-share-copy")).not.toBeNull();
		expect(window.dataLayer.some((d) => d.event === "fmd_start")).toBe(true);
		f.destroy();
	});

	test("7. Anti-spam Turnstile/hCaptcha slots and duplicate-submission guard", async () => {
		const c = new Composer({ id: "dup-guard" });
		c.slide({});
		c.textInput("email", { question: "Email" });

		// Simulate already submitted
		localStorage.setItem(
			`formsmd:dup-guard:${window.location.hostname}${window.location.pathname}submitted`,
			"1",
		);
		const mount = document.createElement("div");
		document.body.appendChild(mount);
		const f = new Formsmd(c.template, mount, {
			preventDuplicateSubmissions: true,
			duplicateSubmissionMessage: "Already responded!",
		});
		f.init();
		await flushAsync();
		expect(mount.textContent).toContain("Already responded!");
		f.destroy();
	});

	test("8. Payment custom onConfirm & Scheduling Calendly postMessage + live fetchSlots", async () => {
		const c = new Composer({ id: "integrations-test" });
		c.slide({});
		c.paymentInput("order", {
			question: "Pay now",
			amount: 49,
			currency: "USD",
		});
		c.slide({});
		c.schedulingInput("call", {
			question: "Book a call",
			url: "https://calendly.com/example/30min",
		});
		c.slide({});
		c.schedulingInput("liveSlots", {
			question: "Pick slot",
			duration: 30,
		});

		const mount = document.createElement("div");
		document.body.appendChild(mount);
		const f = new Formsmd(c.template, mount, {
			saveState: false,
			payment: {
				onConfirm: async ({ amount }) => ({ refId: `PI_${amount}` }),
			},
			scheduling: {
				fetchSlots: async () => ({
					dates: [
						{ iso: "2027-01-10", label: "Sun, Jan 10", slots: ["11:15 AM"] },
					],
				}),
			},
		});
		f.init();
		await flushAsync();

		// Trigger custom payment onConfirm
		const payBtn = mount.querySelector(".fmd-payment-confirm-btn");
		payBtn.click();
		await flushAsync();
		expect(f.state.formData.order).toContain("Ref PI_49");

		// Simulate Calendly postMessage booking event
		window.dispatchEvent(
			new MessageEvent("message", {
				data: {
					event: "calendly.event_scheduled",
					payload: { event: { uri: "https://api.calendly.com/events/abc" } },
				},
			}),
		);
		expect(f.state.formData.call).toContain("Booked via Calendly");

		// Live fetched slot rendered
		expect(mount.textContent).toContain("Sun, Jan 10");
		expect(mount.textContent).toContain("11:15 AM");
		f.destroy();
	});

	test("9. Widget auto-open triggers, hidden passthrough, Shadow DOM & iframe isolation", async () => {
		const c = new Composer({});
		c.slide({});
		c.p("Campaign: {$ campaign $}");
		c.textInput("msg", { question: "Message" });

		// Time trigger + Shadow DOM isolation + hidden field passthrough
		const wShadow = FormsmdWidget.popup(c.template, {
			isolate: "shadow",
			trigger: { type: "time", delay: 40 },
			hidden: { campaign: "spring" },
			formOptions: { saveState: false },
		});
		expect(wShadow.element.classList.contains("fmd-widget-is-open")).toBe(
			false,
		);
		await new Promise((r) => setTimeout(r, 90));
		expect(wShadow.element.classList.contains("fmd-widget-is-open")).toBe(true);
		const mountEl = wShadow.element.querySelector(".fmd-widget-mount");
		expect(mountEl.shadowRoot).not.toBeNull();
		expect(wShadow.instance.state.hiddenFields.campaign).toBe("spring");
		wShadow.destroy();

		// Iframe isolation mode
		const wIframe = FormsmdWidget.slider(c.template, {
			isolate: "iframe",
			autoOpen: true,
		});
		const iframe = wIframe.element.querySelector("iframe.fmd-widget-iframe");
		expect(iframe).not.toBeNull();
		expect(iframe.srcdoc).toContain("Formsmd");
		wIframe.destroy();
	});

	test("10. Settings & slide directives parse cleanly without warnings", () => {
		const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
		const { settings } = parseSettings(
			"#! hidden-fields = utm_source, ref\n#! date-format = DD/MM/YYYY\n#! auto-advance = off\n#! language-switcher = en, fr",
		);
		expect(settings["hidden-fields"]).toBe("utm_source, ref");
		expect(settings["date-format"]).toBe("DD/MM/YYYY");
		expect(settings["auto-advance"]).toBe("off");
		expect(settings["language-switcher"]).toBe("en, fr");

		const endRes = parseSlide(
			"-> END -> https://example.com/done?s={{score}}\n@@ share = copy,twitter\n@@ download-summary = true\n# Thanks",
			true,
			false,
			{ showRestartBtn: false, submitBtnText: "" },
			"en",
		);
		expect(endRes.template).toContain('data-fmd-share="copy,twitter"');
		expect(endRes.template).toContain('data-fmd-download-summary="true"');
		expect(endRes.template).toContain(
			"{% raw %}https://example.com/done?s={{score}}{% endraw %}",
		);
		expect(warnSpy).not.toHaveBeenCalled();
		warnSpy.mockRestore();
	});
});
