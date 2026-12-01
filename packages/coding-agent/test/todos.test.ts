import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listTodos } from "../src/utils/todos.ts";

describe("listTodos", () => {
	let repo: string;

	const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, stdio: "ignore" });

	beforeEach(() => {
		repo = mkdtempSync(join(tmpdir(), "todos-test-"));
		git("init", "-q");
		git("config", "user.email", "test@example.com");
		git("config", "user.name", "test");
	});

	afterEach(() => {
		rmSync(repo, { recursive: true, force: true });
	});

	it("reports TODO and FIXME lines with file, line number and text", () => {
		mkdirSync(join(repo, "src"));
		writeFileSync(join(repo, "src", "a.ts"), "const x = 1;\n// TODO: handle errors\nconst y = 2;\n// FIXME later\n");
		git("add", ".");

		expect(listTodos(repo)).toEqual({
			kind: "found",
			items: [
				{ file: "src/a.ts", line: 2, text: "// TODO: handle errors" },
				{ file: "src/a.ts", line: 4, text: "// FIXME later" },
			],
		});
	});

	it("returns an empty list when no TODO or FIXME is present", () => {
		writeFileSync(join(repo, "a.ts"), "const x = 1;\n");
		git("add", ".");

		expect(listTodos(repo)).toEqual({ kind: "found", items: [] });
	});

	it("matches whole words only", () => {
		writeFileSync(join(repo, "a.ts"), "const TODOS = 1;\nconst fixmeLater = 2;\n");
		git("add", ".");

		expect(listTodos(repo)).toEqual({ kind: "found", items: [] });
	});

	it("skips untracked files", () => {
		writeFileSync(join(repo, "tracked.ts"), "// TODO tracked\n");
		git("add", "tracked.ts");
		writeFileSync(join(repo, "untracked.ts"), "// TODO untracked\n");

		expect(listTodos(repo)).toEqual({
			kind: "found",
			items: [{ file: "tracked.ts", line: 1, text: "// TODO tracked" }],
		});
	});

	it("reports a directory outside a git repository as not-a-repo", () => {
		const plain = mkdtempSync(join(tmpdir(), "todos-plain-"));
		try {
			expect(listTodos(plain)).toEqual({ kind: "not-a-repo" });
		} finally {
			rmSync(plain, { recursive: true, force: true });
		}
	});
});
