// Finds TODO and FIXME comments in the working tree with git grep, for the /todos command.
import { execCommand } from "./exec.ts";

export interface TodoItem {
	file: string;
	line: number;
	text: string;
}

export type FindTodosResult = { kind: "ok"; todos: TodoItem[] } | { kind: "error"; message: string };

const TODO_PATTERN = "\\b(TODO|FIXME)\\b";
// git grep -n prints "path:line:text". Paths containing ":" do not match and are skipped.
const GREP_LINE_PATTERN = /^([^:]+):(\d+):(.*)$/;

/**
 * List TODO and FIXME lines tracked by git under `cwd`. Returns an error result outside a git repository.
 */
export async function findTodos(cwd: string): Promise<FindTodosResult> {
	const result = await execCommand("git", ["grep", "-n", "-I", "-E", "-e", TODO_PATTERN, "--", "."], cwd);
	// git grep exits 1 when nothing matches; 0 means matches were printed; anything else is a failure.
	if (result.code === 1) return { kind: "ok", todos: [] };
	if (result.code !== 0) return { kind: "error", message: result.stderr.trim() || "git grep failed" };
	return { kind: "ok", todos: parseGrepOutput(result.stdout) };
}

function parseGrepOutput(stdout: string): TodoItem[] {
	const todos: TodoItem[] = [];
	for (const line of stdout.split("\n")) {
		const match = GREP_LINE_PATTERN.exec(line);
		if (!match) continue;
		todos.push({ file: match[1], line: Number(match[2]), text: match[3].trim() });
	}
	return todos;
}
