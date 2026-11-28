import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { parse as parseSvelte } from "svelte/compiler";

const root = process.cwd();
const baselinePath = path.join(root, "scripts/no-new-comments-baseline.json");
const codeRoots = ["src", "test", "e2e", "scripts", "store-assets", ".github/workflows"];
const rootCodeFile = /^(?:wxt|playwright|vitest|vite)\.config\.(?:ts|tsx|js|mjs)$/;
const extensions = new Set([
	".ts", ".tsx", ".js", ".mjs", ".css", ".svelte", ".html", ".svg", ".yml", ".yaml",
	".json", ".jsonc",
]);
const excludedDirectories = new Set([
	"node_modules", ".git", ".output", ".wxt", "coverage", "dist",
]);

async function listFiles(directory) {
	const entries = await readdir(path.join(root, directory), { withFileTypes: true }).catch(() => []);
	const nested = await Promise.all(entries.map(async (entry) => {
		const relative = path.posix.join(directory, entry.name);
		if (entry.isDirectory()) {
			if (excludedDirectories.has(entry.name)) return [];
			return listFiles(relative);
		}
		return extensions.has(path.extname(entry.name)) ? [relative] : [];
	}));
	return nested.flat();
}

function cssComments(source) {
	const comments = [];
	let quote = "";
	let escaped = false;
	for (let i = 0; i < source.length; i += 1) {
		const char = source[i];
		if (quote) {
			if (escaped) escaped = false;
			else if (char === "\\") escaped = true;
			else if (char === quote) quote = "";
			continue;
		}
		if (char === "'" || char === '"') {
			quote = char;
			continue;
		}
		if (char === "/" && source[i + 1] === "*") {
			const end = source.indexOf("*/", i + 2);
			if (end === -1) break;
			comments.push(source.slice(i, end + 2));
			i = end + 1;
		}
	}
	return comments;
}

function templateIsCss(node) {
	for (let current = node; current; current = current.parent) {
		if (ts.isVariableDeclaration(current)) {
			return ts.isIdentifier(current.name) && current.name.text.endsWith("CSS");
		}
		if (
			ts.isBinaryExpression(current) &&
			current.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
			current.left.getText().endsWith(".textContent")
		) return true;
	}
	return false;
}

