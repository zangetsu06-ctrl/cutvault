// client/src/api/admin.js

const API_BASE = 'http://localhost/cutvault/server/api/admin.php';

async function handleResponse(res) {
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Invalid response from admin server.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchAdminStats() {
  const res = await fetch(`${API_BASE}?action=stats`, {
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function fetchAdminUsers() {
  const res = await fetch(`${API_BASE}?action=users`, {
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function fetchAdminDownloads(userId = 0) {
  const url = userId > 0 ? `${API_BASE}?action=downloads&user_id=${userId}` : `${API_BASE}?action=downloads`;
  const res = await fetch(url, {
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function fetchAdminUploads(userId = 0) {
  const url = userId > 0 ? `${API_BASE}?action=uploads&user_id=${userId}` : `${API_BASE}?action=uploads`;
  const res = await fetch(url, {
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function fetchAdminPlans() {
  const res = await fetch(`${API_BASE}?action=plans`, {
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function updateUserPlan(userId, planSlug) {
  const res = await fetch(`${API_BASE}?action=update_plan`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId, plan_slug: planSlug }),
  });
  return handleResponse(res);
}

export async function updatePlanPrice(planId, priceNp) {
  const res = await fetch(`${API_BASE}?action=update_plan_price`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan_id: planId, price_np: priceNp }),
  });
  return handleResponse(res);
}
