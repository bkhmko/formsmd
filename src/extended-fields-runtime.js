"use strict";

const { isSafeUrl } = require("./helpers");
const { loadExternalScriptOnce } = require("./form-features");

/**
 * Format a Date object as local YYYY-MM-DD (avoiding UTC midnight date drift).
 *
 * @param {Date} d
 * @returns {string}
 */
function formatLocalIsoDate(d) {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Read saved formData once using Formsmd's canonical storage key.
 *
 * @param {Object} instance
 * @returns {Object|null}
 */
function getSavedFormData(instance) {
	if (!instance || !instance.options || !instance.options.saveState) {
		return null;
	}
	try {
		const key =
			typeof instance.getLocalStorageKey === "function"
				? instance.getLocalStorageKey("form-data")
				: `${instance.getIdPrefix()}formData`;
		const raw = localStorage.getItem(key);
		return raw ? JSON.parse(raw) : null;
	} catch {
		return null;
	}
}

/**
 * Helper to save a field value into Formsmd state, localStorage, and live bindings.
 *
 * @param {Object} instance
 * @param {string} name
 * @param {*} value
 * @param {string} fieldType
 * @param {HTMLElement} [formField]
 */
function commitValue(instance, name, value, fieldType, formField) {
	instance._hasUserInput = true;
	instance.state.formData[name] = value;
	if (fieldType) {
		instance.state.fieldTypes[name] = fieldType;
	}
	if (instance.options.saveState) {
		try {
			instance.saveFieldValue(name, value);
		} catch {
			// Ignore storage quota errors (e.g. large signature images)
		}
	}
	if (formField) {
		instance.removeFieldErrors(formField);
	}
	instance.reRenderBindElems(name);
}

/**
 * 1. Address fields
 */
function initAddressFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="address"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const hidden = field.querySelector(".fmd-address-value");
			const parts = Array.from(field.querySelectorAll(".fmd-address-part"));

			const sync = (isInitial) => {
				const obj = {};
				parts.forEach((p) => {
					obj[p.getAttribute("data-fmd-address-part")] = p.value.trim();
				});
				const summary = [
					obj.street,
					obj.street2,
					[obj.city, obj.state].filter(Boolean).join(", "),
					obj.zip,
					obj.country,
				]
					.filter(Boolean)
					.join(" · ");
				if (hidden) {
					hidden.value = summary;
				}
				instance.state.formData[name] = summary;
				instance.state.fieldTypes[name] = "address";
				parts.forEach((p) => {
					const partName = p.getAttribute("name");
					instance.state.formData[partName] = p.value;
					instance.state.fieldTypes[partName] = "text";
				});
				if (!isInitial) {
					instance._hasUserInput = true;
					if (instance.options.saveState) {
						instance.saveFieldValue(name, obj);
					}
					instance.removeFieldErrors(field);
				}
				instance.reRenderBindElems(name);
			};

			// Restore saved object if present
			if (saved && saved[name] && typeof saved[name] === "object") {
				parts.forEach((p) => {
					const k = p.getAttribute("data-fmd-address-part");
					if (saved[name][k] !== undefined) {
						p.value = saved[name][k];
					}
				});
			}

			parts.forEach((p) => p.addEventListener("input", () => sync(false)));
			sync(true);
		});
}

/**
 * 2. Slider fields (centered editable value pill + track)
 */
function initSliderFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="slider"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const wrap = field.querySelector(".fmd-slider-wrapper");
			const input = field.querySelector(".fmd-form-slider-input");
			const valueInput = field.querySelector(".fmd-slider-value-input");
			if (!input || !wrap) {
				return;
			}

			const update = (save, syncText = true) => {
				const min = Number(input.min || 0);
				const max = Number(input.max || 100);
				const val = Number(input.value);
				const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
				input.style.setProperty("--fmd-slider-pct", `${pct}%`);
				if (valueInput && syncText) {
					valueInput.value = String(val);
				}
				if (save) {
					commitValue(instance, name, val, "slider", field);
				} else {
					instance.state.formData[name] = val;
					instance.state.fieldTypes[name] = "slider";
					instance.reRenderBindElems(name);
				}
			};

			if (saved && saved[name] !== undefined && saved[name] !== null) {
				input.value = String(saved[name]);
			}

			input.addEventListener("input", () => update(true, true));
			if (valueInput) {
				valueInput.addEventListener("input", () => {
					const parsed = Number(valueInput.value);
					if (valueInput.value.trim() === "" || Number.isNaN(parsed)) {
						return;
					}
					const min = Number(input.min || 0);
					const max = Number(input.max || 100);
					const clamped = Math.max(min, Math.min(max, parsed));
					input.value = String(clamped);
					update(true, false);
				});
				valueInput.addEventListener("blur", () => {
					const parsed = Number(valueInput.value);
					if (valueInput.value.trim() === "" || Number.isNaN(parsed)) {
						valueInput.value = input.value;
					} else {
						const min = Number(input.min || 0);
						const max = Number(input.max || 100);
						const clamped = Math.max(min, Math.min(max, parsed));
						input.value = String(clamped);
						update(true, true);
					}
				});
			}
			update(false, true);
		});
}

/**
 * 3. Ranking fields (rank <select> dropdown + drag-and-drop + keyboard arrows)
 */
function initRankingFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="ranking"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const hidden = field.querySelector(".fmd-form-ranking-input");
			const list = field.querySelector(".fmd-ranking-list");
			if (!list) {
				return;
			}

			const syncVisualIndices = () => {
				const items = Array.from(list.querySelectorAll(".fmd-ranking-item"));
				items.forEach((li, idx) => {
					const sel = li.querySelector(".fmd-ranking-select");
					if (sel) {
						sel.value = String(idx + 1);
					}
				});
			};

			const syncOrder = (save) => {
				const items = Array.from(list.querySelectorAll(".fmd-ranking-item"));
				const values = items.map((li, idx) => {
					const sel = li.querySelector(".fmd-ranking-select");
					if (sel) {
						sel.value = String(idx + 1);
					}
					return li.getAttribute("data-fmd-rank-value");
				});
				if (hidden) {
					hidden.value = values.join(", ");
				}
				if (save) {
					commitValue(instance, name, values, "ranking", field);
				} else {
					instance.state.formData[name] = values;
					instance.state.fieldTypes[name] = "ranking";
					instance.reRenderBindElems(name);
				}
			};

			// Restore saved ranking order (only commit formData if previously saved)
			let hasSavedRanking = false;
			if (saved && Array.isArray(saved[name]) && saved[name].length > 0) {
				hasSavedRanking = true;
				const byVal = new Map();
				list.querySelectorAll(".fmd-ranking-item").forEach((li) => {
					byVal.set(li.getAttribute("data-fmd-rank-value"), li);
				});
				saved[name].forEach((val) => {
					const li = byVal.get(val);
					if (li) {
						list.appendChild(li);
					}
				});
			}

			let draggingEl = null;

			list.addEventListener("dragstart", (e) => {
				const item = e.target.closest(".fmd-ranking-item");
				if (!item) {
					return;
				}
				draggingEl = item;
				item.classList.add("fmd-is-dragging");
				if (e.dataTransfer) {
					e.dataTransfer.effectAllowed = "move";
					e.dataTransfer.setData("text/plain", item.dataset.fmdRankValue || "");
				}
			});

			list.addEventListener("dragover", (e) => {
				e.preventDefault();
				if (!draggingEl) {
					return;
				}
				const target = e.target.closest(".fmd-ranking-item");
				if (!target || target === draggingEl) {
					return;
				}
				const rect = target.getBoundingClientRect();
				const after = e.clientY > rect.top + rect.height / 2;
				if (after) {
					list.insertBefore(draggingEl, target.nextSibling);
				} else {
					list.insertBefore(draggingEl, target);
				}
			});

			list.addEventListener("dragend", () => {
				if (draggingEl) {
					draggingEl.classList.remove("fmd-is-dragging");
					draggingEl = null;
					syncOrder(true);
				}
			});

			list.addEventListener("change", (e) => {
				const sel = e.target.closest(".fmd-ranking-select");
				const item = e.target.closest(".fmd-ranking-item");
				if (!sel || !item) {
					return;
				}
				const targetIdx = Math.max(0, Number(sel.value) - 1);
				const items = Array.from(list.querySelectorAll(".fmd-ranking-item"));
				const curIdx = items.indexOf(item);
				if (curIdx === -1 || targetIdx === curIdx) {
					return;
				}
				if (targetIdx >= items.length - 1) {
					list.appendChild(item);
				} else if (targetIdx < curIdx) {
					list.insertBefore(item, items[targetIdx]);
				} else {
					list.insertBefore(item, items[targetIdx + 1]);
				}
				syncOrder(true);
			});

			list.addEventListener("keydown", (e) => {
				const item = e.target.closest(".fmd-ranking-item");
				if (!item || e.target.tagName === "SELECT") {
					return;
				}
				if (e.key === "ArrowUp") {
					e.preventDefault();
					e.stopPropagation();
					if (item.previousElementSibling) {
						list.insertBefore(item, item.previousElementSibling);
						item.focus();
						syncOrder(true);
					}
				} else if (e.key === "ArrowDown") {
					e.preventDefault();
					e.stopPropagation();
					if (item.nextElementSibling) {
						list.insertBefore(item.nextElementSibling, item);
						item.focus();
						syncOrder(true);
					}
				}
			});

			instance.state.fieldTypes[name] = "ranking";
			if (hasSavedRanking) {
				syncOrder(false);
			} else {
				syncVisualIndices();
			}
		});
}