function scanJs(source, filename = "comment-scan.ts", kind) {
	const scriptKind = kind ?? (filename.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
	const sourceFile = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, scriptKind);
	const found = new Map();
  const nonCodeRanges = [];
	const collect = (ranges) => {
		for (const range of ranges ?? []) {
			found.set(`${range.pos}:${range.end}`, source.slice(range.pos, range.end));
		}
	};
	const visit = (node) => {
		collect(ts.getLeadingCommentRanges(source, node.getFullStart()));
		collect(ts.getTrailingCommentRanges(source, node.getEnd()));
    if (
      ts.isStringLiteralLike(node) ||
      ts.isRegularExpressionLiteral(node) ||
      ts.isJsxText(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) nonCodeRanges.push([node.getStart(sourceFile), node.getEnd()]);
		if ((ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) && templateIsCss(node)) {
			const templateComments = cssComments(source.slice(node.getStart(sourceFile) + 1, node.getEnd() - 1));
			templateComments.forEach((comment, index) => {
				found.set(`css:${node.getStart(sourceFile)}:${index}`, comment);
			});
		}
		ts.forEachChild(node, visit);
	};
	visit(sourceFile);
  for (const [key] of found) {
    const range = key.match(/^(\d+):(\d+)$/);
    if (!range) continue;
    const start = Number(range[1]);
    const end = Number(range[2]);
    if (nonCodeRanges.some(([rangeStart, rangeEnd]) => start < rangeEnd && end > rangeStart)) {
      found.delete(key);
    }
  }
  for (const match of source.matchAll(/\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (nonCodeRanges.some(([rangeStart, rangeEnd]) => start < rangeEnd && end > rangeStart)) continue;
    found.set(`${start}:${end}`, match[0]);
  }
	return [...found.values()];
}

function htmlComments(source, filename = "") {
  return (source.match(/<!--[\s\S]*?-->/g) ?? []).filter(
    (comment) => !(filename.startsWith("test/fixtures/") && comment === "<!-- -->"),
  );
}

function scanMarkup(source, filename) {
	const blocks = [...source.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi)];
	const markup = source.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const comments = htmlComments(markup, filename);
	for (const block of blocks) {
		if (block[1].toLowerCase() === "style") comments.push(...cssComments(block[3]));
		else {
			const attrs = block[2].toLowerCase();
			const kind = attrs.includes("tsx") || attrs.includes("jsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
			comments.push(...scanJs(block[3], filename, kind));
		}
	}
	return comments;
}

function scanSvelte(source) {
  const comments = [];
  const blocks = [...source.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi)];
  const markup = source.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  comments.push(...htmlComments(markup));
  for (const block of blocks) {
    if (block[1].toLowerCase() === "style") comments.push(...cssComments(block[3]));
  }
  const ast = parseSvelte(source, { modern: true });
  comments.push(...ast.comments.map(({ start, end }) => source.slice(start, end)));
  return comments;
}

function yamlComments(source) {
	const comments = [];
	for (const line of source.split(/\r?\n/)) {
		let quote = "";
		let escaped = false;
		for (let i = 0; i < line.length; i += 1) {
			const char = line[i];
			if (quote) {
				if (escaped) escaped = false;
				else if (char === "\\") escaped = true;
				else if (char === quote) quote = "";
				continue;
			}
			if (char === "'" || char === '"') quote = char;
			else if (char === "#" && (i === 0 || /\s/.test(line[i - 1]))) {
				comments.push(line.slice(i));
				break;
			}
		}
	}
	return comments;
}

function jsonComments(source) {
	const comments = [];
	let quote = false;
	let escaped = false;
	for (let i = 0; i < source.length; i += 1) {
		const char = source[i];
		if (quote) {
			if (escaped) escaped = false;
			else if (char === "\\") escaped = true;
			else if (char === '"') quote = false;
			continue;
		}
		if (char === '"') {
			quote = true;
			continue;
		}
		if (char === "/" && source[i + 1] === "/") {
			const end = source.indexOf("\n", i + 2);
			comments.push(source.slice(i, end === -1 ? source.length : end));
			i = end === -1 ? source.length : end - 1;
		} else if (char === "/" && source[i + 1] === "*") {
			const end = source.indexOf("*/", i + 2);
			if (end === -1) break;
			comments.push(source.slice(i, end + 2));
			i = end + 1;
		}
	}
	return comments;
}

function commentsIn(filename, source) {
	const extension = path.extname(filename);
	if ([".ts", ".tsx", ".js", ".mjs"].includes(extension)) return scanJs(source, filename);
	if (extension === ".css") return cssComments(source);
  if ([".html", ".svg"].includes(extension)) return scanMarkup(source, filename);
  if (extension === ".svelte") return scanSvelte(source);
	if ([".yml", ".yaml"].includes(extension)) return yamlComments(source);
	if ([".json", ".jsonc"].includes(extension)) return jsonComments(source);
	return [];
}

function fingerprint(comment) {
	return createHash("sha256").update(comment.replace(/\r\n/g, "\n")).digest("hex");
}

const allFiles = [
	...(await Promise.all(codeRoots.map((directory) => listFiles(directory)))).flat(),
	...(await readdir(root)).filter((filename) => rootCodeFile.test(filename) || [".json", ".jsonc"].includes(path.extname(filename))),
].sort();
const current = {};
for (const filename of allFiles) {
	const source = await readFile(path.join(root, filename), "utf8");
	const counts = {};
	for (const comment of commentsIn(filename, source)) {
		const hash = fingerprint(comment);
		counts[hash] = (counts[hash] ?? 0) + 1;
	}
	if (Object.keys(counts).length) current[filename] = counts;
}

if (process.argv.includes("--write-baseline")) {
	await writeFile(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
	process.stdout.write(`Updated ${path.relative(root, baselinePath)}\n`);
	process.exit(0);
}
if (process.argv.includes("--list")) {
	for (const [filename, counts] of Object.entries(current)) {
		const count = Object.values(counts).reduce((sum, value) => sum + value, 0);
		process.stdout.write(`${String(count).padStart(3)} ${filename}\n`);
	}
	process.exit(0);
}

const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
const additions = [];
for (const [filename, counts] of Object.entries(current)) {
	for (const [hash, count] of Object.entries(counts)) {
		const added = count - (baseline[filename]?.[hash] ?? 0);
		if (added > 0) additions.push(`${filename}: ${added} unapproved comment(s) (${hash.slice(0, 12)})`);
	}
}
if (additions.length) {
	process.stderr.write(`New code comments are banned by the ratchet:\n${additions.join("\n")}\n`);
	process.exit(1);
}
process.stdout.write("No comments beyond the ratchet baseline.\n");
