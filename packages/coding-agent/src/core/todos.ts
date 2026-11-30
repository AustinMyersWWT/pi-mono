/**
 * Finds TODO and FIXME comments in the git repository at a working directory, for the `/todos` command.
 */

import { execCommand } from "./exec.ts";

export interface TodoItem {
	path: string;
	line: number;
	text: string;
}

export type TodoScanResult =
	| { kind: "ok"; items: TodoItem[] }
	| { kind: "not-git" }
	| { kind: "error"; message: string };

// `git grep` exits 1 when nothing matches and 128 when the directory is not a repository.
const GIT_GREP_NO_MATCH = 1;
const GIT_FATAL = 128;

/** Lists TODO and FIXME lines tracked or untracked (not ignored) under `cwd`, sorted by path and line. */
export async function findTodos(cwd: string): Promise<TodoScanResult> {
	const result = await execCommand(
		"git",
		["grep", "--untracked", "--exclude-standard", "-n", "-I", "-w", "-F", "-e", "TODO", "-e", "FIXME"],
		cwd,
	);
	if (result.code === GIT_GREP_NO_MATCH) return { kind: "ok", items: [] };
	if (result.code === GIT_FATAL) {
		return /not a git repository/i.test(result.stderr)
			? { kind: "not-git" }
			: { kind: "error", message: result.stderr.trim() };
	}
	if (result.code !== 0) return { kind: "error", message: result.stderr.trim() || `git grep exited ${result.code}` };
	return { kind: "ok", items: parseGitGrepOutput(result.stdout) };
}

// Each line is `path:line:text`. The path is matched lazily so colons in the text stay in `text`.
const MATCH_LINE = /^(.+?):(\d+):(.*)$/;

function parseGitGrepOutput(stdout: string): TodoItem[] {
	const items: TodoItem[] = [];
	for (const raw of stdout.split("\n")) {
		const match = MATCH_LINE.exec(raw);
		if (!match) continue;
		items.push({ path: match[1] ?? "", line: Number(match[2]), text: (match[3] ?? "").trim() });
	}
	return items;
}
