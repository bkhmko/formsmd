/* global Composer, Formsmd, FormsmdWidget */
(function () {
	"use strict";

	const DRAFT_KEY = "fmd_studio_draft_v1";

	const TYPE_CATALOG = [
		{
			category: "Screens",
			items: [
				{ type: "welcome", label: "Welcome Screen", icon: "👋" },
				{ type: "statement", label: "Statement / Info", icon: "¶" },
				{ type: "end", label: "Ending Screen", icon: "✓" },
			],
		},
		{
			category: "Contact & Text",
			items: [
				{ type: "text", label: "Short Text", icon: "Aa" },
				{ type: "longtext", label: "Long Text", icon: "≡" },
				{ type: "email", label: "Email", icon: "@" },
				{ type: "phone", label: "Phone Number", icon: "☎" },
				{ type: "url", label: "Website URL", icon: "🔗" },
				{ type: "contact", label: "Contact Info", icon: "👤" },
				{ type: "address", label: "Address", icon: "⌂" },
			],
		},
		{
			category: "Choices",
			items: [
				{ type: "choice", label: "Multiple Choice", icon: "◉" },
				{ type: "checkboxes", label: "Checkboxes", icon: "☑" },
				{ type: "dropdown", label: "Dropdown", icon: "▾" },
				{ type: "yesno", label: "Yes / No", icon: "Y/N" },
				{ type: "picture", label: "Picture Choice", icon: "🖼" },
				{ type: "ranking", label: "Ranking", icon: "⇅" },
				{ type: "matrix", label: "Matrix / Grid", icon: "▦" },
			],
		},
		{
			category: "Numbers & Scales",
			items: [
				{ type: "number", label: "Number", icon: "#" },
				{ type: "rating", label: "Star / Heart Rating", icon: "★" },
				{ type: "nps", label: "Opinion Scale / NPS", icon: "10" },
				{ type: "slider", label: "Slider", icon: "⎯●" },
			],
		},
		{
			category: "Date & Media",
			items: [
				{ type: "date", label: "Date", icon: "📅" },
				{ type: "time", label: "Time", icon: "🕒" },
				{ type: "datetime", label: "Date & Time", icon: "📆" },
				{ type: "file", label: "File Upload", icon: "⇪" },
				{ type: "signature", label: "Signature", icon: "✍" },
				{ type: "video", label: "Video Recorder", icon: "🎥" },
				{ type: "audio", label: "Audio Recorder", icon: "🎙" },
				{ type: "gdrive", label: "Google Drive", icon: "▲" },
			],
		},
		{
			category: "Advanced",
			items: [
				{ type: "payment", label: "Payment", icon: "$" },
				{ type: "scheduling", label: "Scheduling", icon: "🗓" },
				{ type: "aifollowup", label: "AI Follow-up", icon: "✦" },
			],
		},
	];

	const TYPE_META = {};
	for (const cat of TYPE_CATALOG) {
		for (const item of cat.items) {
			TYPE_META[item.type] = item;
		}
	}

	const SAMPLE_IMAGES = [
		{ label: "Welcome", url: "/playground/img/welcome-hero.svg" },
		{ label: "Calendar", url: "/playground/img/calendar-float.svg" },
		{ label: "Thanks", url: "/playground/img/thanks-hero.svg" },
		{ label: "Mountains", url: "/playground/img/mountains.svg" },
		{ label: "City", url: "/playground/img/city.svg" },
	];

	let idCounter = 1;
	const uid = () => `s_${Date.now().toString(36)}_${idCounter++}`;

	function escapeHtml(str) {
		return String(str || "")
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	function safeJsonForScript(val, indent) {
		return JSON.stringify(val, null, indent)
			.replace(/</g, "\\u003c")
			.replace(/>/g, "\\u003e")
			.replace(/\u2028/g, "\\u2028")
			.replace(/\u2029/g, "\\u2029");
	}

	function smartQuote(str) {
		let open = true;
		return String(str || "").replace(/"/g, () => {
			const q = open ? "\u201c" : "\u201d";
			open = !open;
			return q;
		});
	}

	function sanitizeParam(str) {
		return String(str ?? "")
			.replace(/\r?\n/g, " ")
			.replace(/\|/g, "&#124;")
			.trim();
	}

	function sanitizeListItem(str) {
		return smartQuote(sanitizeParam(str));
	}

	function sanitizeBody(str) {
		return String(str ?? "")
			.split(/\r?\n/)
			.map((line) => {
				const t = line.trim();
				if (
					t.startsWith("#!") ||
					/^-{3,}$/.test(t) ||
					t.startsWith("->") ||
					t.startsWith("@@") ||
					/^[a-zA-Z_$][a-zA-Z0-9_$]*\s*\*?\s*=\s*\w+\(/.test(t)
				) {
					return `\\${line}`;
				}
				return line;
			})
			.join("\n");
	}

	function sanitizeCondition(str) {
		return String(str ?? "")
			.replace(/\r?\n/g, " ")
			.replace(/->/g, "")
			.replace(/\|/g, "")
			.trim();
	}

	const VALID_SLOT_RE = /^(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:AM|PM))?$/i;

	const LIGHT_THEME_DEFAULTS = {
		backgroundColor: "#f3f3f3",
		color: "#111111",
		accent: "#111111",
		accentForeground: "#ffffff",
	};
	const DARK_THEME_DEFAULTS = {
		backgroundColor: "#141414",
		color: "#f5f5f5",
		accent: "#ffffff",
		accentForeground: "#111111",
	};

	function matchesThemePalette(s, palette) {
		return (
			String(s.backgroundColor || "").toLowerCase() ===
				palette.backgroundColor &&
			String(s.color || "").toLowerCase() === palette.color &&
			String(s.accent || "").toLowerCase() === palette.accent &&
			String(s.accentForeground || "").toLowerCase() ===
				palette.accentForeground
		);
	}

	let toastTimer = null;
	function showToast(message, opts) {
		const toast = document.getElementById("studio-toast");
		if (!toast) {
			return;
		}
		const o = opts || {};
		if (toastTimer) {
			clearTimeout(toastTimer);
			toastTimer = null;
		}
		toast.innerHTML = "";
		toast.classList.toggle("is-error", Boolean(o.isError));
		const span = document.createElement("span");
		span.textContent = message;
		toast.appendChild(span);
		if (typeof o.undoFn === "function") {
			const undoBtn = document.createElement("button");
			undoBtn.type = "button";
			undoBtn.className = "studio-toast-btn";
			undoBtn.textContent = "Undo";
			undoBtn.addEventListener("click", () => {
				toast.hidden = true;
				if (toastTimer) {
					clearTimeout(toastTimer);
					toastTimer = null;
				}
				o.undoFn();
			});
			toast.appendChild(undoBtn);
		}
		toast.hidden = false;
		toastTimer = setTimeout(
			() => {
				toast.hidden = true;
				toastTimer = null;
			},
			o.undoFn ? 5500 : 3500,
		);
	}

	function slugifyFieldName(text, fallback) {
		const clean = String(text || "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "_")
			.replace(/^_+|_+$/g, "")
			.replace(/^(\d)/, "q_$1");
		return clean.slice(0, 28) || fallback || `field_${idCounter++}`;
	}

	function createDefaultSlide(type, existingSlides) {
		const taken = new Set(
			(existingSlides || []).map((s) => s.name).filter(Boolean),
		);
		const uniqueName = (base) => {
			if (!taken.has(base)) {
				return base;
			}
			let n = 2;
			while (taken.has(`${base}${n}`)) {
				n++;
			}
			return `${base}${n}`;
		};

		const base = {
			id: uid(),
			type,
			name: "",
			question: "",
			description: "",
			required: false,
			placeholder: "",
			buttonText: "",
			autoAdvance: "inherit",
			group: "",
			groupTitle: "",
			jumpCondition: "",
			calculations: [],
			media: {
				image: "",
				video: "",
				layout: "stack",
				alt: "",
				focalPoint: "",
				brightness: 100,
			},
		};

		switch (type) {
			case "welcome":
				return {
					...base,
					heading: "Welcome!",
					body: "This will only take a minute.",
					buttonText: "Start",
					timeEstimate: "auto",
					media: { ...base.media, image: "/playground/img/welcome-hero.svg" },
				};
			case "statement":
				return {
					...base,
					heading: "Quick heads up",
					body: "Share context or instructions before the next question.",
					buttonText: "Continue",
				};
			case "end":
				return {
					...base,
					heading: "Thank you!",
					body: "Your response has been recorded.",
					redirectUrl: "",
					share: true,
					downloadSummary: true,
					media: { ...base.media, image: "/playground/img/thanks-hero.svg" },
				};
			case "text":
				return {
					...base,
					name: uniqueName("fullName"),
					question: "What's your name?",
					placeholder: "Jane Doe",
					required: true,
				};
			case "longtext":
				return {
					...base,
					name: uniqueName("details"),
					question: "Tell us a bit more",
					placeholder: "Type your answer here...",
				};
			case "email":
				return {
					...base,
					name: uniqueName("email"),
					question: "What's your work email?",
					placeholder: "name@company.com",
					required: true,
				};
			case "phone":
				return {
					...base,
					name: uniqueName("phone"),
					question: "What's your phone number?",
					country: "US",
					availableCountries: "US, CA, GB, DE, FR, AU, JP, IN",
				};
			case "url":
				return {
					...base,
					name: uniqueName("website"),
					question: "What's your website URL?",
					placeholder: "https://example.com",
				};
			case "contact":
				return {
					...base,
					name: uniqueName("contact"),
					heading: "Contact information",
					required: true,
				};
			case "address":
				return {
					...base,
					name: uniqueName("address"),
					question: "What's your mailing address?",
				};
			case "choice":
				return {
					...base,
					name: uniqueName("choice"),
					question: "Which option fits best?",
					choices: ["Option A", "Option B", "Option C"],
					randomize: false,
					otherOption: false,
					noneOption: "",
					required: true,
				};
			case "checkboxes":
				return {
					...base,
					name: uniqueName("topics"),
					question: "Select all that apply",
					choices: ["Product", "Design", "Engineering", "Operations"],
					randomize: false,
					otherOption: true,
					noneOption: "",
					minSelections: "",
					maxSelections: "",
				};
			case "dropdown":
				return {
					...base,
					name: uniqueName("department"),
					question: "Which team are you on?",
					options: ["Engineering", "Design", "Marketing", "Sales", "Ops"],
					required: true,
				};
			case "yesno":
				return {
					...base,
					name: uniqueName("confirm"),
					question: "Would you like a follow-up?",
					required: true,
				};
			case "picture":
				return {
					...base,
					name: uniqueName("vibe"),
					question: "Pick your favorite style",
					choices: [
						{ label: "Mountains", image: "/playground/img/mountains.svg" },
						{ label: "Beach", image: "/playground/img/beach.svg" },
						{ label: "Forest", image: "/playground/img/forest.svg" },
						{ label: "City", image: "/playground/img/city.svg" },
					],
					multiple: false,
				};
			case "ranking":
				return {
					...base,
					name: uniqueName("priorities"),
					question: "Rank these from most to least important",
					choices: ["Speed", "Ease of use", "Integrations", "Pricing"],
				};
			case "matrix":
				return {
					...base,
					name: uniqueName("ratingGrid"),
					question: "How would you rate each area?",
					rows: ["Onboarding", "Performance", "Support"],
					columns: ["Poor", "Okay", "Good", "Great"],
				};
			case "number":
				return {
					...base,
					name: uniqueName("teamSize"),
					question: "How many people are on your team?",
					min: "1",
					max: "10000",
					step: "1",
				};
			case "rating":
				return {
					...base,
					name: uniqueName("rating"),
					question: "How would you rate your experience?",
					outOf: 5,
					icon: "star",
					required: true,
				};
			case "nps":
				return {
					...base,
					name: uniqueName("nps"),
					question: "How likely are you to recommend us?",
					startAt: 0,
					outOf: 10,
					labelStart: "Not likely",
					labelEnd: "Extremely likely",
					required: true,
				};
			case "slider":
				return {
					...base,
					name: uniqueName("budget"),
					question: "What is your estimated monthly budget?",
					min: 0,
					max: 5000,
					step: 250,
					unit: "$",
					defaultValue: 1500,
				};
			case "date":
				return {
					...base,
					name: uniqueName("targetDate"),
					question: "What's your target date?",
					dateFormat: "MM/DD/YYYY",
					calendar: true,
					min: "",
					max: "",
				};
			case "time":
				return {
					...base,
					name: uniqueName("preferredTime"),
					question: "What time works best?",
				};
			case "datetime":
				return {
					...base,
					name: uniqueName("eventTime"),
					question: "Select a date and time",
				};
			case "file":
				return {
					...base,
					name: uniqueName("attachment"),
					question: "Upload any supporting files",
					sizeLimit: 10,
					multiple: false,
					maxFiles: "",
					imageOnly: false,
					accept: "",
				};
			case "signature":
				return {
					...base,
					name: uniqueName("signature"),
					question: "Please sign below",
				};
			case "video":
				return {
					...base,
					name: uniqueName("videoNote"),
					question: "Record a short video",
					maxDuration: 60,
				};
			case "audio":
				return {
					...base,
					name: uniqueName("voiceNote"),
					question: "Record a quick voice note",
					maxDuration: 60,
				};
			case "gdrive":
				return {
					...base,
					name: uniqueName("driveDoc"),
					question: "Attach a Google Drive document",
				};
			case "payment":
				return {
					...base,
					name: uniqueName("payment"),
					question: "Complete payment",
					itemName: "Order Total",
					amount: "49",
					amountVar: "",
					currency: "USD",
					provider: "stripe",
					recurring: "",
					checkoutUrl: "",
					stripeKey: "",
					intentUrl: "",
				};
			case "scheduling":
				return {
					...base,
					name: uniqueName("meeting"),
					question: "Pick a time to meet",
					url: "",
					duration: 30,
					slots: "09:00 AM, 10:30 AM, 01:00 PM, 02:30 PM, 04:00 PM",
					slotsUrl: "",
					bookUrl: "",
				};
			case "aifollowup":
				return {
					...base,
					name: uniqueName("followup"),
					question: "Could you elaborate on your previous answer?",
					sourceField: "",
					endpoint: "/api/ai-followup",
					prompt: "Ask one concise clarifying question.",
				};
			default:
				return base;
		}
	}

	function defaultSettings() {
		return {
			id: "company-form",
			title: "Lead Capture Form",
			postUrl: "/api/submit",
			colorScheme: "light",
			accent: "#111111",
			accentForeground: "#ffffff",
			backgroundColor: "#f3f3f3",
			color: "#111111",
			fontFamily: "",
			rounded: "default",
			colorSchemeToggle: false,
			pageProgress: "show",
			restartButton: true,
			autoAdvance: "on",
			dateFormat: "MM/DD/YYYY",
			hiddenFields: "utm_source",
			urlPrefill: true,
			languageSwitcher: "",
			autoSavePartial: false,
			preventDuplicateSubmissions: false,
			password: "",
			closeAfter: "",
			variablesJson: "",
			embedMode: "inline",
			embedIsolate: "none",
			embedButtonText: "Open form",
			embedAutoClose: 0,
		};
	}

	function createPreset(presetName) {
		const s = defaultSettings();
		if (presetName === "blank") {
			s.id = "new-form";
			s.title = "Untitled Form";
			return {
				settings: s,
				slides: [createDefaultSlide("text", []), createDefaultSlide("end", [])],
			};
		}

		if (presetName === "feedback") {
			s.id = "customer-feedback";
			s.title = "Customer Feedback";
			s.accent = "#2563eb";
			const s1 = {
				...createDefaultSlide("welcome", []),
				heading: "How are we doing?",
				body: "Share quick feedback to help us improve.",
				buttonText: "Give feedback",
			};
			const s2 = createDefaultSlide("nps", [s1]);
			const s3 = {
				...createDefaultSlide("matrix", [s1, s2]),
				name: "areas",
				question: "Rate each part of the experience",
			};
			const s4 = {
				...createDefaultSlide("longtext", [s1, s2, s3]),
				name: "suggestions",
				question: "What's one thing we could improve?",
			};
			const s5 = {
				...createDefaultSlide("end", [s1, s2, s3, s4]),
				heading: "Thanks for your feedback!",
				body: "We read every single response.",
			};
			return { settings: s, slides: [s1, s2, s3, s4, s5] };
		}

		if (presetName === "quiz") {
			s.id = "plan-finder";
			s.title = "Interactive Plan Quiz";
			s.variablesJson = JSON.stringify({ score: 0, price: 29 });
			s.languageSwitcher = "en, es, fr";
			const s1 = {
				...createDefaultSlide("welcome", []),
				heading: "Find the right plan",
				body: "Source: {$ utm_source | direct $} · Answer 3 quick questions to get a tailored recommendation.",
				buttonText: "Start quiz",
			};
			const s2 = {
				...createDefaultSlide("choice", [s1]),
				name: "tier",
				question: "What best describes your team?",
				choices: ["Starter (1–5 people)", "Pro (6–50 people)", "Enterprise"],
				calculations: [
					{
						target: "score",
						op: "+=",
						value: "50",
						when: "tier != 'Starter (1–5 people)'",
					},
					{
						target: "price",
						op: "=",
						value: "99",
						when: "tier != 'Starter (1–5 people)'",
					},
				],
			};
			const s3 = {
				...createDefaultSlide("checkboxes", [s1, s2]),
				name: "needs",
				question: "Which features matter most?",
				choices: ["Analytics", "SSO", "Webhooks", "Custom Domain"],
				randomize: true,
				minSelections: "1",
				maxSelections: "2",
			};
			const s4 = {
				...createDefaultSlide("payment", [s1, s2, s3]),
				name: "checkout",
				question: "Your estimated total is ${$ price $} (Score: {$ score $})",
				itemName: "Recommended Plan",
				amount: "29",
				amountVar: "price",
			};
			const endPro = {
				...createDefaultSlide("end", [s1, s2, s3, s4]),
				heading: "Welcome to Pro! (Score: {$ score $})",
				body: "Our team has your answers and will reach out shortly.",
				jumpCondition: "score >= 50",
			};
			const endDefault = {
				...createDefaultSlide("end", [s1, s2, s3, s4, endPro]),
				heading: "You're set on Starter!",
				body: "Your response has been recorded.",
			};
			return {
				settings: s,
				slides: [s1, s2, s3, s4, endPro, endDefault],
			};
		}

		if (presetName === "event") {
			s.id = "event-rsvp";
			s.title = "Event Registration";
			const s1 = {
				...createDefaultSlide("welcome", []),
				heading: "Reserve your seat",
				body: "Join us for our upcoming product workshop.",
				buttonText: "RSVP now",
				media: {
					image: "/playground/img/calendar-float.svg",
					video: "",
					layout: "float-right",
					alt: "Event calendar",
					focalPoint: "",
					brightness: 100,
				},
			};
			const s2 = {
				...createDefaultSlide("text", [s1]),
				name: "attendeeName",
				question: "What's your full name?",
				group: "attendee",
				groupTitle: "Attendee Info",
			};
			const s3 = {
				...createDefaultSlide("email", [s1, s2]),
				name: "attendeeEmail",
				question:
					"Where should we send the calendar invite, {$ attendeeName | friend $}?",
				group: "attendee",
			};
			const s4 = {
				...createDefaultSlide("scheduling", [s1, s2, s3]),
				name: "sessionSlot",
				question: "Choose a workshop session",
				duration: 45,
			};
			const s5 = {
				...createDefaultSlide("end", [s1, s2, s3, s4]),
				heading: "You're registered, {$ attendeeName | friend $}!",
				body: "We'll see you at your selected session.",
			};
			return { settings: s, slides: [s1, s2, s3, s4, s5] };
		}

		// Default: Lead Capture
		s.id = "lead-capture";
		s.title = "Lead Capture Form";
		const w = {
			...createDefaultSlide("welcome", []),
			heading: "Let's get started",
			body: "Tell us a little about your project and we'll follow up within 1 business day.",
			buttonText: "Start",
		};
		const q1 = {
			...createDefaultSlide("text", [w]),
			name: "fullName",
			question: "First, what's your name?",
			group: "about",
			groupTitle: "About You",
		};
		const q2 = {
			...createDefaultSlide("email", [w, q1]),
			name: "email",
			question:
				"Nice to meet you, {$ fullName | there $}! What's your work email?",
			group: "about",
		};
		const q3 = {
			...createDefaultSlide("choice", [w, q1, q2]),
			name: "interest",
			question: "What are you looking to build?",
			choices: ["Internal tools", "Customer portal", "Marketing site"],
			otherOption: true,
		};
		const q4 = {
			...createDefaultSlide("date", [w, q1, q2, q3]),
			name: "launchDate",
			question: "When are you hoping to launch?",
			dateFormat: "MM/DD/YYYY",
			calendar: true,
		};
		const end = {
			...createDefaultSlide("end", [w, q1, q2, q3, q4]),
			heading: "Thanks, {$ fullName | friend $}!",
			body: "We've received your request and will be in touch soon.",
		};
		return { settings: s, slides: [w, q1, q2, q3, q4, end] };
	}

	// Coerce a value from an untrusted draft to the type of its default.
	function coerceLike(defaultVal, val) {
		if (val === undefined) {
			return defaultVal;
		}
		if (typeof defaultVal === "string") {
			return typeof val === "string"
				? val
				: typeof val === "number" || typeof val === "boolean"
					? String(val)
					: defaultVal;
		}
		if (typeof defaultVal === "boolean") {
			return typeof val === "boolean" ? val : defaultVal;
		}
		if (typeof defaultVal === "number") {
			const n = Number(val);
			return val !== "" && val !== null && Number.isFinite(n) ? n : defaultVal;
		}
		if (Array.isArray(defaultVal)) {
			return Array.isArray(val) ? val : defaultVal;
		}
		return val;
	}

	// Keys with no default: keep strings/booleans/arrays, stringify numbers,
	// drop nulls and stray objects so `.trim()` and friends never crash.
	function coerceUnknown(val) {
		if (
			typeof val === "string" ||
			typeof val === "boolean" ||
			Array.isArray(val)
		) {
			return val;
		}
		if (typeof val === "number") {
			return Number.isFinite(val) ? String(val) : undefined;
		}
		return undefined;
	}

	function normalizeChoiceList(list, allowObjects) {
		if (!Array.isArray(list)) {
			return null;
		}
		const out = [];
		for (const item of list) {
			if (typeof item === "string") {
				out.push(item);
			} else if (typeof item === "number" || typeof item === "boolean") {
				out.push(String(item));
			} else if (allowObjects && item && typeof item === "object") {
				const label = coerceUnknown(item.label);
				if (typeof label !== "string" || !label) {
					continue;
				}
				const clean = { label };
				for (const k of ["value", "image", "alt"]) {
					const v = coerceUnknown(item[k]);
					if (typeof v === "string") {
						clean[k] = v;
					}
				}
				out.push(clean);
			}
		}
		return out;
	}

	function normalizeSlide(raw, existingSlides, usedIds) {
		const obj = raw && typeof raw === "object" ? raw : {};
		const type =
			typeof obj.type === "string" && TYPE_META[obj.type] ? obj.type : "text";
		const base = createDefaultSlide(type, existingSlides);
		const merged = { ...base, type };
		for (const [k, v] of Object.entries(obj)) {
			if (k === "type" || k === "media" || k === "__proto__") {
				continue;
			}
			if (Object.prototype.hasOwnProperty.call(base, k)) {
				merged[k] = coerceLike(base[k], v);
			} else {
				const cv = coerceUnknown(v);
				if (cv !== undefined) {
					merged[k] = cv;
				}
			}
		}
		if (!merged.id || typeof merged.id !== "string" || usedIds.has(merged.id)) {
			merged.id = uid();
		}
		usedIds.add(merged.id);
		const rawMedia =
			obj.media && typeof obj.media === "object" ? obj.media : {};
		merged.media = {
			image: typeof rawMedia.image === "string" ? rawMedia.image : "",
			video: typeof rawMedia.video === "string" ? rawMedia.video : "",
			layout: typeof rawMedia.layout === "string" ? rawMedia.layout : "stack",
			alt: typeof rawMedia.alt === "string" ? rawMedia.alt : "",
			focalPoint:
				typeof rawMedia.focalPoint === "string" ? rawMedia.focalPoint : "",
			brightness:
				rawMedia.brightness !== undefined &&
				rawMedia.brightness !== "" &&
				!Number.isNaN(Number(rawMedia.brightness))
					? Math.min(200, Math.max(0, Number(rawMedia.brightness)))
					: 100,
		};
		merged.calculations = Array.isArray(merged.calculations)
			? merged.calculations
					.filter((c) => c && typeof c === "object" && !Array.isArray(c))
					.map((c) => {
						const clean = {};
						for (const [k, v] of Object.entries(c)) {
							const cv = coerceUnknown(v);
							if (cv !== undefined && !Array.isArray(cv)) {
								clean[k] = cv;
							}
						}
						return clean;
					})
			: [];
		for (const key of ["choices", "options", "rows", "columns"]) {
			if (merged[key] !== undefined) {
				const cleaned = normalizeChoiceList(merged[key], key === "choices");
				if (cleaned) {
					merged[key] = cleaned;
				} else {
					delete merged[key];
				}
			}
		}
		if (
			(type === "choice" ||
				type === "checkboxes" ||
				type === "ranking" ||
				type === "picture") &&
			!Array.isArray(merged.choices)
		) {
			merged.choices = base.choices || [];
		}
		if (type === "dropdown" && !Array.isArray(merged.options)) {
			merged.options = base.options || [];
		}
		if (type === "matrix") {
			if (!Array.isArray(merged.rows)) {
				merged.rows = base.rows || [];
			}
			if (!Array.isArray(merged.columns)) {
				merged.columns = base.columns || [];
			}
		}
		return merged;
	}

	function normalizeState(raw, opts) {
		if (
			!raw ||
			typeof raw !== "object" ||
			!Array.isArray(raw.slides) ||
			raw.slides.length === 0
		) {
			return null;
		}
		const defaults = defaultSettings();
		const settings = { ...defaults };
		const rawSettings =
			raw.settings && typeof raw.settings === "object" ? raw.settings : {};
		for (const [k, v] of Object.entries(rawSettings)) {
			if (k === "__proto__") {
				continue;
			}
			if (Object.prototype.hasOwnProperty.call(defaults, k)) {
				settings[k] = coerceLike(defaults[k], v);
			} else {
				const cv = coerceUnknown(v);
				if (cv !== undefined && !Array.isArray(cv)) {
					settings[k] = cv;
				}
			}
		}
		const usedIds = new Set();
		const slides = [];
		for (const rawSlide of raw.slides) {
			slides.push(normalizeSlide(rawSlide, slides, usedIds));
		}
		const result = { settings, slides };
		if (opts && opts.skipCompileCheck) {
			return result;
		}
		// Reject drafts that still can't compile, instead of bricking the builder
		try {
			compileToTemplate(result, { forPreview: true });
			compileToTemplate(result, { forPreview: false });
		} catch {
			return null;
		}
		return result;
	}

	function loadInitialState() {
		try {
			const raw = localStorage.getItem(DRAFT_KEY);
			if (raw) {
				// Compiler isn't initialized yet at boot; the first render is guarded below
				const normalized = normalizeState(JSON.parse(raw), {
					skipCompileCheck: true,
				});
				if (normalized) {
					return normalized;
				}
			}
		} catch {
			// Ignore invalid draft
		}
		return createPreset("lead");
	}

	let state = loadInitialState();
	let selectedSlideId = state.slides[0] ? state.slides[0].id : null;
	let activeInspTab = "slide";
	let activeDevice = "desktop";
	let activeExportTab = "html";
	let previewInstance = null;
	let previewObserver = null;
	let activeTestWidget = null;
	let previewTimer = null;
	let cachedExportTemplate = null;
	let lastModalTrigger = null;

	/* ============================================================================
	 * Undo / Redo History Stack
	 * ========================================================================== */

	const MAX_HISTORY = 100;
	let historyStack = [
		{
			stateJson: JSON.stringify(state),
			selectedSlideId,
			selectionBefore: selectedSlideId,
		},
	];
	let pendingSelectionBefore = null;
	let historyIndex = 0;
	let historyTimer = null;
	let isApplyingHistory = false;

	function updateHistoryButtons() {
		const undoBtn = document.getElementById("btn-undo");
		const redoBtn = document.getElementById("btn-redo");
		const hasPending =
			historyTimer !== null &&
			JSON.stringify(state) !== historyStack[historyIndex].stateJson;
		if (undoBtn) {
			undoBtn.disabled = historyIndex <= 0 && !hasPending;
		}
		if (redoBtn) {
			redoBtn.disabled = historyIndex >= historyStack.length - 1;
		}
	}

	function recordHistory(selectionBefore) {
		if (isApplyingHistory) {
			return;
		}
		if (historyTimer) {
			clearTimeout(historyTimer);
			historyTimer = null;
		}
		const before =
			selectionBefore !== undefined
				? selectionBefore
				: pendingSelectionBefore !== null
					? pendingSelectionBefore
					: selectedSlideId;
		pendingSelectionBefore = null;
		const stateJson = JSON.stringify(state);
		const current = historyStack[historyIndex];
		if (current && current.stateJson === stateJson) {
			updateHistoryButtons();
			return;
		}
		if (historyIndex < historyStack.length - 1) {
			historyStack.length = historyIndex + 1;
		}
		historyStack.push({ stateJson, selectedSlideId, selectionBefore: before });
		if (historyStack.length > MAX_HISTORY) {
			historyStack.shift();
		} else {
			historyIndex += 1;
		}
		updateHistoryButtons();
	}

	function scheduleHistoryCommit() {
		if (isApplyingHistory) {
			return;
		}
		if (historyTimer) {
			clearTimeout(historyTimer);
		} else {
			pendingSelectionBefore = selectedSlideId;
		}
		updateHistoryButtons();
		historyTimer = setTimeout(() => {
			historyTimer = null;
			recordHistory();
		}, 400);
	}

	function flushPendingHistory() {
		if (historyTimer) {
			clearTimeout(historyTimer);
			historyTimer = null;
			recordHistory();
		}
		// The next discrete op starts from the current selection
		pendingSelectionBefore = selectedSlideId;
	}

	// Remember which inspector control has focus (and its caret) so undo/redo
	// re-renders don't throw the user out of the field they're editing.
	function captureInspectorFocus() {
		const body = document.getElementById("inspector-body");
		const active = document.activeElement;
		if (!body || !active || !body.contains(active)) {
			return null;
		}
		const controls = Array.from(
			body.querySelectorAll("input, textarea, select, button"),
		);
		const idx = controls.indexOf(active);
		if (idx === -1) {
			return null;
		}
		let start = null;
		let end = null;
		try {
			start = active.selectionStart;
			end = active.selectionEnd;
		} catch {
			// Not a text control
		}
		return {
			idx,
			tag: active.tagName,
			type: active.type,
			tab: activeInspTab,
			slideId: selectedSlideId,
			start,
			end,
		};
	}

	function restoreInspectorFocus(info) {
		if (
			!info ||
			info.tab !== activeInspTab ||
			info.slideId !== selectedSlideId
		) {
			return;
		}
		const body = document.getElementById("inspector-body");
		if (!body) {
			return;
		}
		const controls = Array.from(
			body.querySelectorAll("input, textarea, select, button"),
		);
		const el = controls[info.idx];
		if (!el || el.tagName !== info.tag || el.type !== info.type) {
			return;
		}
		el.focus({ preventScroll: true });
		if (typeof info.start === "number" && typeof el.value === "string") {
			try {
				const len = el.value.length;
				el.setSelectionRange(
					Math.min(info.start, len),
					Math.min(info.end, len),
				);
			} catch {
				// Not a text control
			}
		}
	}

	function applyHistoryEntry(entry, statusLabel, preferredSelection) {
		isApplyingHistory = true;
		if (previewTimer) {
			clearTimeout(previewTimer);
			previewTimer = null;
		}
		const focusInfo = captureInspectorFocus();
		try {
			state = JSON.parse(entry.stateJson);
			const has = (id) => id && state.slides.some((s) => s.id === id);
			selectedSlideId = has(preferredSelection)
				? preferredSelection
				: has(entry.selectedSlideId)
					? entry.selectedSlideId
					: state.slides[0]
						? state.slides[0].id
						: null;
			syncTopbarTitle();
			renderSlideList();
			renderInspector();
			restoreInspectorFocus(focusInfo);
			renderPreviewNow();
			saveDraft();
			const syncEl = document.getElementById("status-sync");
			if (syncEl && statusLabel) {
				syncEl.textContent = statusLabel;
			}
		} finally {
			isApplyingHistory = false;
			updateHistoryButtons();
		}
	}

	function undo() {
		flushPendingHistory();
		if (historyIndex <= 0) {
			return false;
		}
		const undone = historyStack[historyIndex];
		historyIndex -= 1;
		// Go back to what was selected right before the undone change
		applyHistoryEntry(
			historyStack[historyIndex],
			"Undone",
			undone.selectionBefore,
		);
		return true;
	}

	function redo() {
		// Commit any in-flight typing first; that new edit becomes the latest
		// step (and correctly truncates the redo branch) instead of being lost.
		flushPendingHistory();
		if (historyIndex >= historyStack.length - 1) {
			return false;
		}
		historyIndex += 1;
		applyHistoryEntry(historyStack[historyIndex], "Redone");
		return true;
	}

	// Undo button on a toast reverts *that* operation, not whatever happens to
	// be the newest history step when the button is clicked.
	function makeUndoForLatestOp() {
		const opEntry = historyStack[historyIndex];
		return () => {
			flushPendingHistory();
			const opIdx = historyStack.indexOf(opEntry);
			if (opIdx <= 0 || historyIndex < opIdx) {
				// Already undone, or fell off the 100-step history
				return;
			}
			historyIndex = opIdx - 1;
			applyHistoryEntry(
				historyStack[historyIndex],
				"Undone",
				opEntry.selectionBefore,
			);
		};
	}

	function saveDraft() {
		try {
			localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
		} catch {
			// Ignore quota errors
		}
	}

	function getSelectedSlide() {
		return (
			state.slides.find((s) => s.id === selectedSlideId) || state.slides[0]
		);
	}

	function getSelectedIndex() {
		const idx = state.slides.findIndex((s) => s.id === selectedSlideId);
		return idx >= 0 ? idx : 0;
	}

	function claimFieldName(usedNames, rawName, fallbackBase) {
		let base = String(rawName || "")
			.replace(/[^a-zA-Z0-9_$]/g, "")
			.replace(/^([^a-zA-Z_$]+)/, "");
		if (!base) {
			base = slugifyFieldName(fallbackBase, "field");
		}
		if (!usedNames.has(base)) {
			usedNames.add(base);
			return base;
		}
		let n = 2;
		while (usedNames.has(`${base}_${n}`)) {
			n += 1;
		}
		const unique = `${base}_${n}`;
		usedNames.add(unique);
		return unique;
	}

	function getAvailableRecallNames(beforeSlideId) {
		const names = [];
		const hidden = (state.settings.hiddenFields || "")
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
		names.push(...hidden);

		if (state.settings.variablesJson) {
			try {
				const vars = JSON.parse(state.settings.variablesJson);
				if (vars && typeof vars === "object" && !Array.isArray(vars)) {
					names.push(...Object.keys(vars));
				}
			} catch {
				// Ignore
			}
		}

		const used = new Set();
		let contactCount = 0;
		for (const sl of state.slides) {
			if (sl.id === beforeSlideId) {
				break;
			}
			if (sl.type === "contact") {
				contactCount += 1;
				const pfx = contactCount === 1 ? "" : `contact${contactCount}_`;
				names.push(
					claimFieldName(used, `${pfx}firstName`, "firstName"),
					claimFieldName(used, `${pfx}lastName`, "lastName"),
					claimFieldName(used, `${pfx}contactEmail`, "contactEmail"),
					claimFieldName(used, `${pfx}contactPhone`, "contactPhone"),
				);
			} else if (
				sl.type !== "welcome" &&
				sl.type !== "end" &&
				sl.type !== "statement"
			) {
				names.push(claimFieldName(used, sl.name, sl.question));
			}
		}
		return Array.from(new Set(names));
	}

	function buildSlideMediaProps(slide) {
		const m = slide.media || {};
		const out = {};
		if (m.image && m.image.trim()) {
			out.image = sanitizeParam(m.image);
		}
		if (m.video && m.video.trim()) {
			out.video = sanitizeParam(m.video);
		}
		if ((out.image || out.video) && m.layout) {
			out.imageLayout = sanitizeParam(m.layout);
		}
		if (m.alt && m.alt.trim()) {
			out.imageAlt = sanitizeParam(m.alt);
		}
		if (m.focalPoint && m.focalPoint.trim()) {
			out.imageFocalPoint = sanitizeParam(m.focalPoint);
		}
		if (
			m.brightness !== undefined &&
			m.brightness !== "" &&
			!Number.isNaN(Number(m.brightness)) &&
			Number(m.brightness) !== 100
		) {
			out.imageBrightness = Math.min(200, Math.max(0, Number(m.brightness)));
		}
		return out;
	}

	/**
	 * Compile the builder state into a real Forms.md template string using `Composer`.
	 * When `options.forPreview` is true, omits external `postUrl` so preview submissions
	 * never send test data to live webhooks or production endpoints.
	 */
	function compileToTemplate(curState, options) {
		const forPreview = Boolean(options && options.forPreview);
		const s = curState.settings;
		const composerSettings = {
			id: sanitizeParam(s.id) || "company-form",
			title: sanitizeParam(s.title) || "Form",
			colorScheme: s.colorScheme || "light",
			header: "hide",
			footer: "show",
			slideControls: "show",
			pageProgress: s.pageProgress || "show",
			autofocus: "all-slides",
			formsmdBranding: "hide",
		};
		if (!forPreview && s.postUrl && s.postUrl.trim()) {
			composerSettings.postUrl = sanitizeParam(s.postUrl);
		}
		if (s.accent) {
			composerSettings.accent = sanitizeParam(s.accent);
		}
		if (s.accentForeground) {
			composerSettings.accentForeground = sanitizeParam(s.accentForeground);
		}
		if (s.backgroundColor) {
			composerSettings.backgroundColor = sanitizeParam(s.backgroundColor);
		}
		if (s.color) {
			composerSettings.color = sanitizeParam(s.color);
		}
		if (s.fontFamily && s.fontFamily.trim()) {
			composerSettings.fontFamily = sanitizeParam(s.fontFamily);
		}
		if (s.rounded === "none" || s.rounded === "pill") {
			composerSettings.rounded = s.rounded;
		}
		if (s.colorSchemeToggle) {
			composerSettings.colorSchemeToggle = "show";
		}
		if (s.restartButton) {
			composerSettings.restartButton = "show";
		}
		if (s.autoAdvance === "off") {
			composerSettings.autoAdvance = "off";
		}
		if (s.dateFormat && s.dateFormat !== "MM/DD/YYYY") {
			composerSettings.dateFormat = s.dateFormat;
		}
		if (s.hiddenFields && s.hiddenFields.trim()) {
			composerSettings.hiddenFields = sanitizeParam(s.hiddenFields);
		}
		if (s.languageSwitcher && s.languageSwitcher.trim()) {
			composerSettings.languageSwitcher = sanitizeParam(s.languageSwitcher);
		}

		const c = new Composer(composerSettings);

		if (s.variablesJson && s.variablesJson.trim()) {
			try {
				const vars = JSON.parse(s.variablesJson);
				if (
					vars &&
					typeof vars === "object" &&
					!Array.isArray(vars) &&
					Object.keys(vars).length > 0
				) {
					c.variables(vars);
				}
			} catch {
				// Ignore malformed JSON while typing
			}
		}

		const usedNames = new Set();
		let contactCount = 0;

		for (const sl of curState.slides) {
			const mediaProps = buildSlideMediaProps(sl);

			if (sl.type === "welcome") {
				const sp = {
					...mediaProps,
					buttonText: sanitizeParam(sl.buttonText) || "Start",
				};
				if (sl.timeEstimate === "auto") {
					sp.showTimeEstimate = true;
				} else if (sl.timeEstimate) {
					sp.timeEstimate = sanitizeParam(sl.timeEstimate);
				}
				c.startSlide(sp);
				c.h1(sanitizeParam(sl.heading) || "Welcome");
				if (sl.body) {
					c.p(sanitizeBody(sl.body));
				}
				continue;
			}

			if (sl.type === "end") {
				const ep = { ...mediaProps };
				if (sl.redirectUrl && sl.redirectUrl.trim()) {
					ep.redirectUrl = sanitizeParam(sl.redirectUrl);
				}
				if (sl.jumpCondition && sl.jumpCondition.trim()) {
					ep.jumpCondition = sanitizeCondition(sl.jumpCondition);
				}
				if (sl.share) {
					ep.share = true;
				}
				if (sl.downloadSummary) {
					ep.downloadSummary = true;
				}
				c.endSlide(ep);
				c.h1(sanitizeParam(sl.heading) || "Thank you!");
				if (sl.body) {
					c.p(sanitizeBody(sl.body));
				}
				continue;
			}

			const slideParams = { ...mediaProps };
			if (sl.jumpCondition && sl.jumpCondition.trim()) {
				slideParams.jumpCondition = sanitizeCondition(sl.jumpCondition);
			}
			if (sl.buttonText && sl.buttonText.trim()) {
				slideParams.buttonText = sanitizeParam(sl.buttonText);
			}
			if (sl.group && sl.group.trim()) {
				slideParams.group = sanitizeParam(sl.group);
			}
			if (sl.groupTitle && sl.groupTitle.trim()) {
				slideParams.groupTitle = sanitizeParam(sl.groupTitle);
			}
			if (sl.autoAdvance === "on" || sl.autoAdvance === "off") {
				slideParams.autoAdvance = sl.autoAdvance;
			}
			if (Array.isArray(sl.calculations) && sl.calculations.length > 0) {
				const validCalcs = sl.calculations
					.filter((r) => r && r.target && r.value !== "")
					.map((r) => ({
						target: sanitizeParam(r.target),
						op: r.op || "+=",
						value: sanitizeParam(r.value),
						when: r.when ? sanitizeCondition(r.when) : undefined,
					}));
				if (validCalcs.length > 0) {
					slideParams.calculations = validCalcs;
				}
			}

			c.slide(slideParams);

			if (sl.type === "statement") {
				c.h1(sanitizeParam(sl.heading) || "Statement");
				if (sl.body) {
					c.p(sanitizeBody(sl.body));
				}
				continue;
			}

			if (sl.type === "contact") {
				contactCount += 1;
				const pfx = contactCount === 1 ? "" : `contact${contactCount}_`;
				c.h2(sanitizeParam(sl.heading) || "Contact information");
				c.textInput(claimFieldName(usedNames, `${pfx}firstName`, "firstName"), {
					question: "First name",
					required: Boolean(sl.required),
					subfield: true,
				});
				c.textInput(claimFieldName(usedNames, `${pfx}lastName`, "lastName"), {
					question: "Last name",
					required: Boolean(sl.required),
					subfield: true,
				});
				c.emailInput(
					claimFieldName(usedNames, `${pfx}contactEmail`, "contactEmail"),
					{
						question: "Email",
						required: Boolean(sl.required),
						subfield: true,
					},
				);
				c.telInput(
					claimFieldName(usedNames, `${pfx}contactPhone`, "contactPhone"),
					{
						question: "Phone number",
						country: "US",
						subfield: true,
					},
				);
				continue;
			}

			const name = claimFieldName(usedNames, sl.name, sl.question);
			const shared = {
				question: sanitizeParam(sl.question) || "Untitled question",
			};
			if (sl.description && sl.description.trim()) {
				shared.description = sanitizeParam(sl.description);
			}
			if (sl.required) {
				shared.required = true;
			}
			if (sl.placeholder && sl.placeholder.trim()) {
				shared.placeholder = sanitizeParam(sl.placeholder);
			}

			switch (sl.type) {
				case "text":
					c.textInput(name, shared);
					break;
				case "longtext":
					c.textInput(name, { ...shared, multiline: true });
					break;
				case "email":
					c.emailInput(name, shared);
					break;
				case "url":
					c.urlInput(name, shared);
					break;
				case "phone": {
					const phoneParams = { ...shared };
					const cc = String(sl.country || "")
						.trim()
						.toUpperCase();
					if (/^[A-Z]{2}$/.test(cc)) {
						phoneParams.country = cc;
					}
					if (sl.availableCountries && sl.availableCountries.trim()) {
						const list = sl.availableCountries
							.split(",")
							.map((x) => x.trim().toUpperCase())
							.filter((x) => /^[A-Z]{2}$/.test(x));
						if (list.length > 0) {
							phoneParams.availableCountries = list;
						}
					}
					c.telInput(name, phoneParams);
					break;
				}
				case "address":
					c.addressInput(name, shared);
					break;
				case "choice":
				case "checkboxes": {
					const cp = {
						...shared,
						choices: (sl.choices || [])
							.map((x) => sanitizeListItem(x))
							.filter((x) => x !== ""),
					};
					if (sl.type === "checkboxes") {
						cp.multiple = true;
					}
					if (sl.randomize) {
						cp.randomize = true;
					}
					if (sl.otherOption) {
						cp.otherOption = true;
					}
					if (sl.noneOption && sl.noneOption.trim()) {
						cp.noneOption = sanitizeParam(sl.noneOption);
					}
					if (sl.minSelections && Number(sl.minSelections) > 0) {
						cp.minSelections = Number(sl.minSelections);
					}
					if (sl.maxSelections && Number(sl.maxSelections) > 0) {
						cp.maxSelections = Number(sl.maxSelections);
					}
					c.choiceInput(name, cp);
					break;
				}
				case "yesno":
					c.choiceInput(name, {
						...shared,
						choices: ["Yes", "No"],
						horizontal: true,
					});
					break;
				case "dropdown":
					c.selectBox(name, {
						...shared,
						options: (sl.options || [])
							.map((x) => sanitizeListItem(x))
							.filter((x) => x !== ""),
					});
					break;
				case "picture":
					c.pictureChoice(name, {
						...shared,
						choices: (sl.choices || [])
							.filter((x) => x && x.label && x.image)
							.map((x) => ({
								label: sanitizeListItem(x.label),
								image: sanitizeParam(x.image),
							})),
						...(sl.multiple ? { multiple: true } : {}),
					});
					break;
				case "ranking":
					c.rankingInput(name, {
						...shared,
						choices: (sl.choices || [])
							.map((x) => sanitizeListItem(x))
							.filter((x) => x !== ""),
					});
					break;
				case "matrix":
					c.matrixInput(name, {
						...shared,
						rows: (sl.rows || [])
							.map((x) => sanitizeListItem(x))
							.filter((x) => x !== ""),
						columns: (sl.columns || [])
							.map((x) => sanitizeListItem(x))
							.filter((x) => x !== ""),
					});
					break;
				case "number": {
					const np = { ...shared };
					if (sl.min !== "" && sl.min !== undefined) {
						np.min = Number(sl.min);
					}
					if (sl.max !== "" && sl.max !== undefined) {
						np.max = Number(sl.max);
					}
					if (sl.step !== "" && sl.step !== undefined) {
						np.step = Number(sl.step);
					}
					c.numberInput(name, np);
					break;
				}
				case "rating":
					c.ratingInput(name, {
						...shared,
						outOf: Number(sl.outOf) || 5,
						...(sl.icon === "heart" ? { icon: "heart" } : {}),
					});
					break;
				case "nps":
					c.opinionScale(name, {
						...shared,
						startAt: Number(sl.startAt) === 1 ? 1 : 0,
						outOf: Number(sl.outOf) || 10,
						labelStart: sanitizeParam(sl.labelStart) || "Not likely",
						labelEnd: sanitizeParam(sl.labelEnd) || "Extremely likely",
					});
					break;
				case "slider":
					c.sliderInput(name, {
						...shared,
						min: Number(sl.min ?? 0),
						max: Number(sl.max ?? 100),
						step: Number(sl.step ?? 1),
						unit: sanitizeParam(sl.unit),
						value: Number(sl.defaultValue ?? 50),
					});
					break;
				case "date": {
					const dp = { ...shared };
					if (sl.dateFormat) {
						dp.format = sl.dateFormat;
					}
					if (sl.calendar) {
						dp.calendar = true;
					}
					const validMin = sl.min && /^\d{4}-\d{2}-\d{2}$/.test(sl.min.trim());
					const validMax = sl.max && /^\d{4}-\d{2}-\d{2}$/.test(sl.max.trim());
					if (validMin && (!validMax || sl.min.trim() <= sl.max.trim())) {
						dp.min = sl.min.trim();
					}
					if (validMax && (!validMin || sl.min.trim() <= sl.max.trim())) {
						dp.max = sl.max.trim();
					}
					c.dateInput(name, dp);
					break;
				}
				case "time":
					c.timeInput(name, shared);
					break;
				case "datetime":
					c.datetimeInput(name, shared);
					break;
				case "file": {
					const fp = { ...shared };
					if (sl.sizeLimit) {
						fp.sizeLimit = Number(sl.sizeLimit);
					}
					if (sl.multiple) {
						fp.multiple = true;
					}
					if (sl.maxFiles && Number(sl.maxFiles) > 0) {
						fp.maxFiles = Number(sl.maxFiles);
					}
					if (sl.imageOnly) {
						fp.imageOnly = true;
					} else if (sl.accept && sl.accept.trim()) {
						fp.accept = sanitizeParam(sl.accept);
					}
					c.fileInput(name, fp);
					break;
				}
				case "signature":
					c.signatureInput(name, shared);
					break;
				case "video":
					c.videoInput(name, {
						...shared,
						maxDuration: Number(sl.maxDuration) || 60,
					});
					break;
				case "audio":
					c.audioInput(name, {
						...shared,
						maxDuration: Number(sl.maxDuration) || 60,
					});
					break;
				case "gdrive":
					c.googleDriveInput(name, shared);
					break;
				case "payment": {
					const amt = Math.max(0, Number(sl.amount) || 0);
					const pp = {
						...shared,
						amount: amt,
						currency: sl.currency || "USD",
						itemName: sanitizeParam(sl.itemName) || "Order Total",
						provider: sl.provider || "stripe",
					};
					if (sl.amountVar && sl.amountVar.trim()) {
						pp.amountVar = sanitizeParam(sl.amountVar);
					}
					if (sl.recurring) {
						pp.recurring = sanitizeParam(sl.recurring);
					}
					if (sl.checkoutUrl && sl.checkoutUrl.trim()) {
						pp.checkoutUrl = sanitizeParam(sl.checkoutUrl);
					}
					// Never export Stripe secret keys (sk_live_ / sk_test_)
					if (
						sl.stripeKey &&
						sl.stripeKey.trim() &&
						!/^sk_(live|test)_/i.test(sl.stripeKey.trim())
					) {
						pp.stripeKey = sanitizeParam(sl.stripeKey);
					}
					if (sl.intentUrl && sl.intentUrl.trim()) {
						pp.intentUrl = sanitizeParam(sl.intentUrl);
					}
					c.paymentInput(name, pp);
					break;
				}
				case "scheduling": {
					const scp = { ...shared };
					if (sl.url && sl.url.trim()) {
						scp.url = sanitizeParam(sl.url);
					} else {
						scp.duration = Number(sl.duration) || 30;
						if (sl.slots && sl.slots.trim()) {
							const validSlots = sl.slots
								.split(",")
								.map((x) => x.trim())
								.filter((x) => VALID_SLOT_RE.test(x));
							if (validSlots.length > 0) {
								scp.slots = validSlots;
							}
						}
						if (sl.slotsUrl) {
							scp.slotsUrl = sanitizeParam(sl.slotsUrl);
						}
						if (sl.bookUrl) {
							scp.bookUrl = sanitizeParam(sl.bookUrl);
						}
					}
					c.schedulingInput(name, scp);
					break;
				}
				case "aifollowup":
					c.aiFollowup(name, {
						...shared,
						sourceField: sanitizeParam(sl.sourceField),
						endpoint: sanitizeParam(sl.endpoint),
						prompt: sanitizeParam(sl.prompt),
					});
					break;
				default:
					break;
			}
		}

		return c.template.trim();
	}

	function buildRuntimeOptions(curState, overrides) {
		const s = curState.settings;
		const opts = {
			isFullPage: false,
			paddingInlineHorizontal: activeDevice === "mobile" ? 20 : 48,
			paddingInlineTop: 28,
			paddingInlineBottom: 28,
			saveState: false,
			urlPrefill: Boolean(s.urlPrefill),
			autoSavePartial: Boolean(s.autoSavePartial),
			preventDuplicateSubmissions: Boolean(s.preventDuplicateSubmissions),
		};
		if (s.password && s.password.trim()) {
			opts.password = s.password.trim();
		}
		if (
			s.closeAfter &&
			s.closeAfter.trim() &&
			!Number.isNaN(Date.parse(s.closeAfter.trim()))
		) {
			opts.closeAfter = s.closeAfter.trim();
		}
		return { ...opts, ...(overrides || {}) };
	}

	/* ============================================================================
	 * Live Preview Renderer
	 * ========================================================================== */

	function getOrderedSlides() {
		const starts = state.slides.filter((s) => s.type === "welcome");
		const bodies = state.slides.filter(
			(s) => s.type !== "welcome" && s.type !== "end",
		);
		const condEnds = state.slides.filter(
			(s) => s.type === "end" && s.jumpCondition && s.jumpCondition.trim(),
		);
		const defaultEnds = state.slides.filter(
			(s) => s.type === "end" && !(s.jumpCondition && s.jumpCondition.trim()),
		);
		return [...starts, ...bodies, ...condEnds, ...defaultEnds];
	}

	function getRenderedStartIndexForSlide(slideId) {
		const ordered = getOrderedSlides();
		const idx = ordered.findIndex((s) => s.id === slideId);
		return idx >= 0 ? idx : 0;
	}

	function renderPreviewNow() {
		const mount = document.getElementById("preview-mount");
		if (!mount) {
			return;
		}
		if (previewObserver) {
			previewObserver.disconnect();
			previewObserver = null;
		}
		if (previewInstance && typeof previewInstance.destroy === "function") {
			previewInstance.destroy();
			previewInstance = null;
		}
		mount.innerHTML = "";

		const tpl = compileToTemplate(state, { forPreview: true });
		const startIdx = getRenderedStartIndexForSlide(selectedSlideId);
		// Skip password/closeAfter gating inside the editor preview so the author can always edit freely
		const opts = buildRuntimeOptions(state, {
			startSlide: startIdx,
			password: undefined,
			closeAfter: undefined,
			preventDuplicateSubmissions: false,
			autoSavePartial: false,
		});

		previewInstance = new Formsmd(tpl, mount, opts);
		previewInstance.onCompletion = () => {
			if (state.settings.postUrl && state.settings.postUrl.trim()) {
				showToast(
					`Preview complete (not sent to ${state.settings.postUrl.trim()})`,
				);
			}
		};
		previewInstance.init();

		// Sync slide navigation inside the preview back to the sidebar & inspector
		const ordered = getOrderedSlides();
		previewObserver = new MutationObserver(() => {
			const slidesEls = Array.from(mount.querySelectorAll(".fmd-slide"));
			const activeIdx = slidesEls.findIndex((elNode) =>
				elNode.classList.contains("fmd-slide-active"),
			);
			if (activeIdx >= 0 && ordered[activeIdx]) {
				const activeSl = ordered[activeIdx];
				if (activeSl.id !== selectedSlideId) {
					selectedSlideId = activeSl.id;
					renderSlideList();
					if (activeInspTab === "slide") {
						renderInspector();
					}
				}
			}
		});
		previewObserver.observe(mount, {
			subtree: true,
			attributes: true,
			attributeFilter: ["class"],
		});

		const countEl = document.getElementById("status-slide-count");
		if (countEl) {
			const qCount = state.slides.filter(
				(s) =>
					s.type !== "welcome" && s.type !== "end" && s.type !== "statement",
			).length;
			countEl.textContent = `${state.slides.length} slides (${qCount} questions)`;
		}
		const syncEl = document.getElementById("status-sync");
		if (syncEl) {
			syncEl.textContent = "Live preview synced";
		}
	}

	function schedulePreview(opts) {
		saveDraft();
		if (!opts || !opts.skipHistory) {
			scheduleHistoryCommit();
		}
		const syncEl = document.getElementById("status-sync");
		if (syncEl) {
			syncEl.textContent = "Updating…";
		}
		if (previewTimer) {
			clearTimeout(previewTimer);
		}
		previewTimer = setTimeout(() => {
			previewTimer = null;
			renderPreviewNow();
		}, 140);
	}

	/* ============================================================================
	 * Left Sidebar: Slide List + Drag & Drop
	 * ========================================================================== */

	function computeSlideBadges(slides) {
		let qNum = 0;
		let activeGroup = "";
		let subIdx = 0;
		return slides.map((sl) => {
			if (sl.type === "welcome") {
				return { text: "Start", cls: "is-welcome" };
			}
			if (sl.type === "end") {
				return { text: "End", cls: "is-end" };
			}
			if (sl.type === "statement") {
				return { text: "Info", cls: "" };
			}
			const g = (sl.group || "").trim();
			if (g) {
				if (g === activeGroup) {
					subIdx += 1;
				} else {
					qNum += 1;
					activeGroup = g;
					subIdx = 0;
				}
				return {
					text: `${qNum}${String.fromCharCode(97 + (subIdx % 26))}`,
					cls: "",
				};
			}
			activeGroup = "";
			subIdx = 0;
			qNum += 1;
			return { text: String(qNum), cls: "" };
		});
	}

	let dragSrcIdx = null;

	function getSlideSection(sl) {
		if (sl.type === "welcome") {
			return 0;
		}
		if (sl.type === "end") {
			return 2;
		}
		return 1;
	}

	function getSectionBounds(section) {
		let min = -1;
		let max = -1;
		state.slides.forEach((sl, i) => {
			if (getSlideSection(sl) === section) {
				if (min === -1) {
					min = i;
				}
				max = i;
			}
		});
		return [min, max];
	}

	function renderSlideList() {
		const list = document.getElementById("slide-list");
		if (!list) {
			return;
		}
		// Remember keyboard focus inside the outline so rebuilding it doesn't
		// dump focus on <body> (it follows the slide, e.g. after a move).
		let focusRestore = null;
		const activeEl = document.activeElement;
		if (activeEl && list.contains(activeEl)) {
			const ownerItem = activeEl.closest(".slide-item");
			if (ownerItem && ownerItem.dataset.slideId) {
				focusRestore = {
					slideId: ownerItem.dataset.slideId,
					actionTitle: activeEl !== ownerItem ? activeEl.title || null : null,
				};
			}
		}
		list.innerHTML = "";
		const badges = computeSlideBadges(state.slides);

		state.slides.forEach((sl, idx) => {
			const isSelected = sl.id === selectedSlideId;
			const item = document.createElement("div");
			item.className = `slide-item${isSelected ? " is-selected" : ""}`;
			item.setAttribute("role", "listitem");
			item.setAttribute("tabindex", "0");
			item.dataset.slideId = sl.id;
			if (isSelected) {
				item.setAttribute("aria-current", "true");
			}
			item.draggable = true;

			const meta = TYPE_META[sl.type] || { label: sl.type, icon: "?" };
			const titleText =
				sl.question || sl.heading || meta.label || "Untitled slide";

			const badge = document.createElement("span");
			badge.className = `slide-badge ${badges[idx].cls}`;
			badge.textContent = badges[idx].text;

			const textWrap = document.createElement("div");
			textWrap.className = "slide-item-text";

			const titleEl = document.createElement("div");
			titleEl.className = "slide-item-title";
			titleEl.textContent = titleText;

			const metaEl = document.createElement("div");
			metaEl.className = "slide-item-meta";
			metaEl.textContent =
				meta.label +
				(sl.required ? " · Required" : "") +
				(sl.jumpCondition ? " · Logic" : "");

			textWrap.appendChild(titleEl);
			textWrap.appendChild(metaEl);

			const actions = document.createElement("div");
			actions.className = "slide-item-actions";

			const mkMini = (txt, title, cls, onClick) => {
				const b = document.createElement("button");
				b.type = "button";
				b.className = `slide-mini-btn ${cls || ""}`;
				b.title = title;
				b.setAttribute("aria-label", `${title}: ${titleText}`);
				b.textContent = txt;
				b.addEventListener("click", (ev) => {
					ev.stopPropagation();
					onClick();
				});
				return b;
			};

			const [secMin, secMax] = getSectionBounds(getSlideSection(sl));
			const upBtn = mkMini("↑", "Move up", "", () => moveSlide(idx, idx - 1));
			if (idx <= secMin) {
				upBtn.disabled = true;
			}
			const downBtn = mkMini("↓", "Move down", "", () =>
				moveSlide(idx, idx + 1),
			);
			if (idx >= secMax) {
				downBtn.disabled = true;
			}

			actions.appendChild(upBtn);
			actions.appendChild(downBtn);
			actions.appendChild(
				mkMini("⧉", "Duplicate", "", () => duplicateSlide(idx)),
			);
			actions.appendChild(
				mkMini("×", "Delete", "danger", () => deleteSlide(idx)),
			);

			item.appendChild(badge);
			item.appendChild(textWrap);
			item.appendChild(actions);

			const selectThis = () => {
				selectedSlideId = sl.id;
				setInspectorTab("slide");
				renderSlideList();
				renderInspector();
				renderPreviewNow();
			};

			item.addEventListener("click", selectThis);
			item.addEventListener("keydown", (e) => {
				if (e.target !== item) {
					return;
				}
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					selectThis();
				} else if (e.key === "ArrowDown") {
					e.preventDefault();
					const nextEl = item.nextElementSibling;
					if (nextEl) {
						nextEl.focus();
					}
				} else if (e.key === "ArrowUp") {
					e.preventDefault();
					const prevEl = item.previousElementSibling;
					if (prevEl) {
						prevEl.focus();
					}
				}
			});

			item.addEventListener("dragstart", (e) => {
				dragSrcIdx = idx;
				item.classList.add("is-dragging");
				if (e.dataTransfer) {
					e.dataTransfer.effectAllowed = "move";
					e.dataTransfer.setData("text/plain", String(idx));
				}
			});
			item.addEventListener("dragend", () => {
				dragSrcIdx = null;
				item.classList.remove("is-dragging");
				list
					.querySelectorAll(".is-drag-over")
					.forEach((elNode) => elNode.classList.remove("is-drag-over"));
			});
			item.addEventListener("dragover", (e) => {
				if (dragSrcIdx === null) {
					return;
				}
				// Only allow dropping within the same section (Start / Body / End)
				if (getSlideSection(state.slides[dragSrcIdx]) !== getSlideSection(sl)) {
					return;
				}
				e.preventDefault();
				item.classList.add("is-drag-over");
			});
			item.addEventListener("dragleave", () => {
				item.classList.remove("is-drag-over");
			});
			item.addEventListener("drop", (e) => {
				e.preventDefault();
				item.classList.remove("is-drag-over");
				if (dragSrcIdx !== null && dragSrcIdx !== idx) {
					const toIdx = dragSrcIdx < idx ? idx - 1 : idx;
					if (toIdx !== dragSrcIdx) {
						moveSlide(dragSrcIdx, toIdx);
					}
				}
				dragSrcIdx = null;
			});

			list.appendChild(item);
		});

		if (focusRestore) {
			const items = Array.from(list.querySelectorAll(".slide-item"));
			const target =
				items.find((el) => el.dataset.slideId === focusRestore.slideId) ||
				items.find((el) => el.dataset.slideId === selectedSlideId) ||
				items[0];
			if (target) {
				// Focus the item first: its action buttons are only displayed once
				// the item has focus-within, so they can't take focus before that.
				target.focus({ preventScroll: true });
				if (focusRestore.actionTitle) {
					const btn = Array.from(target.querySelectorAll("button")).find(
						(b) => b.title === focusRestore.actionTitle,
					);
					if (btn && !btn.disabled) {
						btn.focus({ preventScroll: true });
					}
				}
				if (typeof target.scrollIntoView === "function") {
					target.scrollIntoView({ block: "nearest" });
				}
			}
		}
	}

	function moveSlide(fromIdx, toIdx) {
		if (
			fromIdx < 0 ||
			toIdx < 0 ||
			fromIdx >= state.slides.length ||
			toIdx >= state.slides.length ||
			fromIdx === toIdx
		) {
			return;
		}
		const sec = getSlideSection(state.slides[fromIdx]);
		const [minIdx, maxIdx] = getSectionBounds(sec);
		const clampedTo = Math.min(maxIdx, Math.max(minIdx, toIdx));
		if (clampedTo === fromIdx) {
			return;
		}
		flushPendingHistory();
		const [moved] = state.slides.splice(fromIdx, 1);
		state.slides.splice(clampedTo, 0, moved);
		recordHistory();
		renderSlideList();
		schedulePreview({ skipHistory: true });
	}

	function duplicateSlide(idx) {
		const orig = state.slides[idx];
		if (!orig) {
			return;
		}
		flushPendingHistory();
		const copy = JSON.parse(JSON.stringify(orig));
		copy.id = uid();
		if (copy.name) {
			copy.name = `${copy.name}_copy`;
		}
		state.slides.splice(idx + 1, 0, copy);
		selectedSlideId = copy.id;
		recordHistory();
		renderSlideList();
		renderInspector();
		schedulePreview({ skipHistory: true });
	}

	function deleteSlide(idx) {
		if (state.slides.length <= 1) {
			return;
		}
		flushPendingHistory();
		state.slides.splice(idx, 1);
		const next = state.slides[Math.min(idx, state.slides.length - 1)];
		selectedSlideId = next ? next.id : null;
		recordHistory();
		renderSlideList();
		renderInspector();
		schedulePreview({ skipHistory: true });
		showToast("Slide deleted.", {
			undoFn: makeUndoForLatestOp(),
		});
	}

	function addSlideOfType(type) {
		flushPendingHistory();
		const sl = createDefaultSlide(type, state.slides);
		if (type === "welcome") {
			const [, wMax] = getSectionBounds(0);
			state.slides.splice(wMax >= 0 ? wMax + 1 : 0, 0, sl);
		} else if (type === "end") {
			state.slides.push(sl);
		} else {
			const curIdx = getSelectedIndex();
			const cur = state.slides[curIdx];
			const [endMin] = getSectionBounds(2);
			let insertAt;
			if (cur && cur.type === "end") {
				insertAt = endMin >= 0 ? endMin : state.slides.length;
			} else if (cur && cur.group && cur.group.trim()) {
				// Advance past any contiguous slides in the same group so we don't split it
				const g = cur.group.trim();
				let i = curIdx + 1;
				while (
					i < state.slides.length &&
					(state.slides[i].group || "").trim() === g
				) {
					i += 1;
				}
				insertAt = i;
			} else {
				insertAt = Math.min(state.slides.length, curIdx + 1);
			}
			// Never insert a body slide after an end slide
			if (endMin >= 0 && insertAt > endMin) {
				insertAt = endMin;
			}
			state.slides.splice(insertAt, 0, sl);
		}
		selectedSlideId = sl.id;
		recordHistory();
		saveDraft();
		setInspectorTab("slide");
		renderSlideList();
		renderInspector();
		renderPreviewNow();
	}

	/* ============================================================================
	 * Right Inspector: Contextual Slide Controls & Settings/Theme
	 * ========================================================================== */

	function el(tag, attrs, children) {
		const node = document.createElement(tag);
		if (attrs) {
			for (const [k, v] of Object.entries(attrs)) {
				if (k === "className") {
					node.className = v;
				} else if (k === "textContent") {
					node.textContent = v;
				} else if (k.startsWith("on") && typeof v === "function") {
					node.addEventListener(k.slice(2).toLowerCase(), v);
				} else if (v !== undefined && v !== null) {
					node.setAttribute(k, String(v));
				}
			}
		}
		if (Array.isArray(children)) {
			for (const ch of children) {
				if (ch) {
					node.appendChild(
						typeof ch === "string" ? document.createTextNode(ch) : ch,
					);
				}
			}
		}
		return node;
	}

	function makeTextField(label, value, onInput, opts) {
		const o = opts || {};
		const input = el(o.multiline ? "textarea" : "input", {
			className: o.multiline ? "insp-textarea" : "insp-input",
			type: o.multiline ? undefined : o.type || "text",
			placeholder: o.placeholder || "",
			min: o.min,
			max: o.max,
		});
		input.value = value !== undefined && value !== null ? String(value) : "";
		const errEl = el("div", { className: "insp-error" });
		errEl.hidden = true;

		const runValidate = (val) => {
			if (typeof o.validate === "function") {
				const msg = o.validate(val);
				if (msg) {
					errEl.textContent = msg;
					errEl.hidden = false;
				} else {
					errEl.textContent = "";
					errEl.hidden = true;
				}
			}
		};
		runValidate(input.value);

		input.addEventListener("input", () => {
			const res = onInput(input.value, input);
			if (typeof res === "string" && res !== input.value) {
				input.value = res;
			}
			runValidate(input.value);
		});
		const wrap = el("div", { className: "insp-field" }, [
			el("label", { textContent: label }),
			input,
			errEl,
		]);
		if (o.recallNames && o.recallNames.length > 0) {
			const bar = el("div", { className: "recall-bar" });
			o.recallNames.slice(0, 6).forEach((name) => {
				bar.appendChild(
					el("button", {
						type: "button",
						className: "recall-chip",
						textContent: `+ ${name}`,
						title: `Insert {$ ${name} $}`,
						onClick: () => {
							const token = `{$ ${name} $}`;
							input.value = input.value ? `${input.value} ${token}` : token;
							onInput(input.value, input);
							input.focus();
						},
					}),
				);
			});
			wrap.appendChild(bar);
		}
		return wrap;
	}

	function makeSelectField(label, value, options, onChange) {
		const sel = el("select", { className: "insp-select" });
		for (const opt of options) {
			const o = document.createElement("option");
			o.value = opt.value;
			o.textContent = opt.label;
			if (opt.value === String(value)) {
				o.selected = true;
			}
			sel.appendChild(o);
		}
		sel.addEventListener("change", () => onChange(sel.value));
		return el("div", { className: "insp-field" }, [
			el("label", { textContent: label }),
			sel,
		]);
	}

	function makeCheckboxField(label, checked, onChange) {
		const cb = el("input", { type: "checkbox" });
		cb.checked = Boolean(checked);
		cb.addEventListener("change", () => onChange(cb.checked));
		return el("label", { className: "insp-check" }, [
			el("span", { textContent: label }),
			cb,
		]);
	}

	function makeColorField(label, value, onChange) {
		const colorInp = el("input", { type: "color" });
		colorInp.value = /^#[0-9a-f]{6}$/i.test(value || "") ? value : "#111111";
		const txtInp = el("input", {
			type: "text",
			className: "insp-input",
		});
		txtInp.value = value || "";
		colorInp.addEventListener("input", () => {
			txtInp.value = colorInp.value;
			onChange(colorInp.value);
		});
		txtInp.addEventListener("input", () => {
			if (/^#[0-9a-f]{6}$/i.test(txtInp.value)) {
				colorInp.value = txtInp.value;
			}
			onChange(txtInp.value);
		});
		return el("div", { className: "insp-field" }, [
			el("label", { textContent: label }),
			el("div", { className: "insp-color-row" }, [colorInp, txtInp]),
		]);
	}

	function makeStringListEditor(label, items, onUpdate, addPlaceholder) {
		const wrap = el("div", { className: "insp-field" }, [
			el("label", { textContent: label }),
		]);
		const list = el("div", { className: "list-editor" });
		const arr = Array.isArray(items) ? items : [];

		arr.forEach((val, idx) => {
			const inp = el("input", {
				type: "text",
				className: "insp-input",
			});
			inp.value = String(val);
			inp.addEventListener("input", () => {
				arr[idx] = inp.value;
				onUpdate(arr);
			});
			const del = el("button", {
				type: "button",
				className: "slide-mini-btn danger",
				textContent: "×",
				title: "Remove",
				onClick: () => {
					arr.splice(idx, 1);
					onUpdate(arr);
					renderInspector();
				},
			});
			list.appendChild(el("div", { className: "list-editor-row" }, [inp, del]));
		});

		const addBtn = el("button", {
			type: "button",
			className: "list-add-btn",
			textContent: `+ Add ${addPlaceholder || "item"}`,
			onClick: () => {
				arr.push(`${addPlaceholder || "Option"} ${arr.length + 1}`);
				onUpdate(arr);
				renderInspector();
			},
		});
		wrap.appendChild(list);
		wrap.appendChild(addBtn);
		return wrap;
	}

	function renderSlideInspector(body) {
		const sl = getSelectedSlide();
		if (!sl) {
			body.textContent = "Select a slide to edit.";
			return;
		}
		const meta = TYPE_META[sl.type] || { label: sl.type };
		const recallNames = getAvailableRecallNames(sl.id);
		const updateAndPreview = () => {
			renderSlideList();
			schedulePreview();
		};

		// Section 1: Core Content
		const secCore = el("div", { className: "insp-section" }, [
			el("h3", { className: "insp-section-title", textContent: meta.label }),
		]);

		if (sl.type === "welcome" || sl.type === "statement" || sl.type === "end") {
			secCore.appendChild(
				makeTextField(
					"Heading",
					sl.heading,
					(v) => {
						sl.heading = v;
						updateAndPreview();
					},
					{ recallNames },
				),
			);
			secCore.appendChild(
				makeTextField(
					"Body text",
					sl.body,
					(v) => {
						sl.body = v;
						updateAndPreview();
					},
					{ multiline: true, recallNames },
				),
			);
			if (sl.type === "welcome") {
				secCore.appendChild(
					makeTextField("Start button text", sl.buttonText, (v) => {
						sl.buttonText = v;
						schedulePreview();
					}),
				);
				secCore.appendChild(
					makeTextField(
						"Time estimate (auto or custom)",
						sl.timeEstimate,
						(v) => {
							sl.timeEstimate = v;
							schedulePreview();
						},
						{ placeholder: "auto" },
					),
				);
			} else if (sl.type === "statement") {
				secCore.appendChild(
					makeTextField("Button text", sl.buttonText, (v) => {
						sl.buttonText = v;
						schedulePreview();
					}),
				);
			} else if (sl.type === "end") {
				secCore.appendChild(
					makeTextField(
						"Redirect URL (supports {{field}})",
						sl.redirectUrl,
						(v) => {
							sl.redirectUrl = v;
							schedulePreview();
						},
						{ placeholder: "https://example.com/thanks?score={{score}}" },
					),
				);
				secCore.appendChild(
					makeCheckboxField("Show social share & copy link", sl.share, (v) => {
						sl.share = v;
						schedulePreview();
					}),
				);
				secCore.appendChild(
					makeCheckboxField(
						"Show 'Download my responses' button",
						sl.downloadSummary,
						(v) => {
							sl.downloadSummary = v;
							schedulePreview();
						},
					),
				);
			}
		} else if (sl.type === "contact") {
			secCore.appendChild(
				makeTextField("Section heading", sl.heading, (v) => {
					sl.heading = v;
					updateAndPreview();
				}),
			);
			secCore.appendChild(
				makeCheckboxField("Required fields", sl.required, (v) => {
					sl.required = v;
					updateAndPreview();
				}),
			);
		} else {
			secCore.appendChild(
				makeTextField(
					"Question",
					sl.question,
					(v) => {
						sl.question = v;
						updateAndPreview();
					},
					{ multiline: true, recallNames },
				),
			);
			secCore.appendChild(
				makeTextField(
					"Description (optional)",
					sl.description,
					(v) => {
						sl.description = v;
						schedulePreview();
					},
					{ recallNames },
				),
			);
			secCore.appendChild(
				makeTextField(
					"Field name (submission key)",
					sl.name,
					(v) => {
						const clean = v
							.replace(/[^a-zA-Z0-9_$]/g, "")
							.replace(/^([^a-zA-Z_$]+)/, "");
						sl.name = clean;
						schedulePreview();
						return clean;
					},
					{
						placeholder: "fieldName",
						validate: (v) =>
							v && !/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(v)
								? "Must start with a letter, _, or $."
								: "",
					},
				),
			);
			secCore.appendChild(
				makeCheckboxField("Required", sl.required, (v) => {
					sl.required = v;
					updateAndPreview();
				}),
			);
			if (
				["text", "longtext", "email", "url", "number", "aifollowup"].includes(
					sl.type,
				)
			) {
				secCore.appendChild(
					makeTextField("Placeholder", sl.placeholder, (v) => {
						sl.placeholder = v;
						schedulePreview();
					}),
				);
			}
		}
		body.appendChild(secCore);

		// Section 2: Type-Specific Options
		const secType = el("div", { className: "insp-section" }, [
			el("h3", {
				className: "insp-section-title",
				textContent: "Field Options",
			}),
		]);
		let hasTypeOpts = false;

		if (sl.type === "choice" || sl.type === "checkboxes") {
			hasTypeOpts = true;
			secType.appendChild(
				makeStringListEditor(
					"Choices",
					sl.choices,
					(arr) => {
						sl.choices = arr;
						schedulePreview();
					},
					"choice",
				),
			);
			secType.appendChild(
				makeCheckboxField("Randomize order", sl.randomize, (v) => {
					sl.randomize = v;
					schedulePreview();
				}),
			);
			secType.appendChild(
				makeCheckboxField(
					'Include "Other" text option',
					sl.otherOption,
					(v) => {
						sl.otherOption = v;
						schedulePreview();
					},
				),
			);
			secType.appendChild(
				makeTextField(
					'Exclusive "None" option label',
					sl.noneOption,
					(v) => {
						sl.noneOption = v;
						schedulePreview();
					},
					{ placeholder: "None of the above" },
				),
			);
			if (sl.type === "checkboxes") {
				secType.appendChild(
					el("div", { className: "insp-row" }, [
						makeTextField(
							"Min picks",
							sl.minSelections,
							(v) => {
								sl.minSelections = v;
								schedulePreview();
							},
							{ type: "number" },
						),
						makeTextField(
							"Max picks",
							sl.maxSelections,
							(v) => {
								sl.maxSelections = v;
								schedulePreview();
							},
							{ type: "number" },
						),
					]),
				);
			}
		} else if (sl.type === "dropdown") {
			hasTypeOpts = true;
			secType.appendChild(
				makeStringListEditor(
					"Dropdown options",
					sl.options,
					(arr) => {
						sl.options = arr;
						schedulePreview();
					},
					"option",
				),
			);
		} else if (sl.type === "picture") {
			hasTypeOpts = true;
			const pWrap = el("div", { className: "insp-field" }, [
				el("label", { textContent: "Picture choices" }),
			]);
			const pList = el("div", { className: "list-editor" });
			(sl.choices || []).forEach((ch, i) => {
				const lInp = el("input", {
					className: "insp-input",
					placeholder: "Label",
				});
				lInp.value = ch.label || "";
				lInp.addEventListener("input", () => {
					ch.label = lInp.value;
					schedulePreview();
				});
				const uInp = el("input", {
					className: "insp-input",
					placeholder: "Image URL",
				});
				uInp.value = ch.image || "";
				uInp.addEventListener("input", () => {
					ch.image = uInp.value;
					schedulePreview();
				});
				const rm = el("button", {
					type: "button",
					className: "slide-mini-btn danger",
					textContent: "×",
					onClick: () => {
						sl.choices.splice(i, 1);
						renderInspector();
						schedulePreview();
					},
				});
				pList.appendChild(
					el("div", { className: "list-editor-row" }, [lInp, uInp, rm]),
				);
			});
			pWrap.appendChild(pList);
			pWrap.appendChild(
				el("button", {
					type: "button",
					className: "list-add-btn",
					textContent: "+ Add picture",
					onClick: () => {
						sl.choices.push({
							label: `Choice ${sl.choices.length + 1}`,
							image: "/playground/img/mountains.svg",
						});
						renderInspector();
						schedulePreview();
					},
				}),
			);
			secType.appendChild(pWrap);
			secType.appendChild(
				makeCheckboxField("Allow multiple selections", sl.multiple, (v) => {
					sl.multiple = v;
					schedulePreview();
				}),
			);
		} else if (sl.type === "ranking") {
			hasTypeOpts = true;
			secType.appendChild(
				makeStringListEditor(
					"Items to rank",
					sl.choices,
					(arr) => {
						sl.choices = arr;
						schedulePreview();
					},
					"item",
				),
			);
		} else if (sl.type === "matrix") {
			hasTypeOpts = true;
			secType.appendChild(
				makeStringListEditor(
					"Rows",
					sl.rows,
					(arr) => {
						sl.rows = arr;
						schedulePreview();
					},
					"row",
				),
			);
			secType.appendChild(
				makeStringListEditor(
					"Columns",
					sl.columns,
					(arr) => {
						sl.columns = arr;
						schedulePreview();
					},
					"column",
				),
			);
		} else if (sl.type === "rating") {
			hasTypeOpts = true;
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeSelectField(
						"Steps",
						sl.outOf,
						[3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({
							value: String(n),
							label: String(n),
						})),
						(v) => {
							sl.outOf = Number(v);
							schedulePreview();
						},
					),
					makeSelectField(
						"Icon",
						sl.icon,
						[
							{ value: "star", label: "Stars ★" },
							{ value: "heart", label: "Hearts ♥" },
						],
						(v) => {
							sl.icon = v;
							schedulePreview();
						},
					),
				]),
			);
		} else if (sl.type === "nps") {
			hasTypeOpts = true;
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeSelectField(
						"Start at",
						sl.startAt,
						[
							{ value: "0", label: "0" },
							{ value: "1", label: "1" },
						],
						(v) => {
							sl.startAt = Number(v);
							schedulePreview();
						},
					),
					makeSelectField(
						"Out of",
						sl.outOf,
						[5, 7, 10].map((n) => ({ value: String(n), label: String(n) })),
						(v) => {
							sl.outOf = Number(v);
							schedulePreview();
						},
					),
				]),
			);
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeTextField("Start label", sl.labelStart, (v) => {
						sl.labelStart = v;
						schedulePreview();
					}),
					makeTextField("End label", sl.labelEnd, (v) => {
						sl.labelEnd = v;
						schedulePreview();
					}),
				]),
			);
		} else if (sl.type === "slider") {
			hasTypeOpts = true;
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeTextField(
						"Min",
						sl.min,
						(v) => {
							sl.min = Number(v);
							schedulePreview();
						},
						{ type: "number" },
					),
					makeTextField(
						"Max",
						sl.max,
						(v) => {
							sl.max = Number(v);
							schedulePreview();
						},
						{ type: "number" },
					),
				]),
			);
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeTextField(
						"Step",
						sl.step,
						(v) => {
							sl.step = Number(v);
							schedulePreview();
						},
						{ type: "number" },
					),
					makeTextField("Unit", sl.unit, (v) => {
						sl.unit = v;
						schedulePreview();
					}),
				]),
			);
			secType.appendChild(
				makeTextField(
					"Default value",
					sl.defaultValue,
					(v) => {
						sl.defaultValue = Number(v);
						schedulePreview();
					},
					{ type: "number" },
				),
			);
		} else if (sl.type === "date") {
			hasTypeOpts = true;
			secType.appendChild(
				makeSelectField(
					"Date format",
					sl.dateFormat || "MM/DD/YYYY",
					[
						{ value: "MM/DD/YYYY", label: "MM/DD/YYYY (US)" },
						{ value: "DD/MM/YYYY", label: "DD/MM/YYYY (EU/UK)" },
						{ value: "YYYY-MM-DD", label: "YYYY-MM-DD (ISO)" },
						{ value: "DD.MM.YYYY", label: "DD.MM.YYYY" },
					],
					(v) => {
						sl.dateFormat = v;
						schedulePreview();
					},
				),
			);
			secType.appendChild(
				makeCheckboxField("Show calendar picker button", sl.calendar, (v) => {
					sl.calendar = v;
					schedulePreview();
				}),
			);
			const dateRangeErr = () =>
				sl.min &&
				sl.max &&
				/^\d{4}-\d{2}-\d{2}$/.test(sl.min.trim()) &&
				/^\d{4}-\d{2}-\d{2}$/.test(sl.max.trim()) &&
				sl.min.trim() > sl.max.trim()
					? "Min date must be on or before Max date."
					: "";
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeTextField(
						"Min date",
						sl.min,
						(v) => {
							sl.min = v;
							schedulePreview();
						},
						{
							placeholder: "YYYY-MM-DD",
							validate: (v) =>
								v && !/^\d{4}-\d{2}-\d{2}$/.test(v.trim())
									? "Use YYYY-MM-DD."
									: dateRangeErr(),
						},
					),
					makeTextField(
						"Max date",
						sl.max,
						(v) => {
							sl.max = v;
							schedulePreview();
						},
						{
							placeholder: "YYYY-MM-DD",
							validate: (v) =>
								v && !/^\d{4}-\d{2}-\d{2}$/.test(v.trim())
									? "Use YYYY-MM-DD."
									: dateRangeErr(),
						},
					),
				]),
			);
		} else if (sl.type === "phone") {
			hasTypeOpts = true;
			secType.appendChild(
				makeTextField(
					"Default country (ISO-2)",
					sl.country,
					(v) => {
						const clean = v
							.replace(/[^a-zA-Z]/g, "")
							.toUpperCase()
							.slice(0, 2);
						sl.country = clean;
						schedulePreview();
						return clean;
					},
					{
						placeholder: "US",
						validate: (v) =>
							v && !/^[A-Z]{2}$/.test(v)
								? "Enter a 2-letter ISO code (e.g. US, GB, DE)."
								: "",
					},
				),
			);
			secType.appendChild(
				makeTextField("Allowed countries", sl.availableCountries, (v) => {
					sl.availableCountries = v;
					schedulePreview();
				}),
			);
		} else if (sl.type === "file") {
			hasTypeOpts = true;
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeTextField(
						"Max size (MB)",
						sl.sizeLimit,
						(v) => {
							sl.sizeLimit = Number(v) || 10;
							schedulePreview();
						},
						{ type: "number" },
					),
					makeTextField(
						"Max files",
						sl.maxFiles,
						(v) => {
							sl.maxFiles = v;
							schedulePreview();
						},
						{ type: "number", placeholder: "1" },
					),
				]),
			);
			secType.appendChild(
				makeCheckboxField("Allow multiple files", sl.multiple, (v) => {
					sl.multiple = v;
					schedulePreview();
				}),
			);
			secType.appendChild(
				makeCheckboxField("Images only", sl.imageOnly, (v) => {
					sl.imageOnly = v;
					schedulePreview();
				}),
			);
			secType.appendChild(
				makeTextField(
					"Accept filter (e.g. .pdf,.docx)",
					sl.accept,
					(v) => {
						sl.accept = v;
						schedulePreview();
					},
					{ placeholder: ".pdf,.png" },
				),
			);
		} else if (sl.type === "payment") {
			hasTypeOpts = true;
			secType.appendChild(
				makeTextField("Item name", sl.itemName, (v) => {
					sl.itemName = v;
					schedulePreview();
				}),
			);
			secType.appendChild(
				el("div", { className: "insp-row" }, [
					makeTextField(
						"Amount",
						sl.amount,
						(v) => {
							sl.amount = v === "" ? 0 : Math.max(0, Number(v) || 0);
							schedulePreview();
						},
						{
							type: "number",
							min: 0,
							validate: (v) =>
								v !== "" && Number(v) < 0 ? "Amount cannot be negative." : "",
						},
					),
					makeSelectField(
						"Currency",
						sl.currency,
						["USD", "EUR", "GBP", "CAD", "AUD", "JPY"].map((cur) => ({
							value: cur,
							label: cur,
						})),
						(v) => {
							sl.currency = v;
							schedulePreview();
						},
					),
				]),
			);
			secType.appendChild(
				makeTextField(
					"Dynamic amount variable (optional)",
					sl.amountVar,
					(v) => {
						sl.amountVar = v;
						schedulePreview();
					},
					{ placeholder: "price" },
				),
			);
			secType.appendChild(
				makeTextField(
					"Stripe Publishable Key (live mode)",
					sl.stripeKey,
					(v) => {
						sl.stripeKey = v;
						schedulePreview();
					},
					{
						placeholder: "pk_live_...",
						validate: (v) =>
							/^sk_(live|test)_/i.test(String(v || "").trim())
								? "Secret key detected! Never put sk_ keys in client code (excluded from export)."
								: "",
					},
				),
			);
			secType.appendChild(
				makeTextField(
					"PaymentIntent endpoint URL",
					sl.intentUrl,
					(v) => {
						sl.intentUrl = v;
						schedulePreview();
					},
					{ placeholder: "/api/create-payment-intent" },
				),
			);
		} else if (sl.type === "scheduling") {
			hasTypeOpts = true;
			secType.appendChild(
				makeTextField(
					"Calendly / Cal.com URL (optional embed)",
					sl.url,
					(v) => {
						sl.url = v;
						schedulePreview();
					},
					{ placeholder: "https://calendly.com/team/30min" },
				),
			);
			secType.appendChild(
				makeTextField(
					"Meeting duration (min)",
					sl.duration,
					(v) => {
						sl.duration = Number(v) || 30;
						schedulePreview();
					},
					{ type: "number" },
				),
			);
			secType.appendChild(
				makeTextField(
					"Built-in slots (comma-separated)",
					sl.slots,
					(v) => {
						sl.slots = v;
						schedulePreview();
					},
					{
						placeholder: "09:00, 10:30, 14:00",
						validate: (v) => {
							const bad = String(v || "")
								.split(",")
								.map((x) => x.trim())
								.filter((x) => x && !VALID_SLOT_RE.test(x));
							return bad.length > 0
								? `Invalid time slot(s) ignored: ${bad.join(", ")}`
								: "";
						},
					},
				),
			);
		} else if (sl.type === "aifollowup") {
			hasTypeOpts = true;
			secType.appendChild(
				makeTextField(
					"Source field name",
					sl.sourceField,
					(v) => {
						sl.sourceField = v;
						schedulePreview();
					},
					{ placeholder: "previousField" },
				),
			);
			secType.appendChild(
				makeTextField("AI Endpoint URL", sl.endpoint, (v) => {
					sl.endpoint = v;
					schedulePreview();
				}),
			);
			secType.appendChild(
				makeTextField(
					"Prompt instruction",
					sl.prompt,
					(v) => {
						sl.prompt = v;
						schedulePreview();
					},
					{ multiline: true },
				),
			);
		}

		if (hasTypeOpts) {
			body.appendChild(secType);
		}

		// Section 3: Slide Behavior (Group & Auto-advance)
		if (sl.type !== "welcome" && sl.type !== "end") {
			const detBehav = el("details", { className: "insp-details" }, [
				el("summary", { textContent: "Slide Controls & Question Group" }),
			]);
			const dBody = el("div", { className: "insp-details-body" }, [
				makeTextField(
					"Custom button text",
					sl.buttonText,
					(v) => {
						sl.buttonText = v;
						schedulePreview();
					},
					{ placeholder: "OK / Continue" },
				),
				makeSelectField(
					"Auto-advance on single pick",
					sl.autoAdvance || "inherit",
					[
						{ value: "inherit", label: "Inherit form default" },
						{ value: "on", label: "Always on" },
						{ value: "off", label: "Off for this slide" },
					],
					(v) => {
						sl.autoAdvance = v;
						schedulePreview();
					},
				),
				el("div", { className: "insp-row" }, [
					makeTextField(
						"Group ID (e.g. profile)",
						sl.group,
						(v) => {
							sl.group = v;
							updateAndPreview();
						},
						{ placeholder: "Optional" },
					),
					makeTextField(
						"Group title",
						sl.groupTitle,
						(v) => {
							sl.groupTitle = v;
							schedulePreview();
						},
						{ placeholder: "About You" },
					),
				]),
			]);
			detBehav.appendChild(dBody);
			body.appendChild(detBehav);
		}

		// Section 4: Media (Image / Video & 6 Layouts)
		const detMedia = el("details", { className: "insp-details" }, [
			el("summary", { textContent: "Media (Image / Video & Layout)" }),
		]);
		if (sl.media && (sl.media.image || sl.media.video)) {
			detMedia.open = true;
		}
		const mBody = el("div", { className: "insp-details-body" });
		mBody.appendChild(
			makeTextField(
				"Image URL",
				sl.media.image,
				(v) => {
					sl.media.image = v;
					schedulePreview();
				},
				{ placeholder: "/playground/img/welcome-hero.svg" },
			),
		);
		const chipRow = el("div", { className: "sample-img-chips" });
		SAMPLE_IMAGES.forEach((img) => {
			chipRow.appendChild(
				el("button", {
					type: "button",
					className: "sample-chip",
					textContent: img.label,
					onClick: () => {
						sl.media.image = img.url;
						renderInspector();
						schedulePreview();
					},
				}),
			);
		});
		chipRow.appendChild(
			el("button", {
				type: "button",
				className: "sample-chip",
				textContent: "Clear",
				onClick: () => {
					sl.media.image = "";
					sl.media.video = "";
					renderInspector();
					schedulePreview();
				},
			}),
		);
		mBody.appendChild(chipRow);
		mBody.appendChild(
			makeTextField(
				"Video URL (YouTube, Vimeo, or MP4)",
				sl.media.video,
				(v) => {
					sl.media.video = v;
					schedulePreview();
				},
				{ placeholder: "https://youtube.com/watch?v=..." },
			),
		);
		mBody.appendChild(
			makeSelectField(
				"Media layout",
				sl.media.layout || "stack",
				[
					{ value: "stack", label: "Stack (above content)" },
					{ value: "float-left", label: "Float Left" },
					{ value: "float-right", label: "Float Right" },
					{ value: "split-left", label: "Split Left (50/50)" },
					{ value: "split-right", label: "Split Right (50/50)" },
					{ value: "wallpaper", label: "Full-bleed Wallpaper" },
				],
				(v) => {
					sl.media.layout = v;
					schedulePreview();
				},
			),
		);
		mBody.appendChild(
			el("div", { className: "insp-row" }, [
				makeTextField(
					"Alt text",
					sl.media.alt,
					(v) => {
						sl.media.alt = v;
						schedulePreview();
					},
					{ placeholder: "Image description" },
				),
				makeTextField(
					"Brightness (%)",
					sl.media.brightness ?? 100,
					(v) => {
						sl.media.brightness =
							v === ""
								? 100
								: Math.min(
										200,
										Math.max(0, Number.isNaN(Number(v)) ? 100 : Number(v)),
									);
						schedulePreview();
					},
					{ type: "number", min: 0, max: 200 },
				),
			]),
		);
		detMedia.appendChild(mBody);
		body.appendChild(detMedia);

		// Section 5: Logic & Scoring
		if (sl.type !== "welcome") {
			const detLogic = el("details", { className: "insp-details" }, [
				el("summary", { textContent: "Logic Jump & Scoring Rules" }),
			]);
			if (
				sl.jumpCondition ||
				(Array.isArray(sl.calculations) && sl.calculations.length > 0)
			) {
				detLogic.open = true;
			}
			const lBody = el("div", { className: "insp-details-body" });
			lBody.appendChild(
				makeTextField(
					sl.type === "end"
						? "Show this ending when (condition)"
						: "Only show this slide when (condition)",
					sl.jumpCondition,
					(v) => {
						sl.jumpCondition = v;
						updateAndPreview();
					},
					{ placeholder: "e.g. score >= 50 or tier == 'Pro'" },
				),
			);

			if (sl.type !== "end") {
				const calcList = el("div", { className: "list-editor" });
				(sl.calculations || []).forEach((rule, rIdx) => {
					const card = el("div", { className: "calc-rule-card" }, [
						el("div", { className: "insp-row" }, [
							makeTextField("Variable", rule.target, (v) => {
								rule.target = v;
								schedulePreview();
							}),
							makeSelectField(
								"Op",
								rule.op || "+=",
								[
									{ value: "+=", label: "Add (+=)" },
									{ value: "-=", label: "Subtract (-=)" },
									{ value: "=", label: "Set (=)" },
									{ value: "*=", label: "Multiply (*=)" },
								],
								(v) => {
									rule.op = v;
									schedulePreview();
								},
							),
						]),
						makeTextField("Value / expression", rule.value, (v) => {
							rule.value = v;
							schedulePreview();
						}),
						makeTextField(
							"When (optional)",
							rule.when,
							(v) => {
								rule.when = v;
								schedulePreview();
							},
							{ placeholder: "tier == 'Pro'" },
						),
						el("button", {
							type: "button",
							className: "list-add-btn",
							textContent: "Remove rule",
							onClick: () => {
								sl.calculations.splice(rIdx, 1);
								renderInspector();
								schedulePreview();
							},
						}),
					]);
					calcList.appendChild(card);
				});
				lBody.appendChild(calcList);
				lBody.appendChild(
					el("button", {
						type: "button",
						className: "list-add-btn",
						textContent: "+ Add calculation rule",
						onClick: () => {
							if (!Array.isArray(sl.calculations)) {
								sl.calculations = [];
							}
							sl.calculations.push({
								target: "score",
								op: "+=",
								value: "10",
								when: "",
							});
							renderInspector();
							schedulePreview();
						},
					}),
				);
			}
			detLogic.appendChild(lBody);
			body.appendChild(detLogic);
		}
	}

	function renderSettingsInspector(body) {
		const s = state.settings;

		const secGen = el("div", { className: "insp-section" }, [
			el("h3", { className: "insp-section-title", textContent: "General" }),
			makeTextField("Form ID", s.id, (v) => {
				s.id = v.replace(/[^a-zA-Z0-9:._-]/g, "");
				schedulePreview();
			}),
			makeTextField(
				"Submission endpoint (postUrl)",
				s.postUrl,
				(v) => {
					s.postUrl = v;
					schedulePreview();
				},
				{ placeholder: "/api/submit or https://hooks.example.com/..." },
			),
			makeTextField(
				"Hidden fields (comma-separated)",
				s.hiddenFields,
				(v) => {
					s.hiddenFields = v;
					schedulePreview();
				},
				{ placeholder: "utm_source, utm_medium, ref" },
			),
			makeTextField(
				"Language switcher codes",
				s.languageSwitcher,
				(v) => {
					s.languageSwitcher = v;
					schedulePreview();
				},
				{ placeholder: "en, es, fr, de, ar" },
			),
		]);
		body.appendChild(secGen);

		const secTheme = el("div", { className: "insp-section" }, [
			el("h3", { className: "insp-section-title", textContent: "Theme" }),
			el("div", { className: "insp-row" }, [
				makeSelectField(
					"Color scheme",
					s.colorScheme,
					[
						{ value: "light", label: "Light" },
						{ value: "dark", label: "Dark" },
					],
					(v) => {
						s.colorScheme = v;
						if (v === "dark" && matchesThemePalette(s, LIGHT_THEME_DEFAULTS)) {
							Object.assign(s, DARK_THEME_DEFAULTS);
							renderInspector();
						} else if (
							v === "light" &&
							matchesThemePalette(s, DARK_THEME_DEFAULTS)
						) {
							Object.assign(s, LIGHT_THEME_DEFAULTS);
							renderInspector();
						}
						schedulePreview();
					},
				),
				makeSelectField(
					"Corners",
					s.rounded,
					[
						{ value: "default", label: "Rounded" },
						{ value: "none", label: "Square" },
						{ value: "pill", label: "Pill" },
					],
					(v) => {
						s.rounded = v;
						schedulePreview();
					},
				),
			]),
			makeColorField("Accent color", s.accent, (v) => {
				s.accent = v;
				schedulePreview();
			}),
			makeColorField("Button text color", s.accentForeground, (v) => {
				s.accentForeground = v;
				schedulePreview();
			}),
			makeColorField("Background color", s.backgroundColor, (v) => {
				s.backgroundColor = v;
				schedulePreview();
			}),
			makeColorField("Text color", s.color, (v) => {
				s.color = v;
				schedulePreview();
			}),
			makeTextField(
				"Font family (optional)",
				s.fontFamily,
				(v) => {
					s.fontFamily = v;
					schedulePreview();
				},
				{ placeholder: "Inter, system-ui, sans-serif" },
			),
			makeCheckboxField("Show dark/light toggle", s.colorSchemeToggle, (v) => {
				s.colorSchemeToggle = v;
				schedulePreview();
			}),
		]);
		body.appendChild(secTheme);

		const secBehav = el("div", { className: "insp-section" }, [
			el("h3", {
				className: "insp-section-title",
				textContent: "Behavior & Variables",
			}),
			el("div", { className: "insp-row" }, [
				makeSelectField(
					"Auto-advance",
					s.autoAdvance,
					[
						{ value: "on", label: "On" },
						{ value: "off", label: "Off" },
					],
					(v) => {
						s.autoAdvance = v;
						schedulePreview();
					},
				),
				makeSelectField(
					"Default date format",
					s.dateFormat,
					[
						{ value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
						{ value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
						{ value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
					],
					(v) => {
						s.dateFormat = v;
						schedulePreview();
					},
				),
			]),
			makeCheckboxField("Prefill fields from URL params", s.urlPrefill, (v) => {
				s.urlPrefill = v;
				schedulePreview();
			}),
			makeCheckboxField(
				"Auto-save partial drop-offs",
				s.autoSavePartial,
				(v) => {
					s.autoSavePartial = v;
					schedulePreview();
				},
			),
			makeCheckboxField(
				"Prevent duplicate submissions",
				s.preventDuplicateSubmissions,
				(v) => {
					s.preventDuplicateSubmissions = v;
					schedulePreview();
				},
			),
			makeCheckboxField("Show restart button on end", s.restartButton, (v) => {
				s.restartButton = v;
				schedulePreview();
			}),
			makeTextField(
				"Initial variables (JSON)",
				s.variablesJson,
				(v) => {
					s.variablesJson = v;
					schedulePreview();
				},
				{
					placeholder: '{"score": 0, "price": 29}',
					validate: (v) => {
						const t = String(v || "").trim();
						if (!t) {
							return "";
						}
						try {
							const parsed = JSON.parse(t);
							if (
								!parsed ||
								typeof parsed !== "object" ||
								Array.isArray(parsed)
							) {
								return 'Variables must be a JSON object, e.g. {"score": 0}.';
							}
							return "";
						} catch {
							return "Invalid JSON object.";
						}
					},
				},
			),
		]);
		body.appendChild(secBehav);

		const secGate = el("div", { className: "insp-section" }, [
			el("h3", {
				className: "insp-section-title",
				textContent: "Access Gating (Client-Side Convenience)",
			}),
			makeTextField(
				"Password gate (client-side only)",
				s.password,
				(v) => {
					s.password = v;
					saveDraft();
					scheduleHistoryCommit();
				},
				{ placeholder: "Leave blank for open access" },
			),
			makeTextField(
				"Close after ISO date (optional)",
				s.closeAfter,
				(v) => {
					s.closeAfter = v;
					saveDraft();
					scheduleHistoryCommit();
				},
				{
					placeholder: "2027-01-01T00:00:00Z",
					validate: (v) => {
						const t = String(v || "").trim();
						if (!t) {
							return "";
						}
						return Number.isNaN(Date.parse(t))
							? "Enter a valid ISO date (e.g. 2027-01-01T00:00:00Z)."
							: "";
					},
				},
			),
		]);
		body.appendChild(secGate);
	}

	function renderInspector() {
		const body = document.getElementById("inspector-body");
		if (!body) {
			return;
		}
		body.innerHTML = "";
		if (activeInspTab === "settings") {
			renderSettingsInspector(body);
		} else {
			renderSlideInspector(body);
		}
	}

	function setInspectorTab(tab) {
		activeInspTab = tab;
		document.querySelectorAll("[data-insp-tab]").forEach((btn) => {
			const isAct = btn.getAttribute("data-insp-tab") === tab;
			btn.classList.toggle("is-active", isAct);
			btn.setAttribute("aria-selected", String(isAct));
		});
		const body = document.getElementById("inspector-body");
		if (body) {
			body.setAttribute(
				"aria-labelledby",
				tab === "settings" ? "tab-settings" : "tab-slide",
			);
		}
	}

	/* ============================================================================
	 * Export / Embed Code Generation
	 * ========================================================================== */

	function generateExportCode(precompiledTpl) {
		const tpl =
			typeof precompiledTpl === "string"
				? precompiledTpl
				: cachedExportTemplate !== null
					? cachedExportTemplate
					: compileToTemplate(state, { forPreview: false });
		const s = state.settings;
		const mode = document.getElementById("export-mode").value;
		const isolate = document.getElementById("export-isolate").value;

		if (activeExportTab === "markdown") {
			return tpl;
		}

		const runtimeOpts = {
			isFullPage: false,
			saveState: true,
			urlPrefill: Boolean(s.urlPrefill),
		};
		if (s.autoSavePartial) {
			runtimeOpts.autoSavePartial = true;
		}
		if (s.preventDuplicateSubmissions) {
			runtimeOpts.preventDuplicateSubmissions = true;
		}
		if (s.password && s.password.trim()) {
			runtimeOpts.password = s.password.trim();
		}
		if (
			s.closeAfter &&
			s.closeAfter.trim() &&
			!Number.isNaN(Date.parse(s.closeAfter.trim()))
		) {
			runtimeOpts.closeAfter = s.closeAfter.trim();
		}

		const safeTpl = safeJsonForScript(tpl);
		const safeRuntimeOpts = safeJsonForScript(runtimeOpts, 2);

		if (activeExportTab === "composer") {
			return [
				`// Mount into <div id="my-form" style="height: 640px"></div>`,
				`import "formsmd/dist/css/formsmd.min.css";`,
				`import { Formsmd } from "formsmd";`,
				``,
				`const template = ${safeTpl};`,
				``,
				`const form = new Formsmd(`,
				`  template,`,
				`  document.getElementById("my-form"),`,
				`  ${safeRuntimeOpts}`,
				`);`,
				`form.init();`,
			].join("\n");
		}

		// HTML Embed
		const baseHead = [
			`<!-- Include your fork's built CSS & JS -->`,
			`<link rel="stylesheet" href="/dist/css/formsmd.min.css" />`,
			`<script src="/dist/js/formsmd.bundle.min.js"><\/script>`,
		].join("\n");

		if (mode === "inline") {
			return [
				baseHead,
				``,
				`<div id="form-container" style="height: 640px;"></div>`,
				`<script>`,
				`  const template = ${safeTpl};`,
				`  const form = new Formsmd(template, document.getElementById("form-container"), ${safeRuntimeOpts});`,
				`  form.init();`,
				`<\/script>`,
			].join("\n");
		}

		const widgetOpts = {
			...(mode === "popup" || mode === "slider"
				? { autoOpen: false, destroyOnClose: true }
				: { position: "right" }),
			...(mode === "sidetab" ? { buttonText: s.title || "Feedback" } : {}),
			...(isolate !== "none" ? { isolate } : {}),
			formOptions: runtimeOpts,
		};
		const safeWidgetOpts = safeJsonForScript(widgetOpts, 2);
		const safeTitleHtml = escapeHtml(s.title || "Form");

		const triggerHtml =
			mode === "popup" || mode === "slider"
				? `<button type="button" id="open-my-form">Open ${safeTitleHtml}</button>\n`
				: "";
		const initCall =
			mode === "popup" || mode === "slider"
				? [
						`  document.getElementById("open-my-form").addEventListener("click", () => {`,
						`    FormsmdWidget.${mode}(template, { ...${safeWidgetOpts}, autoOpen: true });`,
						`  });`,
					].join("\n")
				: `  FormsmdWidget.${mode}(template, ${safeWidgetOpts});`;

		return [
			baseHead,
			``,
			triggerHtml + `<script>`,
			`  const template = ${safeTpl};`,
			initCall,
			`<\/script>`,
		].join("\n");
	}

	function refreshExportOutput() {
		const codeEl = document.getElementById("export-code-output");
		const optsEl = document.getElementById("export-embed-opts");
		if (optsEl) {
			optsEl.style.display = activeExportTab === "html" ? "flex" : "none";
		}
		if (codeEl) {
			codeEl.textContent = generateExportCode();
		}
	}

	/* ============================================================================
	 * Type Picker Modal
	 * ========================================================================== */

	function renderTypePicker(filter) {
		const grid = document.getElementById("type-picker-grid");
		if (!grid) {
			return;
		}
		grid.innerHTML = "";
		const q = String(filter || "")
			.trim()
			.toLowerCase();
		let totalMatches = 0;

		for (const cat of TYPE_CATALOG) {
			const matches = cat.items.filter(
				(it) =>
					!q ||
					it.label.toLowerCase().includes(q) ||
					it.type.toLowerCase().includes(q) ||
					cat.category.toLowerCase().includes(q),
			);
			if (matches.length === 0) {
				continue;
			}
			totalMatches += matches.length;
			const sec = el("div", {}, [
				el("h3", { className: "type-cat-title", textContent: cat.category }),
			]);
			const row = el("div", { className: "type-cat-items" });
			for (const it of matches) {
				row.appendChild(
					el(
						"button",
						{
							type: "button",
							className: "type-card",
							onClick: () => {
								closeModal("add-modal");
								addSlideOfType(it.type);
							},
						},
						[
							el("span", {
								className: "type-card-icon",
								textContent: it.icon,
							}),
							el("span", {
								className: "type-card-name",
								textContent: it.label,
							}),
						],
					),
				);
			}
			sec.appendChild(row);
			grid.appendChild(sec);
		}

		if (totalMatches === 0) {
			grid.appendChild(
				el("div", {
					className: "type-picker-empty",
					textContent: `No question types matching "${String(filter || "").trim()}".`,
				}),
			);
		}
	}

	const MODAL_FOCUSABLE =
		'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

	function getOpenModal() {
		const addM = document.getElementById("add-modal");
		if (addM && !addM.hidden) {
			return addM;
		}
		const expM = document.getElementById("export-modal");
		if (expM && !expM.hidden) {
			return expM;
		}
		return null;
	}

	function openModal(id, focusEl) {
		const m = document.getElementById(id);
		if (!m) {
			return;
		}
		lastModalTrigger = document.activeElement;
		m.hidden = false;
		const shell = document.querySelector(".studio-shell");
		if (shell) {
			shell.setAttribute("inert", "");
		}
		const target = focusEl || m.querySelector(MODAL_FOCUSABLE);
		if (target && typeof target.focus === "function") {
			target.focus();
		}
	}

	function closeModal(id) {
		const m = document.getElementById(id);
		if (!m || m.hidden) {
			return;
		}
		m.hidden = true;
		if (id === "export-modal") {
			cachedExportTemplate = null;
		}
		if (!getOpenModal()) {
			const shell = document.querySelector(".studio-shell");
			if (shell) {
				shell.removeAttribute("inert");
			}
			if (lastModalTrigger && typeof lastModalTrigger.focus === "function") {
				lastModalTrigger.focus();
			}
			lastModalTrigger = null;
		}
	}

	/* ============================================================================
	 * Boot & Event Wiring
	 * ========================================================================== */

	function syncTopbarTitle() {
		const inp = document.getElementById("form-title-input");
		if (inp) {
			inp.value = state.settings.title || "Untitled Form";
		}
	}

	document.getElementById("form-title-input").addEventListener("input", (e) => {
		state.settings.title = e.target.value;
		schedulePreview();
	});

	document.getElementById("preset-select").addEventListener("change", (e) => {
		const val = e.target.value;
		if (!val) {
			return;
		}
		flushPendingHistory();
		state = createPreset(val);
		selectedSlideId = state.slides[0] ? state.slides[0].id : null;
		e.target.value = "";
		recordHistory();
		syncTopbarTitle();
		setInspectorTab("slide");
		renderSlideList();
		renderInspector();
		renderPreviewNow();
		saveDraft();
		showToast(`Loaded "${state.settings.title}" template.`, {
			undoFn: makeUndoForLatestOp(),
		});
	});

	document.getElementById("btn-undo").addEventListener("click", () => {
		undo();
	});

	document.getElementById("btn-redo").addEventListener("click", () => {
		redo();
	});

	document.querySelectorAll("[data-device]").forEach((btn) => {
		btn.addEventListener("click", () => {
			activeDevice = btn.getAttribute("data-device");
			document.querySelectorAll("[data-device]").forEach((b) => {
				const isAct = b === btn;
				b.classList.toggle("is-active", isAct);
				b.setAttribute("aria-pressed", String(isAct));
			});
			const frame = document.getElementById("preview-frame");
			frame.classList.toggle("is-desktop", activeDevice === "desktop");
			frame.classList.toggle("is-mobile", activeDevice === "mobile");
			renderPreviewNow();
		});
	});

	document.querySelectorAll("[data-test-widget]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const mode = btn.getAttribute("data-test-widget");
			if (activeTestWidget) {
				activeTestWidget.destroy();
				activeTestWidget = null;
			}
			const tpl = compileToTemplate(state, { forPreview: true });
			activeTestWidget = FormsmdWidget[mode](tpl, {
				autoOpen: true,
				destroyOnClose: true,
				position: "right",
				formOptions: buildRuntimeOptions(state, {
					autoSavePartial: false,
					preventDuplicateSubmissions: false,
				}),
			});
		});
	});

	document.getElementById("btn-add-slide").addEventListener("click", () => {
		const search = document.getElementById("type-search");
		if (search) {
			search.value = "";
		}
		renderTypePicker("");
		openModal("add-modal", search);
	});

	document.getElementById("type-search").addEventListener("input", (e) => {
		renderTypePicker(e.target.value);
	});

	document.getElementById("type-search").addEventListener("keydown", (e) => {
		if (e.key === "Enter") {
			const firstCard = document.querySelector("#type-picker-grid .type-card");
			if (firstCard) {
				e.preventDefault();
				firstCard.click();
			}
		}
	});

	document.getElementById("btn-open-settings").addEventListener("click", () => {
		setInspectorTab("settings");
		renderInspector();
	});

	const inspTabs = Array.from(document.querySelectorAll("[data-insp-tab]"));
	inspTabs.forEach((btn, idx) => {
		btn.addEventListener("click", () => {
			setInspectorTab(btn.getAttribute("data-insp-tab"));
			renderInspector();
		});
		btn.addEventListener("keydown", (e) => {
			if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
				e.preventDefault();
				const next =
					inspTabs[
						(idx + (e.key === "ArrowRight" ? 1 : -1) + inspTabs.length) %
							inspTabs.length
					];
				next.focus();
				setInspectorTab(next.getAttribute("data-insp-tab"));
				renderInspector();
			}
		});
	});

	document
		.getElementById("btn-reset-preview")
		.addEventListener("click", renderPreviewNow);

	// Save / Import JSON drafts
	document.getElementById("btn-save-json").addEventListener("click", () => {
		const blob = new Blob([JSON.stringify(state, null, 2)], {
			type: "application/json",
		});
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${state.settings.id || "form"}-draft.json`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 500);
	});

	document.getElementById("btn-import").addEventListener("click", () => {
		document.getElementById("import-file-input").click();
	});

	document
		.getElementById("import-file-input")
		.addEventListener("change", (e) => {
			const file = e.target.files && e.target.files[0];
			if (!file) {
				return;
			}
			const reader = new FileReader();
			reader.onload = () => {
				try {
					const parsed = JSON.parse(String(reader.result || ""));
					const normalized = normalizeState(parsed);
					if (!normalized) {
						showToast(
							"Invalid draft JSON: expected a non-empty slides array.",
							{
								isError: true,
							},
						);
						return;
					}
					flushPendingHistory();
					const prevState = state;
					const prevSelected = selectedSlideId;
					const opSelection = selectedSlideId;
					try {
						state = normalized;
						selectedSlideId = state.slides[0].id;
						syncTopbarTitle();
						setInspectorTab("slide");
						renderSlideList();
						renderInspector();
						renderPreviewNow();
					} catch (renderErr) {
						state = prevState;
						selectedSlideId = prevSelected;
						syncTopbarTitle();
						renderSlideList();
						renderInspector();
						renderPreviewNow();
						console.error(renderErr);
						showToast(
							"That draft couldn't be rendered, so nothing was changed.",
							{
								isError: true,
							},
						);
						return;
					}
					recordHistory(opSelection);
					saveDraft();
					showToast(
						`Imported "${state.settings.title}" (${state.slides.length} slides).`,
						{ undoFn: makeUndoForLatestOp() },
					);
				} catch {
					showToast("Could not parse JSON file.", { isError: true });
				}
			};
			reader.readAsText(file);
			e.target.value = "";
		});

	// Export modal
	document.getElementById("btn-export").addEventListener("click", () => {
		cachedExportTemplate = compileToTemplate(state, { forPreview: false });
		refreshExportOutput();
		openModal(
			"export-modal",
			document.querySelector("[data-export-tab].is-active"),
		);
	});

	document.querySelectorAll("[data-export-tab]").forEach((btn) => {
		btn.addEventListener("click", () => {
			activeExportTab = btn.getAttribute("data-export-tab");
			document.querySelectorAll("[data-export-tab]").forEach((b) => {
				b.classList.toggle("is-active", b === btn);
			});
			refreshExportOutput();
		});
	});

	document
		.getElementById("export-mode")
		.addEventListener("change", refreshExportOutput);
	document
		.getElementById("export-isolate")
		.addEventListener("change", refreshExportOutput);

	document.getElementById("btn-copy-export").addEventListener("click", () => {
		const btn = document.getElementById("btn-copy-export");
		const text = generateExportCode();
		const flash = (msg) => {
			btn.textContent = msg;
			setTimeout(() => {
				btn.textContent = "Copy to clipboard";
			}, 1800);
		};
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard
				.writeText(text)
				.then(() => flash("Copied!"))
				.catch(() => flash("Copy failed"));
		} else {
			flash("Copy unavailable");
		}
	});

	document
		.getElementById("btn-download-export")
		.addEventListener("click", () => {
			const ext =
				activeExportTab === "markdown"
					? "md"
					: activeExportTab === "composer"
						? "js"
						: "html";
			const blob = new Blob([generateExportCode()], {
				type: "text/plain;charset=utf-8",
			});
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = `${state.settings.id || "form"}.${ext}`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 500);
		});

	document.querySelectorAll("[data-close-modal]").forEach((elNode) => {
		elNode.addEventListener("click", () => {
			closeModal(elNode.getAttribute("data-close-modal"));
		});
	});

	// Capture-phase shortcuts: modal Escape/focus-trap + global Cmd/Ctrl+Z undo & redo
	window.addEventListener(
		"keydown",
		(e) => {
			const openM = getOpenModal();
			if (openM) {
				if (e.key === "Escape") {
					e.preventDefault();
					e.stopPropagation();
					closeModal(openM.id);
					return;
				}
				if (e.key === "Tab") {
					const focusables = Array.from(
						openM.querySelectorAll(MODAL_FOCUSABLE),
					).filter((elNode) => elNode.offsetParent !== null);
					if (focusables.length === 0) {
						return;
					}
					const first = focusables[0];
					const last = focusables[focusables.length - 1];
					if (e.shiftKey) {
						if (
							document.activeElement === first ||
							!openM.contains(document.activeElement)
						) {
							e.preventDefault();
							last.focus();
						}
					} else if (
						document.activeElement === last ||
						!openM.contains(document.activeElement)
					) {
						e.preventDefault();
						first.focus();
					}
				}
				return;
			}

			// Global Undo / Redo shortcuts (skip when interacting inside the live preview form or test widget)
			if ((e.metaKey || e.ctrlKey) && !e.altKey) {
				const key = String(e.key || "").toLowerCase();
				const isUndo = key === "z" && !e.shiftKey;
				const isRedo =
					(key === "z" && e.shiftKey) ||
					(key === "y" && e.ctrlKey && !e.metaKey);
				if (isUndo || isRedo) {
					const active = document.activeElement;
					const insidePreview =
						active &&
						typeof active.closest === "function" &&
						Boolean(active.closest("#preview-mount, .fmd-widget-root"));
					// While a test widget is open, the builder behind it is inert: leave
					// ⌘Z to the widget's own inputs instead of rewriting the draft.
					const testWidgetOpen = Boolean(
						document.querySelector(".fmd-widget-root.fmd-widget-is-open"),
					);
					if (!insidePreview && !testWidgetOpen) {
						e.preventDefault();
						if (isUndo) {
							undo();
						} else {
							redo();
						}
					}
				}
			}
		},
		true,
	);

	// Initial render (a stored draft that can't render falls back to a template
	// instead of crashing on every reload)
	try {
		compileToTemplate(state, { forPreview: true });
		syncTopbarTitle();
		updateHistoryButtons();
		renderSlideList();
		renderInspector();
		renderPreviewNow();
	} catch (bootErr) {
		console.error("Saved draft could not be rendered:", bootErr);
		try {
			localStorage.setItem(
				`${DRAFT_KEY}:broken`,
				localStorage.getItem(DRAFT_KEY) || "",
			);
		} catch {
			// Ignore
		}
		state = createPreset("lead");
		selectedSlideId = state.slides[0].id;
		historyStack = [
			{
				stateJson: JSON.stringify(state),
				selectedSlideId,
				selectionBefore: selectedSlideId,
			},
		];
		historyIndex = 0;
		saveDraft();
		syncTopbarTitle();
		updateHistoryButtons();
		renderSlideList();
		renderInspector();
		renderPreviewNow();
		showToast(
			"Your saved draft couldn't be opened, so a template was loaded. A copy was kept in localStorage.",
			{ isError: true },
		);
	}
})();
