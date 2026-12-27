// Modified from Forms.md (Apache-2.0) by bkhmko (2026)
"use strict";

/**
 * Given a template string, parse the data-blocks and separate them from the
 * rest of the template. The data-blocks must be provided as valid JSON inside
 * fenced code blocks with "data" as the language.
 *
 * @param {string} template
 * @returns {{template: string, data: Object}} rest of the template and data
 */
function parseDataBlocks(template) {
	const data = [];
	let dataBlockCount = 1;

	const blockedKeys = new Set(["__proto__", "constructor", "prototype"]);

	function parseDataBlock(match, content) {
		content = content.trim();
		try {
			const parsed = JSON.parse(content);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				const safeObj = {};
				for (const [k, v] of Object.entries(parsed)) {
					if (!blockedKeys.has(k)) {
						safeObj[k] = v;
					}
				}
				data.push(safeObj);
			}
		} catch {
			console.warn(
				`[DATA] Data-block #${dataBlockCount.toString()} ignored because of invalid JSON`,
			);
		}
		dataBlockCount += 1;
		return "";
	}
	template = template.replace(
		/```[ \t]*data[ \t]*\r?\n([\s\S]*?)```/gi,
		parseDataBlock,
	);
	template = template.replace(
		/~~~[ \t]*data[ \t]*\r?\n([\s\S]*?)~~~/gi,
		parseDataBlock,
	);

	return {
		template: template,
		data: data.reduce((acc, obj) => Object.assign(acc, obj), {}), // Combine
	};
}

exports.parseDataBlocks = parseDataBlocks;
