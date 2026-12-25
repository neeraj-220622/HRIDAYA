import api from '../../services/api';

export interface ImpactStockItem {
  contributionId: string; needId: string | null; needItemId: string | null;
  itemName: string | null; category: string | null; unit: string;
  receivedQuantity: number; reservedQuantity: number; consumedQuantity: number;
  availableQuantity: number; receiptConfirmedAt: string;
}
export interface ImpactReport {
  id: string; reportDate: string; location: string; description: string;
  status: string; verificationLevel: string; quantities: Record<string, number>;
  reviewFlags: string[]; clarificationRequest?: string | null;
  clarificationResponse?: string | null; createdAt: string;
}

export async function loadImpactTrack() {
  const [stock, reports] = await Promise.all([
    api.get('/institutions/utilisation/stock'),
    api.get('/institutions/utilisation/reports'),
  ]);
  return {
    stock: (stock.data.data?.contributions ?? []) as ImpactStockItem[],
    totals: stock.data.data?.totals ?? {},
    reports: (reports.data.data?.reports ?? []) as ImpactReport[],
  };
}

export async function createImpactReport(body: Record<string, unknown>, idempotencyKey: string) {
  const response = await api.post('/institutions/utilisation/reports', body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return response.data.data.report ?? response.data.data;
}

export async function uploadImpactEvidence(reportId: string, file: File) {
  const data = new FormData();
  data.append('category', file.type === 'application/pdf' ? 'REDACTED_RECORD' : 'DISTRIBUTION_ACTIVITY');
  data.append('donorVisible', 'false');
  data.append('evidenceFile', file);
  await api.post(`/institutions/utilisation/reports/${reportId}/evidence`, data, {
    timeout: 30000, headers: { 'Content-Type': undefined },
  });
}

export async function respondImpactClarification(reportId: string, response: string) {
  await api.post(`/institutions/utilisation/reports/${reportId}/clarification-response`, { response });
}

export async function loadInstitutionImpactReport(reportId: string) {
  const response = await api.get(`/institutions/utilisation/reports/${reportId}`);
  return response.data.data;
}
