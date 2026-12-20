import axios from 'axios';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (memoryToken) {
    config.headers.Authorization = `Bearer ${memoryToken}`;
  }
  return config;
});

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatSourceLabel(sourceType: string, lang: 'en' | 'te' = 'en'): string {
  if (lang === 'te') {
    switch (sourceType) {
      case 'government_published':
        return 'ప్రభుత్వ ప్రచురిత';
      case 'official_verified':
        return 'అధికారి ధృవీకృత';
      case 'trader_reported':
        return 'వ్యాపారి నివేదించినది';
      default:
        return 'నమూనా డేటా';
    }
  }
  switch (sourceType) {
    case 'government_published':
      return 'Government published';
    case 'official_verified':
      return 'Official verified';
    case 'trader_reported':
      return 'Trader reported';
    default:
      return 'Sample data';
  }
}

export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.error || err.message || 'Request failed.';
  }
  if (err instanceof Error) return err.message;
  return 'Something went wrong.';
}
