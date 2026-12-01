// Finds TODO and FIXME comments in the git-tracked files of a repository.
import { spawnProcessSync } from "./child-process.ts";

export interface TodoItem {
	file: string;
	line: number;
	text: string;
}

export type TodoListResult =
	| { kind: "found"; items: TodoItem[] }
	| { kind: "not-a-repo" }
	| { kind: "error"; message: string };

const MATCH_LINE = /^(.+?):(\d+):(.*)$/;

/**
 * List TODO and FIXME lines in tracked files under `cwd`, in `git grep` order.
 * Untracked and binary files are skipped; git's exit code 1 means no matches.
 */
export function listTodos(cwd: string): TodoListResult {
	const result = spawnProcessSync("git", ["grep", "-n", "-I", "-w", "-E", "TODO|FIXME", "--", "."], {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});
	if (result.error) return { kind: "error", message: result.error.message };
	if (result.status === 1) return { kind: "found", items: [] };
	if (result.status !== 0) {
		const stderr = result.stderr.trim();
		if (stderr.includes("not a git repository")) return { kind: "not-a-repo" };
		return { kind: "error", message: stderr || `git grep exited with code ${result.status}` };
	}
	const items: TodoItem[] = [];
	for (const row of result.stdout.split("\n")) {
		const match = MATCH_LINE.exec(row);
		if (!match) continue;
		items.push({ file: match[1], line: Number(match[2]), text: match[3].trim() });
	}
	return { kind: "found", items };
}
