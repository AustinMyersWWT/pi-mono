/**
 * Tests for findTodos, the scanner behind the /todos command.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findTodos } from "../src/core/todos.ts";

function git(args: string[], cwd: string): void {
	const result = spawnSync("git", args, { cwd, encoding: "utf-8" });
	if (result.status !== 0) {
		throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
	}
}

describe("findTodos", () => {
	let dir: string;

	beforeEach(() => {
		dir = join(tmpdir(), `todos-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(dir, { recursive: true });
		git(["init", "--initial-branch=main"], dir);
	});

	afterEach(() => {
		if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
	});

	describe("matches", () => {
		it("lists TODO and FIXME lines with path, line number and trimmed text", async () => {
			writeFileSync(join(dir, "a.ts"), "const x = 1;\n  // TODO: handle errors\nconst y = 2;\n");
			writeFileSync(join(dir, "b.ts"), "// FIXME: race condition\n");
			git(["add", "."], dir);

			const result = await findTodos(dir);

			expect(result).toEqual({
				kind: "ok",
				items: [
					{ path: "a.ts", line: 2, text: "// TODO: handle errors" },
					{ path: "b.ts", line: 1, text: "// FIXME: race condition" },
				],
			});
		});

		it("keeps colons inside the comment text", async () => {
			writeFileSync(join(dir, "a.ts"), "// TODO: see http://example.com:8080\n");
			git(["add", "."], dir);

			const result = await findTodos(dir);

			expect(result).toEqual({
				kind: "ok",
				items: [{ path: "a.ts", line: 1, text: "// TODO: see http://example.com:8080" }],
			});
		});

		it("includes untracked files that are not ignored", async () => {
			writeFileSync(join(dir, ".gitignore"), "ignored.ts\n");
			writeFileSync(join(dir, "new.ts"), "// TODO: new file\n");
			writeFileSync(join(dir, "ignored.ts"), "// TODO: ignored\n");

			const result = await findTodos(dir);

			expect(result).toEqual({
				kind: "ok",
				items: [{ path: "new.ts", line: 1, text: "// TODO: new file" }],
			});
		});

		it("does not match words that only contain TODO or FIXME", async () => {
			writeFileSync(join(dir, "a.ts"), "const TODOS = 1;\n// FIXMEs later\n");
			git(["add", "."], dir);

			expect(await findTodos(dir)).toEqual({ kind: "ok", items: [] });
		});

		it("skips binary files", async () => {
			writeFileSync(join(dir, "image.bin"), Buffer.from([0x00, 0x01, 0x54, 0x4f, 0x44, 0x4f]));
			writeFileSync(join(dir, "a.ts"), "// TODO: real\n");
			git(["add", "."], dir);

			const result = await findTodos(dir);

			expect(result).toEqual({
				kind: "ok",
				items: [{ path: "a.ts", line: 1, text: "// TODO: real" }],
			});
		});
	});

	describe("outcomes", () => {
		it("returns an empty list when nothing matches", async () => {
			writeFileSync(join(dir, "a.ts"), "const x = 1;\n");
			git(["add", "."], dir);

			expect(await findTodos(dir)).toEqual({ kind: "ok", items: [] });
		});

		it("reports not-git outside a repository", async () => {
			// `dir` is itself a repository, so the probe must live outside it.
			const outside = join(tmpdir(), `todos-outside-${Date.now()}-${Math.random().toString(36).slice(2)}`);
			mkdirSync(outside, { recursive: true });
			try {
				expect(await findTodos(outside)).toEqual({ kind: "not-git" });
			} finally {
				rmSync(outside, { recursive: true, force: true });
			}
		});
	});
});
