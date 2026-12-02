'use client';

import React, { useCallback, useEffect, useState } from 'react';
import AppShell from '@/features/shell/AppShell';
import { useWorkspace } from '@/features/shell/WorkspaceProvider';
import { apiRequest } from '@/lib/api';

type LeadStatus = 'New' | 'Assigned' | 'Contacted' | 'Converted' | 'Archived';

interface WorkspaceLeadItem {
  id: string;
  email: string | null;
  name: string;
  phone_number?: string | null;
  interest_topic: string;
  lead_status: LeadStatus;
  lead_owner?: string | null;
  utm_source?: string | null;
  notes?: string | null;
  captured_at: string;
}

const LEAD_STATUSES: LeadStatus[] = ['New', 'Assigned', 'Contacted', 'Converted', 'Archived'];

function LeadsContent() {
  const { workspace, canEdit } = useWorkspace();
  const [items, setItems] = useState<WorkspaceLeadItem[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const fetchLeads = useCallback(async (signal?: AbortSignal) => {
    const qs = new URLSearchParams({ limit: '50' });
    if (statusFilter) qs.set('lead_status', statusFilter);
    return apiRequest<{ items: WorkspaceLeadItem[]; total: number }>(
      `/workspaces/${encodeURIComponent(workspace.id)}/leads?${qs.toString()}`,
      { signal },
    );
  }, [workspace.id, statusFilter]);

  useEffect(() => {
    const controller = new AbortController();
    fetchLeads(controller.signal)
      .then((res) => {
        setItems(res.items ?? []);
        setTotal(res.total ?? 0);
        setError(null);
      })
      .catch((err) => {
        if ((err as Error)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách leads.');
      })
      .finally(() => {
        setLoading(false);
      });
    return () => controller.abort();
  }, [fetchLeads, reloadNonce]);

  const handleRefresh = () => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  };

  const handleStatusChange = async (leadId: string, nextStatus: LeadStatus) => {
    if (!canEdit) return;
    setUpdatingId(leadId);
    setError(null);
    try {
      const updated = await apiRequest<WorkspaceLeadItem>(
        `/workspaces/${encodeURIComponent(workspace.id)}/leads/${encodeURIComponent(leadId)}`,
        { method: 'PATCH', body: { lead_status: nextStatus } },
      );
      setItems((prev) => prev.map((row) => (row.id === leadId ? { ...row, ...updated } : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái lead.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Danh sách Leads ({total})</h1>
          <p className="text-sm text-slate-500">Quản lý và bàn giao leads thu thập từ form công khai và Community Inbox.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Lọc trạng thái lead"
            value={statusFilter}
            onChange={(e) => {
              setLoading(true);
              setStatusFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">Tất cả trạng thái</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Làm mới
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Đang tải danh sách leads...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Chưa có lead nào trong workspace này.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Khách hàng</th>
                  <th className="px-4 py-3">Liên hệ</th>
                  <th className="px-4 py-3">Chủ đề quan tâm</th>
                  <th className="px-4 py-3">Nguồn</th>
                  <th className="px-4 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">{lead.name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>{lead.email || '—'}</div>
                      {lead.phone_number && <div className="text-xs text-slate-500">{lead.phone_number}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-xs truncate">{lead.interest_topic}</td>
                    <td className="px-4 py-3 text-slate-500">{lead.utm_source || 'direct'}</td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Trạng thái của ${lead.name}`}
                        disabled={!canEdit || updatingId === lead.id}
                        value={lead.lead_status}
                        onChange={(e) => void handleStatusChange(lead.id, e.target.value as LeadStatus)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 disabled:opacity-60"
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}

export default function LeadsPage() {
  return (
    <AppShell activeTab="leads" pageTitle="Quản lý Leads">
      <LeadsContent />
    </AppShell>
  );
}