/**
 * 4. Matrix fields
 */
function initMatrixFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="matrix"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const hidden = field.querySelector(".fmd-form-matrix-value");
			const inputs = Array.from(field.querySelectorAll(".fmd-matrix-input"));
			const rows = Array.from(field.querySelectorAll(".fmd-matrix-row"));

			const sync = (save) => {
				const result = {};
				rows.forEach((tr) => {
					const rowKey = tr.getAttribute("data-fmd-matrix-row");
					const checked = Array.from(
						tr.querySelectorAll(".fmd-matrix-input:checked"),
					).map((i) => i.value);
					const first = tr.querySelector(".fmd-matrix-input");
					const isMultiple = first && first.type === "checkbox";
					if (checked.length > 0) {
						result[rowKey] = isMultiple ? checked : checked[0];
					}
				});
				if (hidden) {
					hidden.value = JSON.stringify(result);
				}
				if (save) {
					commitValue(instance, name, result, "matrix", field);
				} else {
					instance.state.formData[name] = result;
					instance.state.fieldTypes[name] = "matrix";
					instance.reRenderBindElems(name);
				}
			};

			// Restore saved matrix values
			if (saved && saved[name] && typeof saved[name] === "object") {
				rows.forEach((tr) => {
					const rowKey = tr.getAttribute("data-fmd-matrix-row");
					const val = saved[name][rowKey];
					if (val === undefined) {
						return;
					}
					const vals = Array.isArray(val) ? val : [val];
					tr.querySelectorAll(".fmd-matrix-input").forEach((inp) => {
						if (vals.includes(inp.value)) {
							inp.checked = true;
						}
					});
				});
			}

			inputs.forEach((inp) => inp.addEventListener("change", () => sync(true)));
			sync(false);
		});
}

/**
 * 5. Signature fields (Type / Draw / Upload tabs)
 */
function initSignatureFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="signature"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const hidden = field.querySelector(".fmd-form-signature-input");
			const containerEl = field.querySelector(".fmd-signature-container");
			const box = field.querySelector(".fmd-signature-box");
			const tabs = Array.from(field.querySelectorAll(".fmd-signature-tab"));
			const typePanel = field.querySelector(".fmd-signature-panel-type");
			const drawPanel = field.querySelector(".fmd-signature-panel-draw");
			const uploadPanel = field.querySelector(".fmd-signature-panel-upload");
			const typeInput = field.querySelector(".fmd-signature-type-input");
			const canvas = field.querySelector(".fmd-signature-canvas");
			const uploadInput = field.querySelector(".fmd-signature-upload-input");
			const uploadPreview = field.querySelector(
				".fmd-signature-upload-preview",
			);
			const uploadLabel = field.querySelector(".fmd-signature-upload-label");
			const clearBtn = field.querySelector(".fmd-signature-clear-btn");

			let ctx = null;
			if (canvas && canvas.getContext) {
				try {
					ctx = canvas.getContext("2d");
				} catch {
					ctx = null;
				}
			}

			let drawing = false;
			let hasValue = false;

			const setSignatureValue = (val, save) => {
				hasValue = Boolean(val);
				if (hidden) {
					hidden.value = val || "";
				}
				if (box) {
					box.classList.toggle("fmd-has-signature", hasValue);
				}
				if (clearBtn) {
					clearBtn.classList.toggle("fmd-d-none", !hasValue);
				}
				if (save) {
					commitValue(instance, name, val || "", "signature", field);
				} else {
					instance.state.formData[name] = val || "";
					instance.state.fieldTypes[name] = "signature";
				}
			};

			const setMode = (mode) => {
				if (containerEl) {
					containerEl.setAttribute("data-fmd-sig-mode", mode);
				}
				tabs.forEach((t) => {
					const active = t.getAttribute("data-fmd-sig-tab") === mode;
					t.classList.toggle("fmd-is-active", active);
					t.setAttribute("aria-selected", active ? "true" : "false");
				});
				if (typePanel) {
					typePanel.classList.toggle("fmd-d-none", mode !== "type");
				}
				if (drawPanel) {
					drawPanel.classList.toggle("fmd-d-none", mode !== "draw");
				}
				if (uploadPanel) {
					uploadPanel.classList.toggle("fmd-d-none", mode !== "upload");
				}
			};

			tabs.forEach((tab) => {
				tab.addEventListener("click", () => {
					setMode(tab.getAttribute("data-fmd-sig-tab") || "type");
				});
			});

			// Mode 1: Type signature
			if (typeInput) {
				typeInput.addEventListener("input", () => {
					const val = typeInput.value.trim();
					setSignatureValue(val, true);
				});
			}

			// Mode 2: Draw signature
			if (canvas && ctx) {
				const getStrokeColor = () => {
					const root = instance.container.querySelector(".fmd-root");
					const cs = root ? getComputedStyle(root) : null;
					return cs && cs.color ? cs.color : "#000000";
				};

				const getDpr = () =>
					Math.min(
						typeof window !== "undefined" && window.devicePixelRatio
							? window.devicePixelRatio
							: 1,
						2,
					);

				const ensureCanvasHiDpi = () => {
					const rect = canvas.getBoundingClientRect();
					if (!rect || rect.width <= 0 || rect.height <= 0) {
						return;
					}
					const dpr = getDpr();
					const targetW = Math.round(rect.width * dpr);
					const targetH = Math.round(rect.height * dpr);
					if (
						!hasValue &&
						(canvas.width !== targetW || canvas.height !== targetH)
					) {
						canvas.width = targetW;
						canvas.height = targetH;
					}
				};

				const configureCtx = () => {
					const dpr = getDpr();
					ctx.lineWidth = 2.4 * dpr;
					ctx.lineCap = "round";
					ctx.lineJoin = "round";
					ctx.strokeStyle = getStrokeColor();
				};

				const getPos = (e) => {
					const rect = canvas.getBoundingClientRect();
					const scaleX = canvas.width / (rect.width || canvas.width);
					const scaleY = canvas.height / (rect.height || canvas.height);
					return {
						x: (e.clientX - rect.left) * scaleX,
						y: (e.clientY - rect.top) * scaleY,
					};
				};

				const start = (e) => {
					if (containerEl && containerEl.classList.contains("fmd-disabled")) {
						return;
					}
					e.preventDefault();
					ensureCanvasHiDpi();
					drawing = true;
					if (box) {
						box.classList.add("fmd-has-signature");
					}
					configureCtx();
					const pt = getPos(e);
					ctx.beginPath();
					ctx.moveTo(pt.x, pt.y);
					if (canvas.setPointerCapture && e.pointerId !== undefined) {
						try {
							canvas.setPointerCapture(e.pointerId);
						} catch {
							// Ignore
						}
					}
				};

				const move = (e) => {
					if (!drawing) {
						return;
					}
					e.preventDefault();
					const pt = getPos(e);
					ctx.lineTo(pt.x, pt.y);
					ctx.stroke();
				};

				const end = () => {
					if (!drawing) {
						return;
					}
					drawing = false;
					ctx.closePath();
					const dataUrl = canvas.toDataURL("image/png");
					setSignatureValue(dataUrl, true);
				};

				canvas.addEventListener("pointerdown", start);
				canvas.addEventListener("pointermove", move);
				canvas.addEventListener("pointerup", end);
				canvas.addEventListener("pointercancel", end);
			}

			// Mode 3: Upload signature image (validate image/* and <= 5 MB)
			if (uploadInput) {
				uploadInput.addEventListener("change", () => {
					const file = uploadInput.files && uploadInput.files[0];
					if (!file) {
						return;
					}
					const errorId = `${instance.getIdPrefix()}id_${name}-error`;
					if (!file.type || !file.type.startsWith("image/")) {
						uploadInput.value = "";
						instance.addFieldError(
							field,
							errorId,
							"Please upload an image file (PNG, JPG, SVG, or WebP)",
						);
						return;
					}
					if (file.size > 5 * 1024 * 1024) {
						uploadInput.value = "";
						instance.addFieldError(
							field,
							errorId,
							"Signature image must be 5 MB or smaller",
						);
						return;
					}
					const reader = new FileReader();
					reader.onload = () => {
						const dataUrl = String(reader.result || "");
						if (!dataUrl.startsWith("data:image/")) {
							return;
						}
						if (uploadPreview) {
							uploadPreview.src = dataUrl;
							uploadPreview.classList.remove("fmd-d-none");
						}
						if (uploadLabel) {
							uploadLabel.classList.add("fmd-d-none");
						}
						setSignatureValue(dataUrl, true);
					};
					reader.readAsDataURL(file);
				});
			}

			if (clearBtn) {
				clearBtn.addEventListener("click", () => {
					if (ctx && canvas) {
						ctx.clearRect(0, 0, canvas.width, canvas.height);
					}
					if (typeInput) {
						typeInput.value = "";
					}
					if (uploadInput) {
						uploadInput.value = "";
					}
					if (uploadPreview) {
						uploadPreview.removeAttribute("src");
						uploadPreview.classList.add("fmd-d-none");
					}
					if (uploadLabel) {
						uploadLabel.classList.remove("fmd-d-none");
					}
					setSignatureValue("", true);
				});
			}

			// Restore saved signature (data URL or typed text)
			if (saved && typeof saved[name] === "string" && saved[name]) {
				if (saved[name].startsWith("data:image/")) {
					setMode("draw");
					if (ctx && canvas) {
						const img = new Image();
						img.onload = () => {
							ctx.clearRect(0, 0, canvas.width, canvas.height);
							ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
						};
						img.src = saved[name];
					}
					setSignatureValue(saved[name], false);
				} else {
					setMode("type");
					if (typeInput) {
						typeInput.value = saved[name];
					}
					setSignatureValue(saved[name], false);
				}
			}

			if (!hasValue) {
				instance.state.formData[name] = instance.state.formData[name] || "";
				instance.state.fieldTypes[name] = "signature";
			}
		});
}

