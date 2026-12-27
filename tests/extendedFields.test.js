"use strict";

const { Composer } = require("../src/composer");
const { Formsmd } = require("../src/main");
const {
	createAddressField,
	createSliderField,
	createRankingField,
	createMatrixField,
	createSignatureField,
	createMediaField,
	createPaymentField,
	createSchedulingField,
	createAIFollowupField,
	createGoogleDriveField,
} = require("../src/form-field-create");

describe("Extended field types", () => {
	test("field creators generate expected HTML markup", () => {
		expect(
			createAddressField("addr", true, "", "question=Address", "|", "", "en"),
		).toContain('data-fmd-type="address"');

		expect(
			createSliderField(
				"budget",
				false,
				"",
				"question=Budget | min=10 | max=200 | unit=$",
				"|",
				"",
				"en",
			),
		).toContain('type="range"');

		expect(
			createRankingField(
				"rank",
				true,
				"",
				"question=Rank | choices=Alpha, Beta, Gamma",
				"|",
				"",
				"en",
			),
		).toContain('data-fmd-rank-value="Alpha"');

		expect(
			createMatrixField(
				"grid",
				true,
				"",
				"question=Matrix | rows=Speed, UX | columns=Low, High",
				"|",
				"",
				"en",
			),
		).toContain('data-fmd-matrix-row="Speed"');

		expect(
			createSignatureField("sig", true, "", "question=Sign", "|", "", "en"),
		).toContain("fmd-signature-canvas");

		expect(
			createMediaField(
				"vid",
				"video",
				true,
				"",
				"question=Video | maxduration=90",
				"|",
				"",
				"en",
			),
		).toContain('data-fmd-media-mode="video"');

		expect(
			createMediaField(
				"aud",
				"audio",
				false,
				"",
				"question=Audio",
				"|",
				"",
				"en",
			),
		).toContain("fmd-audio-waveform");

		expect(
			createPaymentField(
				"pay",
				true,
				"",
				"question=Pay | amount=49 | currency=USD | itemname=Pro",
				"|",
				"",
				"en",
			),
		).toContain("$49.00");

		expect(
			createSchedulingField(
				"book",
				true,
				"",
				"question=Book | duration=45",
				"|",
				"",
				"en",
			),
		).toContain("45 min meeting");

		expect(
			createAIFollowupField(
				"ai",
				false,
				"",
				"question=Follow up | sourcefield=bio",
				"|",
				"",
				"en",
			),
		).toContain('data-fmd-source-field="bio"');

		expect(
			createGoogleDriveField("doc", true, "", "question=Drive", "|", "", "en"),
		).toContain('data-fmd-type="google-drive"');
	});

	test("Composer generates valid Markdown for all 11 extended field types and Formsmd initializes them", () => {
		const c = new Composer({ page: "single" });
		c.addressInput("addr", { question: "Address", required: true });
		c.sliderInput("spend", {
			question: "Spend",
			min: 0,
			max: 100,
			value: 40,
			unit: "$",
		});
		c.rankingInput("rank", {
			question: "Rank",
			choices: ["First", "Second", "Third"],
		});
		c.matrixInput("matrix", {
			question: "Matrix",
			rows: ["Row 1", "Row 2"],
			columns: ["Col A", "Col B"],
			required: true,
		});
		c.signatureInput("sig", { question: "Sign", required: true });
		c.videoInput("vid", { question: "Video", maxDuration: 60 });
		c.audioInput("aud", { question: "Audio", maxDuration: 30 });
		c.paymentInput("pay", {
			question: "Pay",
			amount: 19,
			currency: "USD",
			itemName: "Ticket",
			required: true,
		});
		c.schedulingInput("slot", {
			question: "Book",
			duration: 30,
			required: true,
		});
		c.aiFollowup("ai", {
			question: "Tell me more",
			sourceField: "addr",
		});
		c.googleDriveInput("drive", { question: "Drive doc", required: true });

		const container = document.createElement("div");
		container.classList.add("fmd-root");
		document.body.appendChild(container);

		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
		});
		instance.init();

		// Wait for getRemoteData microtask promise inside _init
		return new Promise((resolve) => setTimeout(resolve, 20)).then(() => {
			// Verify all 11 field types rendered
			expect(
				container.querySelector('[data-fmd-type="address"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="slider"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="ranking"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="matrix"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="signature"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-media-mode="video"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-media-mode="audio"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="payment"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="scheduling"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="ai-followup"]'),
			).not.toBeNull();
			expect(
				container.querySelector('[data-fmd-type="google-drive"]'),
			).not.toBeNull();

			// Verify ranking reorder via rank <select> dropdown updates formData
			const secondSelect = container.querySelectorAll(".fmd-ranking-select")[1];
			secondSelect.value = "1";
			secondSelect.dispatchEvent(new Event("change", { bubbles: true }));
			expect(instance.state.formData.rank).toEqual([
				"Second",
				"First",
				"Third",
			]);

			// Verify slider editable pill updates slider & formData
			const sliderPillInput = container.querySelector(
				".fmd-slider-value-input",
			);
			sliderPillInput.value = "75";
			sliderPillInput.dispatchEvent(new Event("input", { bubbles: true }));
			expect(instance.state.formData.spend).toBe(75);

			// Verify signature Type tab updates formData
			const sigTypeInput = container.querySelector(".fmd-signature-type-input");
			sigTypeInput.value = "Ada Lovelace";
			sigTypeInput.dispatchEvent(new Event("input", { bubbles: true }));
			expect(instance.state.formData.sig).toBe("Ada Lovelace");

			// Verify payment test-mode confirmation updates formData
			container.querySelector(".fmd-payment-confirm-btn").click();
			expect(instance.state.formData.pay).toContain("USD 19.00");

			// Verify scheduling slot selection updates formData
			container.querySelector(".fmd-schedule-slot-btn").click();
			expect(instance.state.formData.slot).toContain("09:00 AM");

			// Verify Google Drive URL input updates formData
			const driveUrl = container.querySelector(".fmd-gdrive-url-input");
			driveUrl.value = "https://drive.google.com/file/d/abc123/view";
			driveUrl.dispatchEvent(new Event("input", { bubbles: true }));
			expect(instance.state.formData.drive).toBe(
				"https://drive.google.com/file/d/abc123/view",
			);

			container.remove();
		});
	});

	test("DateInput enhances into MM / DD / YYYY segmented inputs synced with native date input", () => {
		const c = new Composer({ page: "single" });
		c.dateInput("eventDate", { question: "Pick a date", required: true });

		const container = document.createElement("div");
		container.classList.add("fmd-root");
		document.body.appendChild(container);

		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
		});
		instance.init();

		return new Promise((resolve) => setTimeout(resolve, 20)).then(() => {
			const nativeDate = container.querySelector('input[type="date"]');
			const month = container.querySelector(".fmd-ui-date-month");
			const day = container.querySelector(".fmd-ui-date-day");
			const year = container.querySelector(".fmd-ui-date-year");

			expect(month).not.toBeNull();
			expect(day).not.toBeNull();
			expect(year).not.toBeNull();

			month.value = "5";
			month.dispatchEvent(new Event("input", { bubbles: true }));
			expect(month.value).toBe("05");

			day.value = "19";
			day.dispatchEvent(new Event("input", { bubbles: true }));

			year.value = "2026";
			year.dispatchEvent(new Event("input", { bubbles: true }));

			expect(nativeDate.value).toBe("2026-05-19");
			expect(instance.state.formData.eventDate).toBe("2026-05-19");

			container.remove();
		});
	});

	test("Per-slide image placements work on startSlide, slide, and endSlide", () => {
		const c = new Composer({ page: "form-slides" });
		c.startSlide({
			buttonText: "Begin",
			image: "/welcome.png",
			imageLayout: "split-right",
			imageAlt: "Welcome hero",
			imageFocalPoint: "50% 30%",
			imageBrightness: 90,
		});
		c.h1("Hello");

		c.slide({
			image: "/question.png",
			imageLayout: "float-left",
			imageAlt: "Question image",
		});
		c.textInput("name", { question: "Name" });

		c.endSlide({
			image: "/thanks.png",
			imageLayout: "wallpaper",
			imageAlt: "Thank you wallpaper",
			imageBrightness: 75,
		});
		c.h1("All done");

		const container = document.createElement("div");
		container.classList.add("fmd-root");
		document.body.appendChild(container);

		const instance = new Formsmd(c.template, container, {
			isFullPage: false,
			saveState: false,
		});
		instance.init();

		return new Promise((resolve) => setTimeout(resolve, 30)).then(() => {
			const slides = container.querySelectorAll(".fmd-slide");
			expect(slides.length).toBe(3);

			// Start slide: split-right + focal point + brightness + active root attr
			expect(slides[0].getAttribute("data-fmd-media-layout")).toBe(
				"split-right",
			);
			const startImg = slides[0].querySelector(".fmd-slide-media-img");
			expect(startImg.getAttribute("src")).toBe("/welcome.png");
			expect(startImg.getAttribute("alt")).toBe("Welcome hero");
			expect(startImg.style.getPropertyValue("--fmd-media-focal")).toBe(
				"50% 30%",
			);
			expect(startImg.style.getPropertyValue("--fmd-media-brightness")).toBe(
				"0.9",
			);
			const rootEl = container.querySelector(".fmd-root");
			expect(rootEl.getAttribute("data-fmd-active-media-layout")).toBe(
				"split-right",
			);

			// Question slide: float-left
			expect(slides[1].getAttribute("data-fmd-media-layout")).toBe(
				"float-left",
			);
			expect(
				slides[1].querySelector(".fmd-slide-media-img").getAttribute("src"),
			).toBe("/question.png");

			// End slide: wallpaper + brightness
			expect(slides[2].getAttribute("data-fmd-media-layout")).toBe("wallpaper");
			expect(
				slides[2]
					.querySelector(".fmd-slide-media-img")
					.style.getPropertyValue("--fmd-media-brightness"),
			).toBe("0.75");

			container.remove();
		});
	});
});
