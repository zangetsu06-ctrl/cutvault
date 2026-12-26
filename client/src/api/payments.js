// client/src/api/payments.js

const API_BASE = 'http://localhost/cutvault/server/api/payments.php';

async function handleResponse(res) {
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Unexpected server response. Please try again.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchPlans() {
  const res = await fetch(`${API_BASE}?action=plans`, {
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function fetchMySubscription() {
  const res = await fetch(`${API_BASE}?action=my_subscription`, {
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function initiatePayment(planId) {
  const res = await fetch(`${API_BASE}?action=initiate`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan_id: planId }),
  });
  return handleResponse(res);
}

export async function verifyPayment(pidx) {
  const res = await fetch(`${API_BASE}?action=verify`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pidx }),
  });
  return handleResponse(res);
}

export async function getPaymentStatus(pidx) {
  const res = await fetch(
    `${API_BASE}?action=status&pidx=${encodeURIComponent(pidx)}`,
    { credentials: 'include' }
  );
  return handleResponse(res);
}