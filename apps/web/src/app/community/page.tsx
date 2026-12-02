'use client';

import React, { useCallback, useEffect, useState } from 'react';
import AppShell from '@/features/shell/AppShell';
import { useWorkspace } from '@/features/shell/WorkspaceProvider';
import { apiRequest } from '@/lib/api';

type MessageStatus = 'received' | 'queued' | 'replied' | 'escalated' | 'ignored';

interface CommunityMessageItem {
  id: string;
  platform: string;
  author_name: string;
  author_contact?: string | null;
  content: string;
  status: MessageStatus;
  task_id?: string | null;
  received_at: string;
}

const MESSAGE_STATUSES: MessageStatus[] = ['received', 'queued', 'replied', 'escalated', 'ignored'];

function CommunityInboxContent() {
  const { workspace, canEdit } = useWorkspace();
  const [messages, setMessages] = useState<CommunityMessageItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draftAuthor, setDraftAuthor] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const fetchMessages = useCallback(async (signal?: AbortSignal) => {
    const qs = new URLSearchParams({ limit: '50' });
    if (statusFilter) qs.set('status', statusFilter);
    return apiRequest<{ messages: CommunityMessageItem[] }>(
      `/workspaces/${encodeURIComponent(workspace.id)}/community/messages?${qs.toString()}`,
      { signal },
    );
  }, [workspace.id, statusFilter]);

  useEffect(() => {
    const controller = new AbortController();
    fetchMessages(controller.signal)
      .then((res) => {
        setMessages(res.messages ?? []);
        setError(null);
      })
      .catch((err) => {
        if ((err as Error)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Không thể tải hộp thư cộng đồng.');
      })
      .finally(() => {
        setLoading(false);
      });
    return () => controller.abort();
  }, [fetchMessages, reloadNonce]);

  const handleRefresh = () => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  };

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !draftContent.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/workspaces/${encodeURIComponent(workspace.id)}/community/messages`, {
        method: 'POST',
        body: {
          platform: 'manual',
          author_name: draftAuthor.trim() || 'Khách hàng',
          content: draftContent.trim(),
        },
      });
      setDraftAuthor('');
      setDraftContent('');
      handleRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi tin nhắn vào hàng đợi Community.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (messageId: string, nextStatus: MessageStatus) => {
    if (!canEdit) return;
    setError(null);
    try {
      const res = await apiRequest<{ message: CommunityMessageItem }>(
        `/workspaces/${encodeURIComponent(workspace.id)}/community/messages/${encodeURIComponent(messageId)}`,
        { method: 'PATCH', body: { status: nextStatus } },
      );
      if (res?.message) {
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, ...res.message } : m)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tin nhắn.');
    }
  };

  return (
    <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Hộp thư Cộng đồng ({messages.length})</h1>
          <p className="text-sm text-slate-500">Theo dõi tin nhắn đa kênh, phân loại intent và xử lý các ca cần người duyệt.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Lọc trạng thái tin nhắn"
            value={statusFilter}
            onChange={(e) => {
              setLoading(true);
              setStatusFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">Tất cả trạng thái</option>
            {MESSAGE_STATUSES.map((s) => (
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

      {canEdit && (
        <form onSubmit={(e) => void handleSubmitMessage(e)} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Tên khách hàng"
            value={draftAuthor}
            onChange={(e) => setDraftAuthor(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:w-48"
          />
          <input
            type="text"
            placeholder="Nhập câu hỏi hoặc tin nhắn khách hàng để AI phân tích..."
            value={draftContent}
            onChange={(e) => setDraftContent(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submitting || !draftContent.trim()}
            className="rounded-xl bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {submitting ? 'Đang gửi...' : 'Tiếp nhận tin nhắn'}
          </button>
        </form>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Đang tải hộp thư cộng đồng...</div>
        ) : messages.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Chưa có tin nhắn cộng đồng nào.</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {messages.map((msg) => (
              <li key={msg.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900 text-sm">{msg.author_name}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600">{msg.platform}</span>
                    {msg.author_contact && <span>{msg.author_contact}</span>}
                  </div>
                  <p className="text-sm text-slate-700">{msg.content}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Trạng thái tin nhắn của ${msg.author_name}`}
                    disabled={!canEdit}
                    value={msg.status}
                    onChange={(e) => void handleStatusChange(msg.id, e.target.value as MessageStatus)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 disabled:opacity-60"
                  >
                    {MESSAGE_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export default function CommunityInboxPage() {
  return (
    <AppShell activeTab="community" pageTitle="Hộp thư Cộng đồng">
      <CommunityInboxContent />
    </AppShell>
  );
}
