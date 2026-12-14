const API_BASE = '/api/v1/system-audit';

function getAuthHeaders(token) {
  const activeToken = token || localStorage.getItem('auth_token') || localStorage.getItem('token') || '';
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${activeToken}`,
  };
}

export async function runSystemAuditApi({ simulateWrite = true, checkIntegrations = true } = {}, token) {
  const res = await fetch(`${API_BASE}/run`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({
      simulate_write: Boolean(simulateWrite),
      check_integrations: Boolean(checkIntegrations),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || 'Falha ao executar auditoria do sistema.');
  return data;
}

export async function attachUiAuditApi(auditId, uiReport, token) {
  const res = await fetch(`${API_BASE}/history/${auditId}/ui-audit`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify(uiReport),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || 'Falha ao salvar relatório de telas.');
  return data;
}

export async function getAuditHistoryApi(page = 1, limit = 10, token) {
  const res = await fetch(`${API_BASE}/history?page=${page}&limit=${limit}`, {
    headers: getAuthHeaders(token),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || 'Falha ao carregar histórico de auditorias.');
  return data;
}

export async function deleteAuditHistoryApi(auditId, token) {
  const res = await fetch(`${API_BASE}/history/${auditId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(token),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || 'Falha ao excluir registro de auditoria.');
  return data;
}