/**
 * 6 & 7. Video & Audio Answer fields (MediaRecorder + waveform + upload fallback)
 */
function initMediaFields(instance) {
	if (!instance._mediaBlobs) {
		instance._mediaBlobs = {};
	}
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="media"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";

			const name = field.getAttribute("data-fmd-name");
			const mode = field.getAttribute("data-fmd-media-mode") || "video";
			const recorderBox = field.querySelector(".fmd-media-recorder");
			const triggerBtn = field.querySelector(".fmd-media-trigger-btn");
			const panel = field.querySelector(".fmd-media-panel");
			const cancelBtn = field.querySelector(".fmd-media-cancel-btn");
			const maxDuration = Number(
				recorderBox ? recorderBox.getAttribute("data-fmd-max-duration") : 120,
			);
			const liveVideo = field.querySelector(".fmd-media-live");
			const waveform = field.querySelector(".fmd-audio-waveform");
			const playback = field.querySelector(".fmd-media-playback");
			const idle = field.querySelector(".fmd-media-idle");
			const timerWrap = field.querySelector(".fmd-media-timer");
			const timerText = field.querySelector(".fmd-media-timer-text");
			const startBtn = field.querySelector(".fmd-media-start-btn");
			const stopBtn = field.querySelector(".fmd-media-stop-btn");
			const retakeBtn = field.querySelector(".fmd-media-retake-btn");
			const fileInput = field.querySelector(".fmd-media-file-input");
			const statusEl = field.querySelector(".fmd-media-status");

			if (triggerBtn && panel) {
				triggerBtn.addEventListener("click", () => {
					triggerBtn.classList.add("fmd-d-none");
					panel.classList.remove("fmd-d-none");
				});
			}

			let stream = null;
			let mediaRecorder = null;
			let chunks = [];
			let timerId = null;
			let elapsed = 0;
			let rafId = null;
			let audioCtx = null;
			let cancelled = false;
			let isStarting = false;
			let currentObjectUrl = null;

			const revokeCurrentUrl = () => {
				if (currentObjectUrl) {
					try {
						URL.revokeObjectURL(currentObjectUrl);
					} catch {
						// Ignore
					}
					currentObjectUrl = null;
				}
			};

			const fmt = (s) => {
				const m = String(Math.floor(s / 60)).padStart(2, "0");
				const sec = String(s % 60).padStart(2, "0");
				return `${m}:${sec}`;
			};

			const stopStreams = (discardRecording) => {
				if (discardRecording) {
					cancelled = true;
				}
				if (mediaRecorder && mediaRecorder.state === "recording") {
					try {
						mediaRecorder.stop();
					} catch {
						// Ignore
					}
				}
				if (timerId) {
					clearInterval(timerId);
					timerId = null;
				}
				if (rafId) {
					cancelAnimationFrame(rafId);
					rafId = null;
				}
				if (audioCtx) {
					try {
						audioCtx.close();
					} catch {
						// Ignore
					}
					audioCtx = null;
				}
				if (stream) {
					stream.getTracks().forEach((t) => t.stop());
					stream = null;
				}
				if (liveVideo) {
					liveVideo.srcObject = null;
				}
			};

			if (!instance._mediaStoppers) {
				instance._mediaStoppers = [];
			}
			instance._mediaStoppers.push(() => {
				stopStreams(true);
				revokeCurrentUrl();
			});

			const showRecordedBlob = (blob, filename) => {
				revokeCurrentUrl();
				const url = URL.createObjectURL(blob);
				currentObjectUrl = url;
				instance._mediaBlobs[name] = { blob, filename };
				if (idle) {
					idle.classList.add("fmd-d-none");
				}
				if (liveVideo) {
					liveVideo.classList.add("fmd-d-none");
				}
				if (waveform) {
					waveform.classList.add("fmd-d-none");
				}
				if (timerWrap) {
					timerWrap.classList.add("fmd-d-none");
				}
				if (playback) {
					playback.src = url;
					playback.classList.remove("fmd-d-none");
				}
				if (startBtn) {
					startBtn.classList.add("fmd-d-none");
				}
				if (stopBtn) {
					stopBtn.classList.add("fmd-d-none");
				}
				if (retakeBtn) {
					retakeBtn.classList.remove("fmd-d-none");
				}
				if (statusEl) {
					statusEl.textContent = `Attached: ${filename} (${Math.max(1, Math.round(blob.size / 1024))} KB)`;
				}
				commitValue(instance, name, filename, "media", field);
			};

			const startWaveform = (mediaStream) => {
				if (!waveform || !waveform.getContext) {
					return;
				}
				const AudioCtx = window.AudioContext || window.webkitAudioContext;
				if (!AudioCtx) {
					return;
				}
				audioCtx = new AudioCtx();
				if (
					audioCtx.state === "suspended" &&
					typeof audioCtx.resume === "function"
				) {
					audioCtx.resume().catch(() => {});
				}
				const analyser = audioCtx.createAnalyser();
				analyser.fftSize = 64;
				const src = audioCtx.createMediaStreamSource(mediaStream);
				src.connect(analyser);
				const data = new Uint8Array(analyser.frequencyBinCount);
				const ctx = waveform.getContext("2d");

				const draw = () => {
					rafId = requestAnimationFrame(draw);
					analyser.getByteFrequencyData(data);
					ctx.clearRect(0, 0, waveform.width, waveform.height);
					const barW = waveform.width / data.length;
					ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
					for (let i = 0; i < data.length; i++) {
						const h = Math.max(4, (data[i] / 255) * (waveform.height - 16));
						const y = (waveform.height - h) / 2;
						ctx.fillRect(i * barW + 3, y, Math.max(2, barW - 6), h);
					}
				};
				draw();
			};

			if (startBtn) {
				startBtn.addEventListener("click", async () => {
					if (isStarting) {
						return;
					}
					if (
						!navigator.mediaDevices ||
						!navigator.mediaDevices.getUserMedia ||
						typeof window.MediaRecorder === "undefined"
					) {
						if (statusEl) {
							statusEl.textContent =
								"Browser recording unavailable here — use the upload button instead.";
						}
						return;
					}
					isStarting = true;
					cancelled = false;
					startBtn.disabled = true;
					try {
						if (statusEl) {
							statusEl.textContent = "";
						}
						stream = await navigator.mediaDevices.getUserMedia(
							mode === "video" ? { video: true, audio: true } : { audio: true },
						);
						if (cancelled) {
							stopStreams(true);
							return;
						}
						chunks = [];
						const mimeCandidates =
							mode === "video"
								? [
										"video/webm;codecs=vp9,opus",
										"video/webm;codecs=vp8,opus",
										"video/webm",
										"video/mp4;codecs=h264,aac",
										"video/mp4",
									]
								: [
										"audio/webm;codecs=opus",
										"audio/webm",
										"audio/mp4",
										"audio/ogg;codecs=opus",
									];
						let preferredMime = "";
						if (typeof window.MediaRecorder.isTypeSupported === "function") {
							for (const candidate of mimeCandidates) {
								try {
									if (window.MediaRecorder.isTypeSupported(candidate)) {
										preferredMime = candidate;
										break;
									}
								} catch {
									// Ignore unsupported check errors
								}
							}
						}
						mediaRecorder = preferredMime
							? new window.MediaRecorder(stream, { mimeType: preferredMime })
							: new window.MediaRecorder(stream);
						mediaRecorder.ondataavailable = (ev) => {
							if (ev.data && ev.data.size > 0) {
								chunks.push(ev.data);
							}
						};
						mediaRecorder.onstop = () => {
							if (cancelled) {
								stopStreams(false);
								return;
							}
							const mime =
								mediaRecorder.mimeType ||
								preferredMime ||
								(mode === "video" ? "video/mp4" : "audio/mp4");
							const ext = mime.includes("mp4")
								? "mp4"
								: mime.includes("ogg")
									? "ogg"
									: "webm";
							const blob = new Blob(chunks, { type: mime });
							stopStreams(false);
							showRecordedBlob(blob, `${name}-recording.${ext}`);
						};

						if (idle) {
							idle.classList.add("fmd-d-none");
						}
						if (playback) {
							playback.classList.add("fmd-d-none");
						}
						if (mode === "video" && liveVideo) {
							liveVideo.muted = true;
							liveVideo.playsInline = true;
							liveVideo.setAttribute("playsinline", "");
							liveVideo.srcObject = stream;
							liveVideo.classList.remove("fmd-d-none");
							if (typeof liveVideo.play === "function") {
								liveVideo.play().catch(() => {});
							}
						} else if (mode === "audio" && waveform) {
							waveform.classList.remove("fmd-d-none");
							startWaveform(stream);
						}

						elapsed = 0;
						if (timerText) {
							timerText.textContent = `${fmt(0)} / ${fmt(maxDuration)}`;
						}
						if (timerWrap) {
							timerWrap.classList.remove("fmd-d-none");
						}
						startBtn.classList.add("fmd-d-none");
						if (retakeBtn) {
							retakeBtn.classList.add("fmd-d-none");
						}
						if (stopBtn) {
							stopBtn.classList.remove("fmd-d-none");
						}

						mediaRecorder.start();
						timerId = setInterval(() => {
							elapsed += 1;
							if (timerText) {
								timerText.textContent = `${fmt(elapsed)} / ${fmt(maxDuration)}`;
							}
							if (
								elapsed >= maxDuration &&
								mediaRecorder.state === "recording"
							) {
								mediaRecorder.stop();
							}
						}, 1000);
					} catch {
						stopStreams(true);
						if (statusEl) {
							statusEl.textContent =
								"Camera/microphone permission denied or unavailable. You can upload a file instead.";
						}
					} finally {
						isStarting = false;
						startBtn.disabled = false;
					}
				});
			}

			if (stopBtn) {
				stopBtn.addEventListener("click", () => {
					if (mediaRecorder && mediaRecorder.state === "recording") {
						mediaRecorder.stop();
					}
				});
			}

			if (retakeBtn) {
				retakeBtn.addEventListener("click", () => {
					stopStreams(true);
					revokeCurrentUrl();
					delete instance._mediaBlobs[name];
					if (fileInput) {
						fileInput.value = "";
					}
					if (playback) {
						playback.removeAttribute("src");
						playback.classList.add("fmd-d-none");
					}
					if (idle) {
						idle.classList.remove("fmd-d-none");
					}
					if (startBtn) {
						startBtn.classList.remove("fmd-d-none");
					}
					retakeBtn.classList.add("fmd-d-none");
					if (statusEl) {
						statusEl.textContent = "";
					}
					commitValue(instance, name, "", "media", field);
				});
			}

			if (cancelBtn && triggerBtn && panel) {
				cancelBtn.addEventListener("click", () => {
					stopStreams(true);
					if (stopBtn) {
						stopBtn.classList.add("fmd-d-none");
					}
					if (timerWrap) {
						timerWrap.classList.add("fmd-d-none");
					}
					if (liveVideo) {
						liveVideo.classList.add("fmd-d-none");
					}
					if (waveform) {
						waveform.classList.add("fmd-d-none");
					}
					if (startBtn) {
						startBtn.classList.remove("fmd-d-none");
					}
					if (!instance._mediaBlobs[name]) {
						if (idle) {
							idle.classList.remove("fmd-d-none");
						}
						panel.classList.add("fmd-d-none");
						triggerBtn.classList.remove("fmd-d-none");
					}
				});
			}

			if (fileInput) {
				fileInput.addEventListener("change", () => {
					const file = fileInput.files && fileInput.files[0];
					if (!file) {
						return;
					}
					const expectedPrefix = mode === "video" ? "video/" : "audio/";
					if (file.type && !file.type.startsWith(expectedPrefix)) {
						fileInput.value = "";
						if (statusEl) {
							statusEl.textContent = `Please choose a ${mode} file.`;
						}
						return;
					}
					if (file.size > 50 * 1024 * 1024) {
						fileInput.value = "";
						if (statusEl) {
							statusEl.textContent = "File must be 50 MB or smaller.";
						}
						return;
					}
					stopStreams(true);
					if (triggerBtn && panel) {
						triggerBtn.classList.add("fmd-d-none");
						panel.classList.remove("fmd-d-none");
					}
					showRecordedBlob(file, file.name);
				});
			}
		});
}

