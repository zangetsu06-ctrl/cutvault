// Single source of truth for the PHP assets API endpoint
export const ASSETS_API_URL = 'http://localhost/cutvault/server/api/assets.php';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export const ASSET_CATEGORIES = [
  'Raw Footage',
  'B-Roll',
  'Music',
  'SFX',
  'Other',
];

export async function fetchAssets({ search = '', category = '', access = '' } = {}) {
  const params = new URLSearchParams();
  params.append('action', 'list');
  
  if (search) {
    params.append('search', search);
  }
  
  if (category && category !== 'All Assets') {
    params.append('category', category);
  }

  if (access) {
    params.append('access', access);
  }

  const response = await fetch(`${ASSETS_API_URL}?${params.toString()}`, {
    credentials: 'include'
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new ApiError(errorData.error || 'Failed to fetch assets', response.status);
  }

  return response.json();
}

export async function fetchRecommendations(limit = 10) {
  const response = await fetch(`${ASSETS_API_URL}?action=recommend&limit=${limit}`, {
    credentials: 'include'
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new ApiError(errorData.error || 'Failed to fetch recommendations', response.status);
  }

  return response.json();
}

export async function createAsset(payload) {
  // Real File Upload using FormData
  if (payload.file) {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('category', payload.category || 'Other');
    if (payload.title) formData.append('title', payload.title);
    if (payload.duration) formData.append('duration', payload.duration);
    if (payload.is_pro !== undefined) formData.append('is_pro', payload.is_pro ? '1' : '0');
    if (payload.cover_image) formData.append('cover_image', payload.cover_image);

    const res = await fetch(`${ASSETS_API_URL}?action=upload`, {
      method: 'POST',
      body: formData,
      credentials: 'include',
    });
    const data = await res.json();
    if (!res.ok) throw new ApiError(data.error || 'Upload failed', res.status);
    return data.data;
  }

  // Fallback Metadata Create
  const res = await fetch(`${ASSETS_API_URL}?action=create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok) throw new ApiError(data.error || 'Create failed', res.status);
  return data.data;
}

export async function updateAsset(id, payload) {
  const res = await fetch(`${ASSETS_API_URL}?action=update&id=${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok) throw new ApiError(data.error || 'Update failed', res.status);
  return data.data;
}

export async function deleteAsset(id) {
  const res = await fetch(`${ASSETS_API_URL}?action=delete&id=${id}`, {
    method: 'POST',
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok) throw new ApiError(data.error || 'Delete failed', res.status);
  return data.data;
}

// Trigger a file download via the authenticated PHP endpoint
export function downloadAsset(id) {
  window.open(`${ASSETS_API_URL}?action=download&id=${encodeURIComponent(id)}`, '_blank');
}