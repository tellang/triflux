export const TEAM_COMMAND_ALIASES = new Map([
  ["-h", "help"],
  ["--help", "help"],
]);

export const TEAM_SUBCOMMANDS = new Set([
  "status",
  "debug",
  "tasks",
  "task",
  "attach",
  "focus",
  "send",
  "interrupt",
  "control",
  "stop",
  "kill",
  "list",
  "help",
  "start",
]);

export function resolveTeamCommand(raw) {
  if (typeof raw !== "string") return null;
  const command = raw.toLowerCase();
  return TEAM_SUBCOMMANDS.has(command)
    ? command
    : TEAM_COMMAND_ALIASES.get(command) || null;
}