/**
 * 8. Payment fields
 */
function initPaymentFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="payment"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const hidden = field.querySelector(".fmd-form-payment-input");
			const card = field.querySelector(".fmd-payment-card");
			const confirmBtn = field.querySelector(".fmd-payment-confirm-btn");
			const receipt = field.querySelector(".fmd-payment-receipt");
			if (!card) {
				return;
			}

			const currency = card.getAttribute("data-fmd-currency") || "USD";
			const sym = card.getAttribute("data-fmd-currency-symbol") || "$";
			const provider = card.getAttribute("data-fmd-provider") || "stripe";
			const paymentOpts = (instance.options && instance.options.payment) || {};
			const stripeKey =
				card.getAttribute("data-fmd-stripe-key") ||
				paymentOpts.stripePublishableKey ||
				"";
			const intentUrl =
				card.getAttribute("data-fmd-intent-url") ||
				paymentOpts.createIntentUrl ||
				"";
			const stripeMount = card.querySelector(".fmd-payment-stripe-mount");
			const errEl = card.querySelector(".fmd-payment-error");

			const showError = (msg) => {
				if (!errEl) {
					return;
				}
				if (msg) {
					errEl.textContent = msg;
					errEl.classList.remove("fmd-d-none");
				} else {
					errEl.textContent = "";
					errEl.classList.add("fmd-d-none");
				}
			};

			let stripeClient = null;
			let stripeCardEl = null;

			const markPaid = (refId, save) => {
				showError("");
				const liveAmount = card.getAttribute("data-fmd-amount") || "0.00";
				const summary = `${provider.toUpperCase()} · ${currency} ${liveAmount} · Ref ${refId}`;
				if (hidden) {
					hidden.value = summary;
				}
				card.classList.add("fmd-payment-completed");
				if (receipt) {
					receipt.textContent = `✓ Payment confirmed (${summary})`;
					receipt.classList.remove("fmd-d-none");
				}
				if (confirmBtn) {
					confirmBtn.textContent = "Payment confirmed ✓";
					confirmBtn.disabled = true;
				}
				if (save) {
					commitValue(instance, name, summary, "payment", field);
				} else {
					instance.state.formData[name] = summary;
					instance.state.fieldTypes[name] = "payment";
				}
			};

			// Mount live Stripe Elements when stripeKey is configured (fail closed — never fall back to test mode)
			let stripeReady = false;
			if (stripeKey && stripeMount) {
				stripeMount.classList.remove("fmd-d-none");
				if (confirmBtn && !card.getAttribute("data-fmd-checkout-url")) {
					const amt = card.getAttribute("data-fmd-amount") || "0.00";
					confirmBtn.textContent = `Pay ${sym}${amt}`;
					confirmBtn.disabled = true;
				}
				loadExternalScriptOnce("fmd-stripe-js", "https://js.stripe.com/v3/")
					.then(() => {
						if (
							typeof window.Stripe === "function" &&
							stripeMount.isConnected
						) {
							stripeClient = window.Stripe(stripeKey);
							const elements = stripeClient.elements();
							stripeCardEl = elements.create("card", {
								hidePostalCode: Boolean(paymentOpts.hidePostalCode),
							});
							stripeCardEl.mount(stripeMount);
							stripeCardEl.on("change", (ev) => {
								showError(ev.error ? ev.error.message : "");
							});
							stripeReady = true;
							if (
								confirmBtn &&
								!card.classList.contains("fmd-payment-completed")
							) {
								confirmBtn.disabled = false;
							}
						} else {
							showError("Stripe.js failed to initialize.");
						}
					})
					.catch(() => {
						showError(
							"Could not load Stripe.js. Please disable blockers or try again.",
						);
					});
			}

			if (confirmBtn) {
				confirmBtn.addEventListener("click", async () => {
					showError("");
					const liveAmount = card.getAttribute("data-fmd-amount") || "0.00";

					// Custom async handler
					if (typeof paymentOpts.onConfirm === "function") {
						confirmBtn.disabled = true;
						try {
							const res = await paymentOpts.onConfirm({
								amount: Number(liveAmount),
								currency,
								provider,
								fieldName: name,
								stripe: stripeClient,
								cardElement: stripeCardEl,
								formData: { ...instance.state.formData },
							});
							if (res && res.error) {
								confirmBtn.disabled = false;
								showError(String(res.error));
								return;
							}
							const ref =
								(res && (res.refId || res.paymentIntentId || res.id)) ||
								`PAY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
							markPaid(ref, true);
						} catch (err) {
							confirmBtn.disabled = false;
							showError(
								(err && err.message) || "Payment failed. Please try again.",
							);
						}
						return;
					}

					// When stripeKey is configured, always fail closed (never fall through to test mode)
					if (stripeKey) {
						if (!intentUrl) {
							showError(
								"Payment endpoint not configured (missing intentUrl or payment.onConfirm).",
							);
							return;
						}
						if (!stripeReady || !stripeClient || !stripeCardEl) {
							showError("Payment form is still loading. Please wait a moment.");
							return;
						}
						confirmBtn.disabled = true;
						try {
							const intentRes = await fetch(intentUrl, {
								method: "POST",
								headers: {
									"Content-Type": "application/json",
									...(instance.options.postHeaders || {}),
								},
								body: JSON.stringify({
									amount: Number(liveAmount),
									currency,
									field: name,
								}),
							});
							if (!intentRes.ok) {
								throw new Error("Could not initialize payment intent.");
							}
							const intentData = await intentRes.json();
							const clientSecret =
								intentData.clientSecret || intentData.client_secret;
							if (!clientSecret) {
								throw new Error("Missing clientSecret from payment endpoint.");
							}
							const result = await stripeClient.confirmCardPayment(
								clientSecret,
								{ payment_method: { card: stripeCardEl } },
							);
							if (result.error) {
								throw new Error(result.error.message || "Card payment failed.");
							}
							const piId =
								(result.paymentIntent && result.paymentIntent.id) ||
								"STRIPE-OK";
							markPaid(piId, true);
						} catch (err) {
							confirmBtn.disabled = false;
							showError(
								(err && err.message) || "Payment failed. Please try again.",
							);
						}
						return;
					}

					// Default test-mode / external checkout confirmation (only when no stripeKey is set)
					const ref = `PAY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
					markPaid(ref, true);
				});
			}

			if (saved && typeof saved[name] === "string" && saved[name]) {
				const match = saved[name].match(/Ref\s+(\S+)/);
				markPaid(match ? match[1] : "CONFIRMED", false);
			}
		});
}

