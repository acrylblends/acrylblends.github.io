import { apiFetch, apiJson } from './http'

export interface FolderRow {
  id: number
  name: string
  created_at: string
  track_ids: number[]
}

export async function listFolders(): Promise<FolderRow[]> {
  return (await apiFetch<{ data: FolderRow[] }>('/api/folders')).data
}

export function createFolder(name: string): Promise<FolderRow> {
  return apiJson<FolderRow>('/api/folders', { name }, 'POST')
}

export function renameFolder(id: number, name: string): Promise<FolderRow> {
  return apiJson<FolderRow>(`/api/folders/${id}`, { name }, 'PUT')
}

export async function deleteFolder(id: number): Promise<void> {
  await apiFetch(`/api/folders/${id}`, { method: 'DELETE' })
}

export async function moveTrackToFolder(folderId: number, trackId: number): Promise<void> {
  await apiFetch(`/api/folders/${folderId}/tracks/${trackId}`, { method: 'PUT' })
}

export async function takeTrackOutOfFolder(folderId: number, trackId: number): Promise<void> {
  await apiFetch(`/api/folders/${folderId}/tracks/${trackId}`, { method: 'DELETE' })
}
