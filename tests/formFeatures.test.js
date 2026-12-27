"use strict";

const { Composer, Formsmd, FormsmdWidget } = require("../src/index");
const { parseSlide } = require("../src/slides-parse");

const flush = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

describe("Interactive frontend features", () => {
	test("Variables, scoring calculations, live bindings, dynamic Payment, and multiple conditional endings", async () => {
		const c = new Composer({ page: "form-slides" });
		c.variables({ score: 0, price: 29 });

		c.slide({
			calculations: [
				{ target: "score", op: "add", value: 20, when: "tier == 'Pro'" },
				{ target: "price", op: "set", value: 99, when: "tier == 'Pro'" },
			],
		});
		c.choiceInput("tier", {
			question: "Choose a plan",
			choices: ["Starter", "Pro"],
			required: true,
		});

		c.slide();
		c.paymentInput("checkout", {
			question: "Checkout",
			amount: 29,
			amountVar: "price",
			currency: "USD",
			itemName: "Plan",
		});

		// Conditional ending 1: Pro / high score
		c.endSlide({ jumpCondition: "score >= 20" });
		c.h1("VIP Pro Ending! Score: {$ score $}");

		// Default fallback ending
		c.endSlide();
		c.h1("Starter Ending! Score: {$ score $}");

		const container = document.createElement("div");
		document.body.appendChild(container);
		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
		});
		instance.init();
		await flush();

		// Initially score=0, price=29
		expect(instance.state.variables.score).toBe(0);
		expect(instance.state.variables.price).toBe(29);

		// Select "Pro"
		const proInput = container.querySelector('input[value="Pro"]');
		proInput.checked = true;
		proInput.dispatchEvent(new Event("input", { bubbles: true }));
		proInput.dispatchEvent(new Event("change", { bubbles: true }));

		expect(instance.state.variables.score).toBe(20);
		expect(instance.state.variables.price).toBe(99);
		expect(
			container
				.querySelector(".fmd-payment-card")
				.getAttribute("data-fmd-amount"),
		).toBe("99.00");

		// Simulate advancing from slide 1 (checkout) -> should pick VIP Pro Ending (index 2)
		instance.state.slideData.currentIndex = 1;
		const next = instance.getNextSlide();
		expect(next.slide.classList.contains("fmd-end-slide")).toBe(true);
		expect(next.slide.textContent).toContain("VIP Pro Ending!");

		// Switch back to Starter -> should fall through to Starter Ending (index 3)
		const starterInput = container.querySelector('input[value="Starter"]');
		starterInput.checked = true;
		starterInput.dispatchEvent(new Event("input", { bubbles: true }));
		starterInput.dispatchEvent(new Event("change", { bubbles: true }));
		expect(instance.state.variables.score).toBe(0);

		const fallback = instance.getNextSlide();
		expect(fallback.slide.textContent).toContain("Starter Ending!");

		container.remove();
	});

	test("Video slide layouts parse YouTube, Vimeo, and direct MP4 URLs", () => {
		const yt = parseSlide(
			"-> start\n@@ video = https://youtu.be/dQw4w9WgXcQ\n@@ media-layout = split-right\n# Welcome",
			true,
			true,
			{ showRestartBtn: false, submitBtnText: "" },
			"en",
		);
		expect(yt.template).toContain('data-fmd-media-layout="split-right"');
		expect(yt.template).toContain("https://www.youtube.com/embed/dQw4w9WgXcQ");

		const vimeo = parseSlide(
			"@@ video = https://vimeo.com/123456789\n@@ media-layout = float-left\n# Hi",
			false,
			false,
			{ showRestartBtn: false, submitBtnText: "" },
			"en",
		);
		expect(vimeo.template).toContain(
			"https://player.vimeo.com/video/123456789",
		);

		const mp4 = parseSlide(
			"-> end\n@@ video = /clip.mp4\n@@ media-layout = wallpaper\n# Done",
			true,
			false,
			{ showRestartBtn: false, submitBtnText: "" },
			"en",
		);
		expect(mp4.template).toContain('<video src="/clip.mp4"');
		expect(mp4.template).toContain("autoplay");
		expect(mp4.template).toContain("muted");
	});

	test("Choice enhancements: randomize, inline Other, exclusive None, min/max selections", async () => {
		const c = new Composer({ page: "single" });
		c.choiceInput("topics", {
			question: "Pick topics",
			choices: ["Design", "Engineering", "Marketing", "Product"],
			multiple: true,
			randomize: true,
			otherOption: true,
			noneOption: "None of the above",
			minSelections: 2,
			maxSelections: 2,
			required: true,
		});

		const container = document.createElement("div");
		document.body.appendChild(container);
		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
		});
		instance.init();
		await flush();

		const field = container.querySelector('[data-fmd-name="topics"]');
		expect(field.querySelector(".fmd-form-text").textContent).toBe(
			"Choose exactly 2",
		);

		const otherRadio = field.querySelector('[data-fmd-is-other="true"]');
		const noneCheck = field.querySelector('[data-fmd-is-none="true"]');
		const otherText = field.querySelector(".fmd-other-text-input");
		expect(otherRadio).not.toBeNull();
		expect(noneCheck).not.toBeNull();

		// Select 2 regular items -> remaining non-None items should disable due to maxSelections=2
		const regular = Array.from(
			field.querySelectorAll(
				".fmd-form-check-input:not([data-fmd-is-other]):not([data-fmd-is-none])",
			),
		);
		regular[0].checked = true;
		regular[0].dispatchEvent(new Event("change", { bubbles: true }));
		regular[1].checked = true;
		regular[1].dispatchEvent(new Event("change", { bubbles: true }));
		expect(regular[2].disabled).toBe(true);

		// Selecting exclusive "None of the above" unchecks all others and re-enables them
		noneCheck.checked = true;
		noneCheck.dispatchEvent(new Event("change", { bubbles: true }));
		expect(regular[0].checked).toBe(false);
		expect(regular[1].checked).toBe(false);
		expect(regular[2].disabled).toBe(false);

		// Selecting Other reveals inline text input and updates formData with typed answer
		otherRadio.checked = true;
		otherRadio.dispatchEvent(new Event("change", { bubbles: true }));
		expect(
			otherText
				.closest(".fmd-other-text-wrap")
				.classList.contains("fmd-d-none"),
		).toBe(false);
		otherText.value = "AI Agents";
		otherText.dispatchEvent(new Event("input", { bubbles: true }));
		expect(instance.state.formData.topics).toContain("AI Agents");

		container.remove();
	});

	test("Phone country flag picker and Welcome time-to-complete estimate", async () => {
		const c = new Composer({ page: "form-slides" });
		c.startSlide({ buttonText: "Start", showTimeEstimate: true });
		c.h1("Welcome");

		c.slide();
		c.telInput("phone", {
			question: "Phone",
			country: "US",
			availableCountries: ["US", "GB", "DE"],
		});

		const container = document.createElement("div");
		document.body.appendChild(container);
		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
		});
		instance.init();
		await flush();

		const estimate = container.querySelector(".fmd-time-estimate");
		expect(estimate).not.toBeNull();
		expect(estimate.textContent).toContain("Takes");

		const flagBtn = container.querySelector(".fmd-ui-phone-trigger");
		const nativeSel = container.querySelector(".fmd-form-countrycode-select");
		expect(flagBtn).not.toBeNull();
		expect(flagBtn.textContent).toContain("🇺🇸");

		// Open flag dropdown and pick GB
		flagBtn.click();
		const gbOpt = Array.from(
			container.querySelectorAll(".fmd-ui-phone-option"),
		).find((b) => b.textContent.includes("+44"));
		expect(gbOpt).not.toBeNull();
		gbOpt.click();
		expect(nativeSel.value).toBe("GB +44");
		expect(flagBtn.textContent).toContain("🇬🇧");

		container.remove();
	});

	test("Form gating: closed by date, closed by response cap, and password gate unlock", async () => {
		const c = new Composer({ page: "form-slides" });
		c.textInput("fullName", { question: "Full name" });

		// 1. Closed by past closeAfter date
		const closedContainer = document.createElement("div");
		document.body.appendChild(closedContainer);
		const closedForm = new Formsmd(c.template, closedContainer, {
			isFullPage: false,
			saveState: false,
			closeAfter: "2020-01-01T00:00:00Z",
		});
		closedForm.init();
		expect(closedContainer.querySelector(".fmd-gate-title").textContent).toBe(
			"This form is now closed",
		);
		closedContainer.remove();

		// 2. Closed by maxResponses
		const capContainer = document.createElement("div");
		document.body.appendChild(capContainer);
		const capForm = new Formsmd(c.template, capContainer, {
			isFullPage: false,
			saveState: false,
			maxResponses: 50,
			currentResponses: 50,
		});
		capForm.init();
		expect(capContainer.textContent).toContain("maximum number of responses");
		capContainer.remove();

		// 3. Password gate -> rejects wrong password, unlocks on right password
		const pwContainer = document.createElement("div");
		document.body.appendChild(pwContainer);
		const pwForm = new Formsmd(c.template, pwContainer, {
			isFullPage: false,
			saveState: false,
			password: "secret",
		});
		pwForm.init();

		const pwInput = pwContainer.querySelector(".fmd-gate-password-input");
		const pwGateForm = pwContainer.querySelector(".fmd-gate-password-form");
		expect(pwInput).not.toBeNull();

		pwInput.value = "wrong";
		pwGateForm.dispatchEvent(new Event("submit", { cancelable: true }));
		await flush(10);
		expect(
			pwContainer
				.querySelector(".fmd-gate-error")
				.classList.contains("fmd-d-none"),
		).toBe(false);

		pwInput.value = "secret";
		pwGateForm.dispatchEvent(new Event("submit", { cancelable: true }));
		await flush(40);
		expect(pwContainer.querySelector('input[name="fullName"]')).not.toBeNull();

		pwContainer.remove();
	});

	test("Auto-partial capture beacons partial answers when enabled", async () => {
		const origBeacon = navigator.sendBeacon;
		const sent = [];
		navigator.sendBeacon = jest.fn((url, body) => {
			sent.push({ url, body });
			return true;
		});

		const c = new Composer({
			page: "form-slides",
			postUrl: "/api/submit",
		});
		c.textInput("fullName", { question: "Full name" });
		c.slide();
		c.textInput("note", { question: "Note" });

		const container = document.createElement("div");
		document.body.appendChild(container);
		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
			autoSavePartial: true,
		});
		instance.init();
		await flush();

		const nameInput = container.querySelector('input[name="fullName"]');
		nameInput.value = "Ada";
		nameInput.dispatchEvent(new Event("input", { bubbles: true }));

		window.dispatchEvent(new Event("pagehide"));
		expect(sent.length).toBe(1);
		expect(sent[0].url).toBe("/api/submit");
		expect(sent[0].body.get("_partial")).toBe("true");
		expect(sent[0].body.get("fullName")).toBe("Ada");

		navigator.sendBeacon = origBeacon;
		container.remove();
	});

	test("FormsmdWidget mounts popup, slider, sidetab, and popover modes", async () => {
		const c = new Composer({ page: "form-slides" });
		c.textInput("q", { question: "Quick question" });

		const popup = FormsmdWidget.popup(c.template, { autoOpen: true });
		expect(popup.element.classList.contains("fmd-widget-popup")).toBe(true);
		expect(popup.element.classList.contains("fmd-widget-is-open")).toBe(true);
		popup.close();
		expect(popup.element.classList.contains("fmd-widget-is-open")).toBe(false);
		popup.destroy();

		const sidetab = FormsmdWidget.sidetab(c.template, {
			buttonText: "Give Feedback",
		});
		const tabBtn = sidetab.element.querySelector(".fmd-widget-sidetab-btn");
		expect(tabBtn.textContent).toBe("Give Feedback");
		tabBtn.click();
		expect(sidetab.element.classList.contains("fmd-widget-is-open")).toBe(true);
		sidetab.destroy();

		const popover = FormsmdWidget.popover(c.template);
		const popBtn = popover.element.querySelector(".fmd-widget-popover-btn");
		expect(popBtn.getAttribute("aria-expanded")).toBe("false");
		expect(
			popBtn.querySelector(".fmd-widget-popover-icon-open"),
		).not.toBeNull();
		expect(
			popBtn.querySelector(".fmd-widget-popover-icon-close"),
		).not.toBeNull();
		popBtn.click();
		expect(popover.element.classList.contains("fmd-widget-is-open")).toBe(true);
		expect(popBtn.getAttribute("aria-expanded")).toBe("true");
		popBtn.click();
		expect(popover.element.classList.contains("fmd-widget-is-open")).toBe(
			false,
		);
		expect(popBtn.getAttribute("aria-expanded")).toBe("false");
		popover.destroy();
	});

	test("FormsmdWidget isolates input IDs when same template is mounted inline and in a widget", async () => {
		const c = new Composer({ page: "form-slides" });
		c.choiceInput("tier", {
			question: "Pick a plan",
			required: true,
			choices: ["Starter", "Pro"],
		});

		const inlineContainer = document.createElement("div");
		document.body.appendChild(inlineContainer);
		const inlineForm = new Formsmd(c.template, inlineContainer, {
			isFullPage: false,
			saveState: false,
		});
		inlineForm.init();

		const sidetab = FormsmdWidget.sidetab(c.template, {
			formOptions: { saveState: false },
		});
		sidetab.open();
		await flush();

		const inlineRadio = inlineContainer.querySelector('input[value="Pro"]');
		const widgetRadio = sidetab.element.querySelector('input[value="Pro"]');
		const widgetLabel = sidetab.element.querySelector(
			`label[for="${widgetRadio.id}"]`,
		);

		expect(widgetRadio.id).not.toBe(inlineRadio.id);
		expect(widgetLabel).not.toBeNull();
		widgetLabel.click();

		expect(widgetRadio.checked).toBe(true);
		expect(inlineRadio.checked).toBe(false);

		sidetab.destroy();
		inlineContainer.remove();
	});

	test("Audit fixes: DOMPurify keeps name=role, Matrix isolates row radios, commas & bind spans in labels work, and table --- does not split slides", async () => {
		const { safeEvalExpression, isSafeUrl } = require("../src/helpers");
		const { parseSlides } = require("../src/slides-parse");

		// 1. Safe expression evaluator blocks prototype/constructor access
		expect(
			safeEvalExpression("score >= 50 and tier == 'Pro'", {
				score: 50,
				tier: "Pro",
			}),
		).toBe(true);
		expect(
			safeEvalExpression("range.constructor('return 1')()", { range: [] }),
		).toBeUndefined();
		expect(isSafeUrl("javascript:alert(1)")).toBe(false);
		expect(isSafeUrl("https://example.com")).toBe(true);

		// 2. Markdown table separator `| :--- | :--- |` does not split slides
		const tableHtml = parseSlides(
			"## Review\n| Field | Value |\n| :--- | :--- |\n| Name | Ada |",
			true,
			{ showRestartBtn: false, submitBtnText: "" },
			"en",
			"---",
		);
		expect((tableHtml.match(/class="fmd-slide/g) || []).length).toBe(2); // 1 body + 1 default end

		// 3. DOMPurify keeps name="role", Matrix keeps distinct row names,
		//    commas in choice labels stay intact, and {$ var $} works in question labels
		const c = new Composer({ page: "form-slides" });
		c.variables({ total: 99 });
		c.choiceInput("role", {
			question: "Your role (Total: ${$ total $})",
			required: true,
			choices: ["Designer", "Yes, show me an error"],
		});
		c.slide();
		c.matrixInput("satisfaction", {
			question: "Rate features",
			rows: ["Visual polish", "Animations"],
			columns: ["Good", "Great"],
		});

		const container = document.createElement("div");
		document.body.appendChild(container);
		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
			sanitize: true,
		});
		instance.init();
		await flush();

		const roleRadios = container.querySelectorAll('input[name="role"]');
		expect(roleRadios.length).toBe(2);
		expect(roleRadios[1].value).toBe("Yes, show me an error");

		const bindSpan = container.querySelector(
			".fmd-form-question span[data-fmd-bind-total]",
		);
		expect(bindSpan).not.toBeNull();
		expect(bindSpan.innerText).toBe(99);

		const matrixRadios = container.querySelectorAll(".fmd-matrix-input");
		expect(matrixRadios.length).toBe(4);
		expect(matrixRadios[0].name).toBe("satisfaction__row_0");
		expect(matrixRadios[2].name).toBe("satisfaction__row_1");

		instance.destroy();
		container.remove();
	});

	test("Audit fixes: widget destroy cleans up style & listeners, untouched forms skip partial beacon, Escape closes only topmost widget", async () => {
		const origBeacon = navigator.sendBeacon;
		const sent = [];
		navigator.sendBeacon = jest.fn((url, body) => {
			sent.push({ url, body });
			return true;
		});

		const c = new Composer({ page: "form-slides", postUrl: "/api/submit" });
		c.variables({ score: 0 });
		c.textInput("fullName", { question: "Name" });

		const stylesBefore = document.head.querySelectorAll("style").length;
		const pop1 = FormsmdWidget.popover(c.template, {
			formOptions: { saveState: false, autoSavePartial: true },
		});
		pop1.open();
		const pop2 = FormsmdWidget.popup(c.template, {
			autoOpen: true,
			formOptions: { saveState: false, autoSavePartial: true },
		});
		await flush();

		// Untouched forms should NOT fire partial beacon
		window.dispatchEvent(new Event("pagehide"));
		expect(sent.length).toBe(0);

		// One Escape closes ONLY topmost widget (pop2), keeping pop1 open
		document.dispatchEvent(
			new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
		);
		expect(pop2.element.classList.contains("fmd-widget-is-open")).toBe(false);
		expect(pop1.element.classList.contains("fmd-widget-is-open")).toBe(true);

		pop1.destroy();
		pop2.destroy();
		expect(document.head.querySelectorAll("style").length).toBe(stylesBefore);

		navigator.sendBeacon = origBeacon;
	});
});