/**
 * 9. Scheduling fields (native date + time-slot picker or external embed)
 */
function initSchedulingFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="scheduling"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const hidden = field.querySelector(".fmd-form-scheduling-input");

			// Embed mode (Calendly / Cal.com / external iframe with verified postMessage auto-detection)
			const embedConfirm = field.querySelector(".fmd-schedule-embed-confirm");
			if (embedConfirm) {
				const iframe = field.querySelector(".fmd-schedule-iframe");
				const fallbackLink = field.querySelector(
					".fmd-schedule-embed-footer a[href]",
				);
				let url =
					(iframe && iframe.getAttribute("src")) ||
					(fallbackLink && fallbackLink.getAttribute("href")) ||
					"";

				// Calendly requires embed_domain & embed_type params to emit postMessage events
				if (iframe && /^https:\/\/calendly\.com\//i.test(url)) {
					try {
						const parsedUrl = new URL(url);
						if (!parsedUrl.searchParams.has("embed_domain")) {
							parsedUrl.searchParams.set(
								"embed_domain",
								window.location.hostname || "localhost",
							);
						}
						if (!parsedUrl.searchParams.has("embed_type")) {
							parsedUrl.searchParams.set("embed_type", "Inline");
						}
						url = parsedUrl.toString();
						iframe.setAttribute("src", url);
					} catch {
						// Keep original URL
					}
				}

				const TRUSTED_BOOKING_ORIGINS = new Set([
					"https://calendly.com",
					"https://cal.com",
					"https://app.cal.com",
				]);

				embedConfirm.addEventListener("change", () => {
					const val = embedConfirm.checked ? `Booked via ${url}` : "";
					if (hidden) {
						hidden.value = val;
					}
					commitValue(instance, name, val, "scheduling", field);
				});

				// Auto-detect Calendly & Cal.com iframe booking postMessage events (origin + source checked)
				const onBookingMsg = (ev) => {
					if (!ev || !iframe || !iframe.contentWindow) {
						return;
					}
					if (ev.source !== iframe.contentWindow) {
						return;
					}
					if (ev.origin && !TRUSTED_BOOKING_ORIGINS.has(ev.origin)) {
						return;
					}
					const data = ev.data;
					if (!data || typeof data !== "object") {
						return;
					}
					let bookedLabel = "";
					if (data.event === "calendly.event_scheduled") {
						const uri =
							(data.payload && data.payload.event && data.payload.event.uri) ||
							"";
						bookedLabel = uri
							? `Booked via Calendly (${uri})`
							: `Booked via Calendly (${url})`;
					} else if (
						data.type === "CAL:bookingSuccessful" ||
						(data.originator === "CAL" && data.action === "bookingSuccessful")
					) {
						const start =
							(data.data && (data.data.date || data.data.startTime)) || "";
						bookedLabel = start
							? `Booked via Cal.com (${start})`
							: `Booked via Cal.com (${url})`;
					}
					if (bookedLabel) {
						embedConfirm.checked = true;
						if (hidden) {
							hidden.value = bookedLabel;
						}
						commitValue(instance, name, bookedLabel, "scheduling", field);
					}
				};
				window.addEventListener("message", onBookingMsg);
				if (typeof instance.registerCleanup === "function") {
					instance.registerCleanup(() =>
						window.removeEventListener("message", onBookingMsg),
					);
				}
				return;
			}

			// Built-in picker mode (supports live availability/booking endpoint or generated slots)
			const picker = field.querySelector(".fmd-schedule-picker");
			if (!picker) {
				return;
			}
			const datesEl = picker.querySelector(".fmd-schedule-dates");
			const timesEl = picker.querySelector(".fmd-schedule-times");
			const tzEl = picker.querySelector(".fmd-schedule-tz");
			const selectedEl = picker.querySelector(".fmd-schedule-selected");
			const schedOpts = (instance.options && instance.options.scheduling) || {};
			const slotsUrl =
				picker.getAttribute("data-fmd-slots-url") || schedOpts.slotsUrl || "";
			const bookUrl =
				picker.getAttribute("data-fmd-book-url") || schedOpts.bookUrl || "";
			const hasLiveBooking = Boolean(
				bookUrl || typeof schedOpts.bookSlot === "function",
			);
			const durationMin =
				Number(picker.getAttribute("data-fmd-duration")) || 30;

			const tz =
				(Intl &&
					Intl.DateTimeFormat &&
					Intl.DateTimeFormat().resolvedOptions().timeZone) ||
				"Local time";
			if (tzEl) {
				tzEl.textContent = tz;
			}

			const defaultSlots = (picker.getAttribute("data-fmd-slots") || "")
				.split(",")
				.map((s) => s.trim())
				.filter(Boolean);

			// Generate fallback next 7 weekdays
			const buildDefaultDateItems = () => {
				const list = [];
				const cursor = new Date();
				cursor.setDate(cursor.getDate() + 1);
				while (list.length < 7) {
					const dow = cursor.getDay();
					if (dow !== 0 && dow !== 6) {
						const d = new Date(cursor.getTime());
						list.push({
							iso: formatLocalIsoDate(d),
							label: d.toLocaleDateString(undefined, {
								weekday: "short",
								month: "short",
								day: "numeric",
							}),
							slots: defaultSlots,
						});
					}
					cursor.setDate(cursor.getDate() + 1);
				}
				return list;
			};

			let dateItems = buildDefaultDateItems();
			let chosenDate = dateItems[0] ? dateItems[0].iso : "";
			let chosenTime = "";
			let bookingSeq = 0;

			// Explicit confirm button for live booking endpoints so clicking slots doesn't create duplicate bookings
			let confirmBookBtn = null;
			if (hasLiveBooking) {
				confirmBookBtn = document.createElement("button");
				confirmBookBtn.type = "button";
				confirmBookBtn.className =
					"fmd-btn fmd-btn-accent fmd-schedule-confirm-btn fmd-d-none";
				confirmBookBtn.textContent = "Confirm booking";
				picker.appendChild(confirmBookBtn);
			}

			const setCommittedSlot = (val, save) => {
				if (hidden) {
					hidden.value = val;
				}
				if (selectedEl) {
					if (val) {
						selectedEl.textContent = `✓ Selected: ${val}`;
						selectedEl.classList.remove("fmd-d-none");
					} else {
						selectedEl.textContent = "";
						selectedEl.classList.add("fmd-d-none");
					}
				}
				if (save) {
					commitValue(instance, name, val, "scheduling", field);
				} else {
					instance.state.formData[name] = val;
					instance.state.fieldTypes[name] = "scheduling";
				}
			};

			let isBookingInFlight = false;
			const setPickerDisabled = (disabled) => {
				field
					.querySelectorAll(".fmd-schedule-date-btn, .fmd-schedule-slot-btn")
					.forEach((b) => {
						b.disabled = disabled;
					});
			};

			const executeLiveBooking = async () => {
				if (
					!chosenDate ||
					!chosenTime ||
					!hasLiveBooking ||
					isBookingInFlight
				) {
					return;
				}
				const reqId = ++bookingSeq;
				const bookDate = chosenDate;
				const bookTime = chosenTime;
				isBookingInFlight = true;
				setPickerDisabled(true);
				if (confirmBookBtn) {
					confirmBookBtn.disabled = true;
					confirmBookBtn.textContent = "Booking…";
				}
				try {
					let bookingRes = null;
					if (typeof schedOpts.bookSlot === "function") {
						bookingRes = await schedOpts.bookSlot({
							date: bookDate,
							time: bookTime,
							timezone: tz,
							duration: durationMin,
							fieldName: name,
						});
					} else if (bookUrl) {
						const resp = await fetch(bookUrl, {
							method: "POST",
							headers: {
								"Content-Type": "application/json",
								...(instance.options.postHeaders || {}),
							},
							body: JSON.stringify({
								date: bookDate,
								time: bookTime,
								timezone: tz,
								duration: durationMin,
								field: name,
							}),
						});
						if (!resp.ok) {
							throw new Error(`Booking failed (${resp.status})`);
						}
						bookingRes = await resp.json().catch(() => ({}));
					}
					if (reqId !== bookingSeq) {
						return;
					}
					if (bookingRes && bookingRes.error) {
						throw new Error(String(bookingRes.error));
					}
					let val = `${bookDate} · ${bookTime} (${tz})`;
					if (bookingRes && bookingRes.bookingId) {
						val = `${val} · Ref ${bookingRes.bookingId}`;
					}
					setCommittedSlot(val, true);
					if (confirmBookBtn) {
						confirmBookBtn.textContent = "Booked ✓";
						confirmBookBtn.disabled = true;
					}
				} catch (err) {
					if (reqId !== bookingSeq) {
						return;
					}
					if (confirmBookBtn) {
						confirmBookBtn.disabled = false;
						confirmBookBtn.textContent = "Confirm booking";
					}
					instance.addFieldError(
						field,
						`${instance.getIdPrefix()}id_${name}-error`,
						(err && err.message) ||
							"Could not book that slot. Please try another.",
					);
				} finally {
					if (reqId === bookingSeq) {
						isBookingInFlight = false;
						setPickerDisabled(false);
					}
				}
			};

			if (confirmBookBtn) {
				confirmBookBtn.addEventListener("click", executeLiveBooking);
			}

			const updateSelection = (save) => {
				if (isBookingInFlight) {
					return;
				}
				if (!chosenDate || !chosenTime) {
					if (confirmBookBtn) {
						confirmBookBtn.classList.add("fmd-d-none");
					}
					return;
				}
				const val = `${chosenDate} · ${chosenTime} (${tz})`;
				if (hasLiveBooking && save) {
					// Stage selection and require explicit confirmation so browsing slots never double-books
					instance.removeFieldErrors(field);
					if (selectedEl) {
						selectedEl.textContent = `Selected: ${val} (click Confirm booking to reserve)`;
						selectedEl.classList.remove("fmd-d-none");
					}
					if (confirmBookBtn) {
						confirmBookBtn.disabled = false;
						confirmBookBtn.textContent = "Confirm booking";
						confirmBookBtn.classList.remove("fmd-d-none");
					}
					return;
				}
				setCommittedSlot(val, save);
			};

			const renderTimes = () => {
				timesEl.innerHTML = "";
				const currentDay = dateItems.find((d) => d.iso === chosenDate);
				const daySlots =
					currentDay && Array.isArray(currentDay.slots) ? currentDay.slots : [];
				if (daySlots.length === 0) {
					const empty = document.createElement("div");
					empty.className = "fmd-schedule-empty";
					empty.textContent = "No available time slots for this date.";
					timesEl.appendChild(empty);
					return;
				}
				daySlots.forEach((slot) => {
					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = "fmd-schedule-slot-btn";
					if (slot === chosenTime) {
						btn.classList.add("fmd-is-selected");
					}
					btn.textContent = slot;
					btn.addEventListener("click", () => {
						chosenTime = slot;
						timesEl
							.querySelectorAll(".fmd-schedule-slot-btn")
							.forEach((b) => b.classList.toggle("fmd-is-selected", b === btn));
						updateSelection(true);
					});
					timesEl.appendChild(btn);
				});
			};

			const renderDates = () => {
				datesEl.innerHTML = "";
				if (dateItems.length === 0) {
					const empty = document.createElement("div");
					empty.className = "fmd-schedule-empty";
					empty.textContent = "No available dates right now.";
					datesEl.appendChild(empty);
					return;
				}
				dateItems.forEach((item, idx) => {
					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = "fmd-schedule-date-btn";
					btn.setAttribute("data-fmd-date-iso", item.iso);
					if (item.iso === chosenDate || (!chosenDate && idx === 0)) {
						btn.classList.add("fmd-is-selected");
					}
					btn.textContent = item.label;
					btn.addEventListener("click", () => {
						chosenDate = item.iso;
						datesEl
							.querySelectorAll(".fmd-schedule-date-btn")
							.forEach((b) => b.classList.toggle("fmd-is-selected", b === btn));
						// Clear time selection if the new date doesn't offer that slot
						const allowed = Array.isArray(item.slots) ? item.slots : [];
						if (chosenTime && !allowed.includes(chosenTime)) {
							chosenTime = "";
							setCommittedSlot("", true);
							if (confirmBookBtn) {
								confirmBookBtn.classList.add("fmd-d-none");
							}
						}
						renderTimes();
						if (chosenTime) {
							updateSelection(true);
						}
					});
					datesEl.appendChild(btn);
				});
			};

			// Restore saved slot if present
			if (saved && typeof saved[name] === "string" && saved[name]) {
				const parts = saved[name].split("·");
				if (parts.length >= 2) {
					chosenDate = parts[0].trim();
					chosenTime = parts[1].replace(/\(.+\)/, "").trim();
					updateSelection(false);
				}
			}

			renderDates();
			renderTimes();

			// Optionally load live availability from slotsUrl or options.scheduling.fetchSlots
			if (typeof schedOpts.fetchSlots === "function" || slotsUrl) {
				Promise.resolve()
					.then(async () => {
						let payload = null;
						if (typeof schedOpts.fetchSlots === "function") {
							payload = await schedOpts.fetchSlots({
								timezone: tz,
								duration: durationMin,
								fieldName: name,
							});
						} else if (slotsUrl) {
							const sep = slotsUrl.includes("?") ? "&" : "?";
							const resp = await fetch(
								`${slotsUrl}${sep}tz=${encodeURIComponent(tz)}&duration=${durationMin}`,
								{ headers: instance.options.getHeaders || {} },
							);
							if (resp.ok) {
								payload = await resp.json();
							}
						}
						if (payload && Array.isArray(payload.dates)) {
							dateItems = payload.dates.map((d) => ({
								iso: String(d.iso || d.date || ""),
								label: String(d.label || d.iso || d.date || ""),
								slots: Array.isArray(d.slots) ? d.slots : [],
							}));
							if (dateItems.length === 0) {
								chosenDate = "";
								chosenTime = "";
							} else if (!dateItems.some((d) => d.iso === chosenDate)) {
								chosenDate = dateItems[0].iso;
								const firstSlots = dateItems[0].slots || [];
								if (chosenTime && !firstSlots.includes(chosenTime)) {
									chosenTime = "";
								}
							}
							renderDates();
							renderTimes();
						}
					})
					.catch(() => {
						// Keep fallback slots on network failure
					});
			}
		});
}

