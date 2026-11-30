/**
 * Finds TODO and FIXME comments in the git-tracked files of a repository, for the /todos command.
 */

import { spawnProcessSync } from "./child-process.ts";

export interface TodoItem {
	file: string;
	line: number;
	text: string;
}

export type FindTodosResult = { kind: "found"; items: TodoItem[] } | { kind: "error"; message: string };

const TODO_PATTERN = "\\b(TODO|FIXME)\\b";
// `file:line:content`. The file name is matched lazily so the first `:<digits>:` ends it.
const MATCH_LINE = /^(.*?):(\d+):(.*)$/;

/** List TODO and FIXME lines in tracked files under `cwd`, in `git grep` order. */
export function findTodos(cwd: string): FindTodosResult {
	const result = spawnProcessSync("git", ["grep", "-n", "-I", "-E", "--no-color", "-e", TODO_PATTERN, "--", "."], {
		cwd,
		encoding: "utf-8",
		stdio: ["ignore", "pipe", "pipe"],
	});
	// git grep exits 1 when nothing matches, and 128 outside a repository.
	if (result.status === 1) return { kind: "found", items: [] };
	if (result.status !== 0) {
		const message = result.error?.message || result.stderr.trim() || `git grep exited with code ${result.status}`;
		return { kind: "error", message };
	}

	const items: TodoItem[] = [];
	for (const raw of result.stdout.split("\n")) {
		const match = MATCH_LINE.exec(raw);
		if (!match) continue;
		items.push({ file: match[1], line: Number(match[2]), text: match[3].trim() });
	}
	return { kind: "found", items };
}
