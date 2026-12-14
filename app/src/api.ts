import type { Dictionary } from './dictionaries';

export async function request<T>(dictionary: Dictionary, suffix = '', options?: RequestInit): Promise<T> {
  return apiRequest<T>(`/api/dictionaries/${dictionary}${suffix}`, options);
}

export async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.message === 'string' && response.status < 500
      ? body.message
      : 'Не удалось связаться с сервером. Проверьте запуск API и базы данных.');
  }
  return response.status === 204 ? undefined as T : response.json();
}
