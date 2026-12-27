#!/usr/bin/env node
// Modified from Forms.md (Apache-2.0) by bkhmko (2026)

"use strict";

const { getDefaultSettings, parseSettings } = require("../src/settings-parse");
const fs = require("node:fs");
const { cwd } = require("node:process");
const { parseArgs } = require("node:util");
var nunjucks = require("nunjucks");
const path = require("node:path");

function makeSlug(str) {
	return (
		String(str || "")
			.normalize("NFKD")
			.replace(/[\u0300-\u036f]/g, "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "form"
	);
}

// Parse CLI arguments using Node's built-in parseArgs (compatible with Node 18–26+)
const { values: argv } = parseArgs({
	args: process.argv.slice(2),
	options: {
		"input": { type: "string", short: "i", default: "src" },
		"output": { type: "string", short: "o", default: "site" },
		"static-dir-name": { type: "string", short: "s", default: "static" },
		"help": { type: "boolean", short: "h", default: false },
	},
	allowPositionals: true,
});

if (argv.help) {
	console.log(
		[
			"Usage: formsmd [options]",
			"",
			"Options:",
			'  -i, --input <dir>            Input directory (default: "src")',
			'  -o, --output <dir>           Output directory (default: "site")',
			'  -s, --static-dir-name <dir>  Static assets directory name (default: "static")',
			"  -h, --help                   Show help",
		].join("\n"),
	);
	process.exit(0);
}

// Set up the directories (supports both relative and absolute paths)
const inputDir = path.resolve(cwd(), argv.input);
const outputDir = path.resolve(cwd(), argv.output);
fs.mkdirSync(path.join(outputDir, "content"), { recursive: true });
const staticDirName = argv["static-dir-name"]
	.replace(/^\/+|\/+$/g, "")
	.split("/")[0];

// Set up the base
// Use base if it exists in the input folder, otherwise use the library default
const baseFile = fs.existsSync(path.join(inputDir, "base.html"))
	? path.join(inputDir, "base.html")
	: path.join(__dirname, "base.html");
const base = fs.readFileSync(baseFile, "utf8");

// Read the input directory
fs.readdir(inputDir, function (err, files) {
	// Handle error
	if (err) {
		return console.error("Unable to read input directory: " + err);
	}

	const usedRoutes = new Set();
	// Go through each file to find Markdown ones
	files.sort().forEach(function (file) {
		if (file.endsWith(".md")) {
			try {
				// The route is the slugified file name (collision-safe)
				const baseRoute = makeSlug(file.substring(0, file.length - 3));
				let route = baseRoute;
				let suffix = 2;
				while (usedRoutes.has(route)) {
					route = `${baseRoute}-${suffix++}`;
				}
				usedRoutes.add(route);

				let template = fs.readFileSync(path.join(inputDir, file), "utf8");

				// Parse settings
				const parsedTemplateAndSettings = parseSettings(template);
				const settings = {
					...getDefaultSettings(),
					...parsedTemplateAndSettings.settings,
				};

				// Use Nunjucks to create the HTML (autoescape enabled for safe <title>/meta)
				const env = new nunjucks.Environment(null, { autoescape: true });
				const htmlContent = env.renderString(base, {
					route: route,
					settings: settings,
				});

				// Escape backslashes, backticks, and template interpolations safely
				template = template
					.replace(/\\/g, "\\\\")
					.replace(/`/g, "\\`")
					.replace(/\$\{/g, "\\${");
				template = ["`", template, "`.formsmd();"].join("\n");

				// Create the files in the output directory
				fs.writeFileSync(path.join(outputDir, `${route}.html`), htmlContent);
				fs.writeFileSync(
					path.join(outputDir, "content", `${route}.md.js`),
					template,
				);
			} catch (err) {
				console.error(err);
			}
		}
	});
});

// Copy the Forms.md CSS and JS files
try {
	fs.cpSync(
		path.join(__dirname, "..", "dist"),
		path.join(outputDir, "formsmd"),
		{
			recursive: true,
		},
	);
} catch (err) {
	console.error(err);
}

// Copy the static directory if one exists
if (fs.existsSync(path.join(inputDir, staticDirName))) {
	try {
		fs.cpSync(
			path.join(inputDir, staticDirName),
			path.join(outputDir, staticDirName),
			{ recursive: true },
		);
	} catch (err) {
		console.error(err);
	}
}
