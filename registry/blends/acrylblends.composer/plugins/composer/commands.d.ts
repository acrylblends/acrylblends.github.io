export interface Command { id: string; label: string; group: string; keys: string[]; hint: string; run: () => string }
export const COMMANDS: Command[]
export function filterCommands(query: string, commands?: readonly Command[]): Command[]
export function commandForKey(key: string, commands?: readonly Command[]): Command | null
