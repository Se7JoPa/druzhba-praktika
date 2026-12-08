import type { Dictionary } from './dictionaries';

export async function request<T>(dictionary: Dictionary, suffix = '', options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/dictionaries/${dictionary}${suffix}`, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.message === 'string' && response.status < 500
      ? body.message
      : 'Не удалось связаться с сервером. Проверьте запуск API и базы данных.');
  }
  return response.status === 204 ? undefined as T : response.json();
}
