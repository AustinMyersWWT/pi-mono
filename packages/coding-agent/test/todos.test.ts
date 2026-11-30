import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { findTodos } from "../src/utils/todos.ts";

describe("findTodos", () => {
	let repo: string;

	beforeEach(() => {
		repo = mkdtempSync(join(tmpdir(), "pi-todos-"));
		execFileSync("git", ["init", "-q"], { cwd: repo });
		mkdirSync(join(repo, "src"));
		writeFileSync(
			join(repo, "src", "a.ts"),
			["const a = 1;", "// TODO: handle empty input", "function f() {}", "// FIXME remove this hack"].join("\n"),
		);
		writeFileSync(join(repo, "b.md"), "Nothing to see here.\n");
		execFileSync("git", ["add", "."], { cwd: repo });
	});

	afterEach(() => {
		rmSync(repo, { recursive: true, force: true });
	});

	test("lists TODO and FIXME lines with file, line and text", () => {
		expect(findTodos(repo)).toEqual({
			kind: "found",
			items: [
				{ file: "src/a.ts", line: 2, text: "// TODO: handle empty input" },
				{ file: "src/a.ts", line: 4, text: "// FIXME remove this hack" },
			],
		});
	});

	test("ignores untracked files", () => {
		writeFileSync(join(repo, "untracked.ts"), "// TODO not added\n");
		const result = findTodos(repo);
		expect(result.kind === "found" && result.items.map((item) => item.file)).toEqual(["src/a.ts", "src/a.ts"]);
	});

	test("does not match words that only contain TODO", () => {
		writeFileSync(join(repo, "c.ts"), "const TODOS = 1;\nconst todo_list = [];\n");
		execFileSync("git", ["add", "."], { cwd: repo });
		const result = findTodos(repo);
		expect(result.kind === "found" && result.items.map((item) => item.file)).toEqual(["src/a.ts", "src/a.ts"]);
	});

	test("reports an empty list when nothing matches", () => {
		rmSync(join(repo, "src"), { recursive: true, force: true });
		execFileSync("git", ["rm", "-q", "-r", "--cached", "src"], { cwd: repo });
		expect(findTodos(repo)).toEqual({ kind: "found", items: [] });
	});

	test("reports an error outside a git repository", () => {
		const outside = mkdtempSync(join(tmpdir(), "pi-todos-none-"));
		try {
			const result = findTodos(outside);
			expect(result.kind).toBe("error");
		} finally {
			rmSync(outside, { recursive: true, force: true });
		}
	});
});
