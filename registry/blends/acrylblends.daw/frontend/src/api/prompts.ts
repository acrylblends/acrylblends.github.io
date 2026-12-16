import { apiFetch, apiJson } from './http'

export interface PromptRow {
  id: number
  created_at: string
  engine: string
  prompt: string
}

export async function listPrompts(): Promise<PromptRow[]> {
  return (await apiFetch<{ prompts: PromptRow[] }>('/api/prompts')).prompts
}

/** Best-effort: the history is a convenience, a failed record never breaks a generation. */
export async function recordPrompt(engine: string, prompt: string): Promise<void> {
  const text = prompt.trim()
  if (text === '' || engine === '') return
  try {
    await apiJson('/api/prompts', { engine, prompt: text }, 'POST')
  } catch {
    // the engine may be old or the network down; the generation itself continues
  }
}