/**
 * 10. AI Follow-up ("Clarify with AI") dynamic prompt refresh on slide enter
 */
function refreshAIFollowupOnSlide(instance, slide) {
	if (!slide) {
		return;
	}
	slide
		.querySelectorAll('.fmd-form-field[data-fmd-type="ai-followup"]')
		.forEach(async (field) => {
			const sourceField = field.getAttribute("data-fmd-source-field") || "";
			const endpoint = field.getAttribute("data-fmd-ai-endpoint") || "";
			const prompt = field.getAttribute("data-fmd-ai-prompt") || "";
			const questionEl = field.querySelector(".fmd-ai-question");
			const loadingEl = field.querySelector(".fmd-ai-loading");
			if (!questionEl) {
				return;
			}

			const sourceAnswer = sourceField
				? String(instance.state.formData[sourceField] || "").trim()
				: "";
			const cacheKey = `${sourceField}::${sourceAnswer}`;
			if (field.dataset.fmdAiLastKey === cacheKey && sourceAnswer) {
				return;
			}

			if (!field.dataset.fmdAiDefaultQuestion) {
				// Preserve counter badge if present
				const clone = questionEl.cloneNode(true);
				const counter = clone.querySelector(".fmd-question-counter");
				if (counter) {
					counter.remove();
				}
				field.dataset.fmdAiDefaultQuestion = clone.textContent.trim();
			}

			if (!sourceAnswer) {
				return;
			}

			const setQuestionText = (text) => {
				const counter = questionEl.querySelector(".fmd-question-counter");
				questionEl.textContent = text;
				if (counter) {
					questionEl.prepend(counter);
				}
			};

			if (endpoint) {
				if (field._aiAbortController) {
					try {
						field._aiAbortController.abort();
					} catch {
						// Ignore
					}
				}
				const controller =
					typeof AbortController !== "undefined" ? new AbortController() : null;
				field._aiAbortController = controller;
				if (loadingEl) {
					loadingEl.classList.remove("fmd-d-none");
				}
				try {
					const fetchOpts = {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							sourceField,
							answer: sourceAnswer,
							prompt,
							defaultQuestion: field.dataset.fmdAiDefaultQuestion,
						}),
					};
					if (controller) {
						fetchOpts.signal = controller.signal;
					}
					const res = await fetch(endpoint, fetchOpts);
					if (res.ok) {
						const data = await res.json();
						if (data && data.followupQuestion) {
							setQuestionText(data.followupQuestion);
							field.dataset.fmdAiLastKey = cacheKey;
						}
					}
				} catch {
					// Keep default / local fallback question and allow retry on next visit
				} finally {
					if (field._aiAbortController === controller) {
						field._aiAbortController = null;
						if (loadingEl) {
							loadingEl.classList.add("fmd-d-none");
						}
					}
				}
			} else {
				const snippet =
					sourceAnswer.length > 60
						? `${sourceAnswer.slice(0, 57)}…`
						: sourceAnswer;
				setQuestionText(
					`You mentioned "${snippet}" — could you share a bit more detail or a concrete example?`,
				);
				field.dataset.fmdAiLastKey = cacheKey;
			}
		});
}

