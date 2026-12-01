import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { execCommand } from "../src/core/exec.ts";
import { findTodos } from "../src/core/todos.ts";

describe("findTodos", () => {
	let dir: string;

	beforeEach(async () => {
		dir = mkdtempSync(join(tmpdir(), "pi-todos-"));
		await execCommand("git", ["init", "-q"], dir);
	});

	afterEach(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	async function track(name: string, content: string): Promise<void> {
		writeFileSync(join(dir, name), content);
		await execCommand("git", ["add", name], dir);
	}

	test("lists TODO and FIXME lines with file, line number and text", async () => {
		await track("a.ts", "const x = 1;\n// TODO: handle errors\nconst y = 2; // FIXME broken\n");
		await track("b.md", "nothing here\n");

		expect(await findTodos(dir)).toEqual({
			kind: "ok",
			todos: [
				{ file: "a.ts", line: 2, text: "// TODO: handle errors" },
				{ file: "a.ts", line: 3, text: "const y = 2; // FIXME broken" },
			],
		});
	});

	test("matches whole words only", async () => {
		await track("a.ts", "const TODOS = 1;\nconst prefixFIXME = 2;\n");

		expect(await findTodos(dir)).toEqual({ kind: "ok", todos: [] });
	});

	test("skips untracked files", async () => {
		await track("a.ts", "// TODO tracked\n");
		writeFileSync(join(dir, "untracked.ts"), "// TODO untracked\n");

		expect(await findTodos(dir)).toEqual({
			kind: "ok",
			todos: [{ file: "a.ts", line: 1, text: "// TODO tracked" }],
		});
	});

	test("returns an error result outside a git repository", async () => {
		const plain = mkdtempSync(join(tmpdir(), "pi-todos-plain-"));
		try {
			const result = await findTodos(plain);
			expect(result.kind).toBe("error");
		} finally {
			rmSync(plain, { recursive: true, force: true });
		}
	});
});
