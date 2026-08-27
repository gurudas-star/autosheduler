'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';
import {
  AGENCY_ROLES,
  BuilderEdge,
  BuilderNode,
  DEPARTMENT_CODES,
  EDGE_ACTIONS,
  NODE_TYPES,
  canvasSize,
  edgePath,
  layoutWorkflowNodes,
  nodeTypeTone,
} from '@/lib/workflow-builder';
import clsx from 'clsx';

type WorkflowDetail = {
  id: string;
  name: string;
  key: string;
  version: number;
  isActive: boolean;
  runningInstances: number;
  nodes: BuilderNode[];
  transitions: BuilderEdge[];
  _count: { instances: number; clients: number };
};

type Selection =
  | { kind: 'node'; id: string }
  | { kind: 'edge'; id: string }
  | null;

export default function WorkflowBuilderPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [def, setDef] = useState<WorkflowDetail | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [role, setRole] = useState('');
  const [selection, setSelection] = useState<Selection>(null);

  const [nodeForm, setNodeForm] = useState({
    key: '',
    name: '',
    type: 'TASK',
    assignedRole: 'content',
    assignedDepartmentCode: 'CONTENT',
    slaHours: '24',
    allowClientVisibility: false,
  });

  const [edgeForm, setEdgeForm] = useState({
    fromNodeId: '',
    toNodeId: '',
    action: 'SUBMIT',
    rework: false,
  });

  const load = useCallback(async () => {
    const [detail, me] = await Promise.all([
      api<WorkflowDetail>(`/workflows/${params.id}`),
      api<{ user: { role: string } }>('/auth/me'),
    ]);
    setDef(detail);
    setRole(me.user.role);
    setEdgeForm((f) => ({
      ...f,
      fromNodeId: f.fromNodeId || detail.nodes[0]?.id || '',
      toNodeId:
        f.toNodeId || detail.nodes[1]?.id || detail.nodes[0]?.id || '',
    }));
  }, [params.id]);

  useEffect(() => {
    load().catch((err) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    );
  }, [load]);

  const layouts = useMemo(
    () => (def ? layoutWorkflowNodes(def.nodes) : []),
    [def],
  );
  const size = useMemo(() => canvasSize(layouts), [layouts]);
  const byId = useMemo(
    () => new Map(layouts.map((n) => [n.id, n])),
    [layouts],
  );

  const canEdit = role === 'owner' || role === 'admin';
  const locked = (def?.runningInstances ?? 0) > 0;
  const editable = canEdit && !locked;

  const selectedNode =
    selection?.kind === 'node'
      ? def?.nodes.find((n) => n.id === selection.id)
      : null;
  const selectedEdge =
    selection?.kind === 'edge'
      ? def?.transitions.find((e) => e.id === selection.id)
      : null;

  async function refresh(next: WorkflowDetail) {
    setDef(next);
    setInfo('Saved');
  }

  async function saveNodeMeta(e: FormEvent) {
    e.preventDefault();
    if (!selectedNode || !def) return;
    setError('');
    try {
      const next = await api<WorkflowDetail>(
        `/workflows/${def.id}/nodes/${selectedNode.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: selectedNode.name,
            type: selectedNode.type,
            assignedRole: selectedNode.assignedRole,
            assignedDepartmentCode: selectedNode.assignedDepartmentCode,
            slaHours: selectedNode.slaHours,
            allowClientVisibility: selectedNode.allowClientVisibility,
            sortOrder: selectedNode.sortOrder,
          }),
        },
      );
      await refresh(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  }

  async function addNode(e: FormEvent) {
    e.preventDefault();
    if (!def) return;
    setError('');
    try {
      const next = await api<WorkflowDetail>(`/workflows/${def.id}/nodes`, {
        method: 'POST',
        body: JSON.stringify({
          key: nodeForm.key,
          name: nodeForm.name,
          type: nodeForm.type,
          assignedRole: nodeForm.assignedRole || null,
          assignedDepartmentCode: nodeForm.assignedDepartmentCode || null,
          slaHours: nodeForm.slaHours ? Number(nodeForm.slaHours) : null,
          allowClientVisibility: nodeForm.allowClientVisibility,
        }),
      });
      setNodeForm((f) => ({ ...f, key: '', name: '' }));
      await refresh(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Add node failed');
    }
  }

  async function deleteNode() {
    if (!def || !selectedNode) return;
    setError('');
    try {
      const next = await api<WorkflowDetail>(
        `/workflows/${def.id}/nodes/${selectedNode.id}`,
        { method: 'DELETE' },
      );
      setSelection(null);
      await refresh(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  async function addEdge(e: FormEvent) {
    e.preventDefault();
    if (!def) return;
    setError('');
    try {
      const next = await api<WorkflowDetail>(
        `/workflows/${def.id}/transitions`,
        {
          method: 'POST',
          body: JSON.stringify(edgeForm),
        },
      );
      await refresh(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Add edge failed');
    }
  }

  async function deleteEdge() {
    if (!def || !selectedEdge) return;
    setError('');
    try {
      const next = await api<WorkflowDetail>(
        `/workflows/${def.id}/transitions/${selectedEdge.id}`,
        { method: 'DELETE' },
      );
      setSelection(null);
      await refresh(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  async function cloneLocked() {
    if (!def) return;
    setError('');
    try {
      const copy = await api<{ id: string }>(`/workflows/${def.id}/clone`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      router.push(`/workflows/${copy.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clone failed');
    }
  }

  function patchSelectedNode(patch: Partial<BuilderNode>) {
    if (!def || !selectedNode) return;
    setDef({
      ...def,
      nodes: def.nodes.map((n) =>
        n.id === selectedNode.id ? { ...n, ...patch } : n,
      ),
    });
  }

  return (
    <DashboardShell>
      <div className="animate-rise mx-auto max-w-[1400px] space-y-6">
        <div>
          <Link href="/workflows" className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Workflows
          </Link>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-5">
            <div>
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
                {def?.name ?? '…'}
              </h1>
              <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {def ? (
                  <>
                    <span className="font-mono">{def.key}</span> · v{def.version} ·{' '}
                    {def._count.clients} clients · {def.runningInstances} running
                  </>
                ) : (
                  'Loading…'
                )}
              </p>
            </div>
            {locked && canEdit ? (
              <button
                type="button"
                onClick={cloneLocked}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
              >
                Clone to Edit
              </button>
            ) : null}
          </div>
        </div>

        {locked ? (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs font-semibold text-amber-700 dark:text-amber-300">
            Graph is locked while {def?.runningInstances} instance(s) are
            running. Clone to change nodes or transitions.
          </div>
        ) : null}
        {error ? <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p> : null}
        {info ? <p className="text-xs font-bold text-teal-600 dark:text-teal-400">{info}</p> : null}

        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 shadow-inner p-4">
          <svg
            width={size.width}
            height={size.height}
            className="min-w-full"
            role="img"
            aria-label="Workflow graph"
          >
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#0d9488" />
              </marker>
              <marker
                id="arrow-rework"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#e11d48" />
              </marker>
            </defs>
            {def?.transitions.map((edge) => {
              const from = byId.get(edge.fromNodeId);
              const to = byId.get(edge.toNodeId);
              if (!from || !to) return null;
              const selected = selection?.kind === 'edge' && selection.id === edge.id;
              const d = edgePath(from, to, edge.rework);
              const midX = (from.cx + to.cx) / 2;
              const midY = edge.rework
                ? Math.max(from.y, to.y) + from.h + 28
                : (from.cy + to.cy) / 2 - 8;
              return (
                <g
                  key={edge.id}
                  className="cursor-pointer"
                  onClick={() => setSelection({ kind: 'edge', id: edge.id })}
                >
                  <path
                    d={d}
                    fill="none"
                    stroke={edge.rework ? '#e11d48' : '#0d9488'}
                    strokeWidth={selected ? 3 : 2}
                    strokeDasharray={edge.rework ? '6 4' : undefined}
                    markerEnd={
                      edge.rework ? 'url(#arrow-rework)' : 'url(#arrow)'
                    }
                    opacity={0.85}
                  />
                  <rect
                    x={midX - 52}
                    y={midY - 10}
                    width={104}
                    height={20}
                    rx={10}
                    fill="#0f172a"
                    stroke="#1e293b"
                  />
                  <text
                    x={midX}
                    y={midY + 4}
                    textAnchor="middle"
                    className="fill-slate-200 text-[10px] font-bold"
                  >
                    {edge.action}
                    {edge.rework ? ' · rework' : ''}
                  </text>
                </g>
              );
            })}
            {layouts.map((n) => {
              const selected =
                selection?.kind === 'node' && selection.id === n.id;
              return (
                <g
                  key={n.id}
                  className="cursor-pointer"
                  onClick={() => setSelection({ kind: 'node', id: n.id })}
                >
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx={16}
                    className={clsx(
                      selected ? 'stroke-teal-500 stroke-[3]' : 'stroke-slate-800',
                    )}
                    fill="#0f172a"
                  />
                  <foreignObject x={n.x} y={n.y} width={n.w} height={n.h}>
                    <div className="flex h-full flex-col justify-between p-3.5">
                      <span
                        className={clsx(
                          'w-fit rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                          nodeTypeTone(n.type),
                        )}
                      >
                        {n.type.replace(/_/g, ' ')}
                      </span>
                      <div>
                        <div className="truncate text-xs font-bold text-white">
                          {n.name}
                        </div>
                        <div className="mt-0.5 truncate text-[10px] font-medium text-slate-400">
                          {n.assignedRole ?? 'unassigned'}
                          {n.slaHours != null ? ` · ${n.slaHours}h` : ''}
                        </div>
                      </div>
                    </div>
                  </foreignObject>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">
              {selectedNode
                ? `Node · ${selectedNode.key}`
                : selectedEdge
                  ? `Transition · ${selectedEdge.action}`
                  : 'Selection Inspector'}
            </h2>
            {!selection ? (
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                Click any node or transition arrow on the workflow canvas to inspect.
              </p>
            ) : null}

            {selectedNode ? (
              <form onSubmit={saveNodeMeta} className="space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Name
                  <input
                    value={selectedNode.name}
                    disabled={!editable}
                    onChange={(e) =>
                      patchSelectedNode({ name: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-teal-500"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Type
                  <select
                    value={selectedNode.type}
                    disabled={!editable}
                    onChange={(e) =>
                      patchSelectedNode({ type: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                  >
                    {NODE_TYPES.map((t) => (
                      <option key={t} value={t} className="dark:bg-slate-900">
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Assigned Role
                  <select
                    value={selectedNode.assignedRole ?? ''}
                    disabled={!editable}
                    onChange={(e) =>
                      patchSelectedNode({
                        assignedRole: e.target.value || null,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                  >
                    <option value="" className="dark:bg-slate-900">—</option>
                    {AGENCY_ROLES.map((r) => (
                      <option key={r} value={r} className="dark:bg-slate-900">
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Department
                  <select
                    value={selectedNode.assignedDepartmentCode ?? ''}
                    disabled={!editable}
                    onChange={(e) =>
                      patchSelectedNode({
                        assignedDepartmentCode: e.target.value || null,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                  >
                    <option value="" className="dark:bg-slate-900">—</option>
                    {DEPARTMENT_CODES.map((d) => (
                      <option key={d} value={d} className="dark:bg-slate-900">
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  SLA Hours
                  <input
                    type="number"
                    value={selectedNode.slaHours ?? ''}
                    disabled={!editable}
                    onChange={(e) =>
                      patchSelectedNode({
                        slaHours: e.target.value
                          ? Number(e.target.value)
                          : null,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-teal-500"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={selectedNode.allowClientVisibility}
                    disabled={!editable}
                    onChange={(e) =>
                      patchSelectedNode({
                        allowClientVisibility: e.target.checked,
                      })
                    }
                    className="rounded accent-teal-600"
                  />
                  Client Visible
                </label>
                {editable ? (
                  <div className="flex gap-2 pt-2">
                    <button
                      type="submit"
                      className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                    >
                      Save Node
                    </button>
                    {selectedNode.type !== 'START' &&
                    selectedNode.type !== 'END' ? (
                      <button
                        type="button"
                        onClick={deleteNode}
                        className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition-colors"
                      >
                        Delete Node
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </form>
            ) : null}

            {selectedEdge ? (
              <div className="space-y-3 text-xs">
                <p className="font-bold text-slate-900 dark:text-white">
                  {byId.get(selectedEdge.fromNodeId)?.name} →{' '}
                  {byId.get(selectedEdge.toNodeId)?.name}
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Action <strong className="text-teal-600 dark:text-teal-400 font-bold">{selectedEdge.action}</strong>
                  {selectedEdge.rework ? ' (rework path)' : ''}
                </p>
                {editable ? (
                  <button
                    type="button"
                    onClick={deleteEdge}
                    className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition-colors"
                  >
                    Delete Transition
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {editable ? (
            <div className="space-y-6">
              <form
                onSubmit={addNode}
                className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
              >
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">Add Node</h2>
                <input
                  value={nodeForm.key}
                  onChange={(e) =>
                    setNodeForm((f) => ({
                      ...f,
                      key: e.target.value.toUpperCase().replace(/\s+/g, '_'),
                    }))
                  }
                  placeholder="NODE_KEY"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 font-mono text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                  required
                />
                <input
                  value={nodeForm.name}
                  onChange={(e) =>
                    setNodeForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="Display name"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                  required
                />
                <select
                  value={nodeForm.type}
                  onChange={(e) =>
                    setNodeForm((f) => ({ ...f, type: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                >
                  {NODE_TYPES.filter((t) => t !== 'START' && t !== 'END').map(
                    (t) => (
                      <option key={t} value={t} className="dark:bg-slate-900">
                        {t}
                      </option>
                    ),
                  )}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={nodeForm.assignedRole}
                    onChange={(e) =>
                      setNodeForm((f) => ({
                        ...f,
                        assignedRole: e.target.value,
                      }))
                    }
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                  >
                    {AGENCY_ROLES.map((r) => (
                      <option key={r} value={r} className="dark:bg-slate-900">
                        {r}
                      </option>
                    ))}
                  </select>
                  <select
                    value={nodeForm.assignedDepartmentCode}
                    onChange={(e) =>
                      setNodeForm((f) => ({
                        ...f,
                        assignedDepartmentCode: e.target.value,
                      }))
                    }
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                  >
                    {DEPARTMENT_CODES.map((d) => (
                      <option key={d} value={d} className="dark:bg-slate-900">
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="number"
                  value={nodeForm.slaHours}
                  onChange={(e) =>
                    setNodeForm((f) => ({ ...f, slaHours: e.target.value }))
                  }
                  placeholder="SLA Hours"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  Add Node
                </button>
              </form>

              <form
                onSubmit={addEdge}
                className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
              >
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">
                  Add Transition
                </h2>
                <select
                  value={edgeForm.fromNodeId}
                  onChange={(e) =>
                    setEdgeForm((f) => ({ ...f, fromNodeId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                >
                  {def?.nodes.map((n) => (
                    <option key={n.id} value={n.id} className="dark:bg-slate-900">
                      {n.name}
                    </option>
                  ))}
                </select>
                <select
                  value={edgeForm.toNodeId}
                  onChange={(e) =>
                    setEdgeForm((f) => ({ ...f, toNodeId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                >
                  {def?.nodes.map((n) => (
                    <option key={n.id} value={n.id} className="dark:bg-slate-900">
                      {n.name}
                    </option>
                  ))}
                </select>
                <select
                  value={edgeForm.action}
                  onChange={(e) =>
                    setEdgeForm((f) => ({ ...f, action: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                >
                  {EDGE_ACTIONS.map((a) => (
                    <option key={a} value={a} className="dark:bg-slate-900">
                      {a}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={edgeForm.rework}
                    onChange={(e) =>
                      setEdgeForm((f) => ({ ...f, rework: e.target.checked }))
                    }
                    className="rounded accent-teal-600"
                  />
                  Rework Path
                </label>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  Add Transition
                </button>
              </form>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
              {canEdit
                ? 'Clone this workflow to edit the graph.'
                : 'Only owner/admin can edit workflow graphs.'}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