/**
 * 11. Google Drive Picker fields
 */
function initGoogleDriveFields(instance, saved) {
	instance.container
		.querySelectorAll('.fmd-form-field[data-fmd-type="google-drive"]')
		.forEach((field) => {
			if (field.dataset.fmdExtInit) {
				return;
			}
			field.dataset.fmdExtInit = "1";
			const name = field.getAttribute("data-fmd-name");
			const hidden = field.querySelector(".fmd-form-gdrive-input");
			const card = field.querySelector(".fmd-gdrive-card");
			const pickBtn = field.querySelector(".fmd-gdrive-pick-btn");
			const urlInput = field.querySelector(".fmd-gdrive-url-input");
			const selectedEl = field.querySelector(".fmd-gdrive-selected");
			if (!card) {
				return;
			}

			const driveOpts =
				(instance.options && instance.options.googleDrive) || {};
			const clientId =
				card.getAttribute("data-fmd-client-id") || driveOpts.clientId || "";
			const apiKey =
				card.getAttribute("data-fmd-api-key") || driveOpts.apiKey || "";
			const appId =
				card.getAttribute("data-fmd-app-id") || driveOpts.appId || "";

			const setAttached = (label, url, save) => {
				const val = url || "";
				if (hidden) {
					hidden.value = val;
				}
				if (urlInput && urlInput.value !== val) {
					urlInput.value = val;
				}
				if (selectedEl) {
					if (val) {
						selectedEl.textContent = `✓ Attached: ${label || val}`;
						selectedEl.classList.remove("fmd-d-none");
					} else {
						selectedEl.textContent = "";
						selectedEl.classList.add("fmd-d-none");
					}
				}
				if (save) {
					commitValue(instance, name, val, "google-drive", field);
				} else {
					instance.state.formData[name] = val;
					instance.state.fieldTypes[name] = "google-drive";
				}
			};

			const isValidGoogleDriveUrl = (raw) => {
				if (!raw) {
					return true;
				}
				try {
					const parsed = new URL(raw);
					if (parsed.protocol !== "https:") {
						return false;
					}
					const host = parsed.hostname.toLowerCase();
					return host === "drive.google.com" || host === "docs.google.com";
				} catch {
					return false;
				}
			};

			// Preload Google Picker scripts when credentials exist so clicking runs synchronously inside the user gesture
			if (clientId && apiKey) {
				Promise.all([
					loadExternalScriptOnce(
						"fmd-gapi-js",
						"https://apis.google.com/js/api.js",
					),
					loadExternalScriptOnce(
						"fmd-gsi-js",
						"https://accounts.google.com/gsi/client",
					),
				])
					.then(() => {
						if (window.gapi && typeof window.gapi.load === "function") {
							window.gapi.load("picker", () => {});
						}
					})
					.catch(() => {
						// Will retry on click
					});
			}

			if (urlInput) {
				urlInput.addEventListener("input", () => {
					const val = urlInput.value.trim();
					if (val && !isValidGoogleDriveUrl(val)) {
						// Always clear stale value when invalid text is entered
						if (hidden) {
							hidden.value = "";
						}
						if (selectedEl) {
							selectedEl.textContent = "";
							selectedEl.classList.add("fmd-d-none");
						}
						instance.state.formData[name] = "";
						if (instance.options.saveState) {
							instance.saveFieldValue(name, "");
						}
						instance.addFieldError(
							field,
							`${instance.getIdPrefix()}id_${name}-error`,
							"Please enter a valid https://drive.google.com or https://docs.google.com URL",
						);
						return;
					}
					setAttached(val, isSafeUrl(val) ? val : "", true);
				});
			}

			if (pickBtn) {
				pickBtn.addEventListener("click", async () => {
					if (!clientId || !apiKey) {
						if (urlInput) {
							urlInput.focus();
						}
						if (selectedEl && !urlInput.value.trim()) {
							selectedEl.textContent =
								"Paste a Google Drive or Docs link above (or configure clientId & apiKey to open the Google Picker modal).";
							selectedEl.classList.remove("fmd-d-none");
						}
						return;
					}

					const openPickerModal = () => {
						const tokenClient = window.google.accounts.oauth2.initTokenClient({
							client_id: clientId,
							scope: "https://www.googleapis.com/auth/drive.readonly",
							callback: (resp) => {
								if (!resp || !resp.access_token) {
									return;
								}
								const picker = new window.google.picker.PickerBuilder()
									.setDeveloperKey(apiKey)
									.setAppId(appId)
									.setOAuthToken(resp.access_token)
									.addView(window.google.picker.ViewId.DOCS)
									.setCallback((data) => {
										if (
											data.action === window.google.picker.Action.PICKED &&
											data.docs &&
											data.docs[0]
										) {
											setAttached(data.docs[0].name, data.docs[0].url, true);
										}
									})
									.build();
								picker.setVisible(true);
							},
						});
						tokenClient.requestAccessToken({ prompt: "" });
					};

					try {
						if (
							!window.google ||
							!window.google.picker ||
							!window.google.accounts
						) {
							await Promise.all([
								loadExternalScriptOnce(
									"fmd-gapi-js",
									"https://apis.google.com/js/api.js",
								),
								loadExternalScriptOnce(
									"fmd-gsi-js",
									"https://accounts.google.com/gsi/client",
								),
							]);
							if (window.gapi && typeof window.gapi.load === "function") {
								await new Promise((res) => window.gapi.load("picker", res));
							}
						}
						if (
							window.google &&
							window.google.picker &&
							window.google.accounts
						) {
							openPickerModal();
						} else if (urlInput) {
							urlInput.focus();
						}
					} catch {
						if (selectedEl) {
							selectedEl.textContent =
								"Could not load Google Picker. Paste a Drive link above instead.";
							selectedEl.classList.remove("fmd-d-none");
						}
					}
				});
			}

			if (
				saved &&
				typeof saved[name] === "string" &&
				saved[name] &&
				isValidGoogleDriveUrl(saved[name])
			) {
				setAttached(saved[name], saved[name], false);
			}
		});
}

