import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchRecommendations, ASSETS_API_URL } from './assets';

describe('fetchRecommendations', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('fetches recommendations successfully', async () => {
    const mockRecommendations = [
      { id: 1, title: 'Rec 1' },
      { id: 2, title: 'Rec 2' }
    ];

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockRecommendations
    });

    const result = await fetchRecommendations(5);
    
    expect(global.fetch).toHaveBeenCalledWith(
      `${ASSETS_API_URL}?action=recommend&limit=5`,
      expect.objectContaining({ credentials: 'include' })
    );
    expect(result).toEqual(mockRecommendations);
  });

  it('handles API errors correctly', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'Bad Request' })
    });

    await expect(fetchRecommendations(10)).rejects.toThrow('Bad Request');
  });
});