/**
 * Initialize all extended field types inside the container.
 *
 * @param {Object} instance
 */
function initExtendedFields(instance) {
	const saved = getSavedFormData(instance);
	initAddressFields(instance, saved);
	initSliderFields(instance, saved);
	initRankingFields(instance, saved);
	initMatrixFields(instance, saved);
	initSignatureFields(instance, saved);
	initMediaFields(instance);
	initPaymentFields(instance, saved);
	initSchedulingFields(instance, saved);
	initGoogleDriveFields(instance, saved);
}

/**
 * Stop any active camera/microphone streams inside this form instance.
 *
 * @param {Object} instance
 */
function stopExtendedMediaStreams(instance) {
	if (instance && Array.isArray(instance._mediaStoppers)) {
		instance._mediaStoppers.forEach((fn) => {
			try {
				fn();
			} catch {
				// Ignore
			}
		});
	}
}

/**
 * Hook invoked whenever a slide becomes active.
 *
 * @param {Object} instance
 * @param {HTMLElement} slide
 */
function onExtendedSlideActive(instance, slide) {
	stopExtendedMediaStreams(instance);
	refreshAIFollowupOnSlide(instance, slide);
}

/**
 * Validate extended required fields inside a <form> slide.
 *
 * @param {Object} instance
 * @param {HTMLFormElement} form
 * @param {Array.<HTMLElement>} formFieldsWithError
 * @returns {boolean} true if all extended fields are valid
 */
function validateExtendedFields(instance, form, formFieldsWithError) {
	let valid = true;
	const addErr = (field, name, message) => {
		valid = false;
		if (!formFieldsWithError.includes(field)) {
			formFieldsWithError.push(field);
		}
		const errorId = `${instance.getIdPrefix()}id_${name}-error`;
		instance.addFieldError(field, errorId, message);
	};

	form
		.querySelectorAll(
			'.fmd-form-field[data-fmd-required][data-fmd-type="matrix"], .fmd-form-field[data-fmd-required][data-fmd-type="signature"], .fmd-form-field[data-fmd-required][data-fmd-type="media"], .fmd-form-field[data-fmd-required][data-fmd-type="payment"], .fmd-form-field[data-fmd-required][data-fmd-type="scheduling"], .fmd-form-field[data-fmd-required][data-fmd-type="google-drive"]',
		)
		.forEach((field) => {
			if (field.classList.contains("fmd-d-none")) {
				return;
			}
			const name = field.getAttribute("data-fmd-name");
			const type = field.getAttribute("data-fmd-type");

			if (type === "matrix") {
				const rows = Array.from(field.querySelectorAll(".fmd-matrix-row"));
				const allAnswered = rows.every((tr) =>
					Boolean(tr.querySelector(".fmd-matrix-input:checked")),
				);
				if (!allAnswered) {
					addErr(field, name, "Please select an option for every row");
				}
			} else if (type === "signature") {
				const hidden = field.querySelector(".fmd-form-signature-input");
				if (!hidden || !hidden.value) {
					addErr(field, name, "Please add your signature");
				}
			} else if (type === "media") {
				const hasBlob =
					instance._mediaBlobs && Boolean(instance._mediaBlobs[name]);
				if (!hasBlob) {
					addErr(field, name, "Please record or upload a response");
				}
			} else if (type === "payment") {
				const hidden = field.querySelector(".fmd-form-payment-input");
				if (!hidden || !hidden.value) {
					addErr(field, name, "Please complete payment to continue");
				}
			} else if (type === "scheduling") {
				const hidden = field.querySelector(".fmd-form-scheduling-input");
				if (!hidden || !hidden.value) {
					addErr(field, name, "Please choose a date and time slot");
				}
			} else if (type === "google-drive") {
				const hidden = field.querySelector(".fmd-form-gdrive-input");
				if (!hidden || !hidden.value) {
					addErr(field, name, "Please attach a Google Drive file or link");
				}
			}
		});

	return valid;
}

exports.initExtendedFields = initExtendedFields;
exports.onExtendedSlideActive = onExtendedSlideActive;
exports.stopExtendedMediaStreams = stopExtendedMediaStreams;
exports.validateExtendedFields = validateExtendedFields;
