import { secureStorage } from './secureStorage';
import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { isNetworkError } from './net';
import { flushClinicPush, isAlertPressure } from './push';
import { supabase } from './supabase';

// Writes made without internet wait here and are sent, in order, as soon as
// the connection comes back. Rows carry client-generated ids so a retried
// insert never creates a duplicate.
export type QueuedOp =
  | { id: string; kind: 'insert'; table: string; row: Record<string, unknown> & { id: string }; createdAt: number }
  | { id: string; kind: 'delete'; table: string; rowId: string; createdAt: number }
  | { id: string; kind: 'update'; table: string; rowId: string; patch: Record<string, unknown>; createdAt: number };

type NewOp =
  | { kind: 'insert'; table: string; row: Record<string, unknown> & { id: string } }
  | { kind: 'delete'; table: string; rowId: string }
  | { kind: 'update'; table: string; rowId: string; patch: Record<string, unknown> };

let userId: string | null = null;
let queue: QueuedOp[] = [];
let flushing = false;
const listeners = new Set<(q: QueuedOp[]) => void>();

const storageKey = () => `ritmo.queue.${userId}`;
const emit = () => listeners.forEach((l) => l(queue));

// A very high reading makes the database queue an alert for the doctor;
// ask the server to send it right away instead of at the next clinic action.
function alertsDoctor(op: NewOp) {
  return op.kind === 'insert' && op.table === 'pressure_readings' && isAlertPressure(op.row.systolic, op.row.diastolic);
}

async function persist() {
  if (!userId) return;
  try {
    await secureStorage.setItem(storageKey(), JSON.stringify(queue));
  } catch {}
}

/** Loads the queue of the signed-in user (call on sign-in / app start). */
export async function initQueue(id: string | null) {
  userId = id;
  queue = [];
  if (id) {
    try {
      const raw = await secureStorage.getItem(storageKey());
      queue = raw ? JSON.parse(raw) : [];
    } catch {
      queue = [];
    }
  }
  emit();
}

export function newId() {
  return Crypto.randomUUID();
}

export async function enqueue(op: NewOp) {
  // Deleting a row that was never sent: just drop both.
  if (op.kind === 'delete') {
    const pendingInsert = queue.find((q) => q.kind === 'insert' && q.table === op.table && q.row.id === op.rowId);
    if (pendingInsert) {
      queue = queue.filter((q) => !(q.table === op.table && ((q.kind === 'insert' && q.row.id === op.rowId) || (q.kind !== 'insert' && q.rowId === op.rowId))));
      await persist();
      emit();
      return;
    }
  }
  queue = [...queue, { ...op, id: newId(), createdAt: Date.now() } as QueuedOp];
  await persist();
  emit();
}

/** Sends pending writes. Stops at the first network failure; drops writes the server rejects. */
export async function flushQueue(): Promise<number> {
  if (flushing || !userId || queue.length === 0) return 0;
  flushing = true;
  let sent = 0;
  let alert = false;
  try {
    while (queue.length) {
      const op = queue[0];
      let error: { message: string; code?: string } | null = null;
      if (op.kind === 'insert') ({ error } = await supabase.from(op.table).insert(op.row));
      else if (op.kind === 'delete') ({ error } = await supabase.from(op.table).delete().eq('id', op.rowId));
      else ({ error } = await supabase.from(op.table).update(op.patch).eq('id', op.rowId));

      if (error && isNetworkError(error)) break;
      if (error && error.code !== '23505') console.warn('[queue] dropped write rejected by server', op.table, error.message);
      if (!error && alertsDoctor(op)) alert = true;
      queue = queue.slice(1);
      sent++;
      await persist();
      emit();
    }
  } catch (e) {
    if (!isNetworkError(e)) console.warn('[queue] flush failed', e);
  } finally {
    flushing = false;
    if (alert) flushClinicPush();
  }
  return sent;
}

export function useQueue() {
  const [q, setQ] = useState<QueuedOp[]>(queue);
  useEffect(() => {
    listeners.add(setQ);
    setQ(queue);
    return () => {
      listeners.delete(setQ);
    };
  }, []);
  return q;
}

/** Writes now if possible, otherwise queues. Returns 'sent' | 'queued' | an error message. */
export async function writeOrQueue(op: NewOp): Promise<'sent' | 'queued' | { error: string }> {
  let error: { message: string } | null = null;
  try {
    if (op.kind === 'insert') ({ error } = await supabase.from(op.table).insert(op.row));
    else if (op.kind === 'delete') ({ error } = await supabase.from(op.table).delete().eq('id', op.rowId));
    else ({ error } = await supabase.from(op.table).update(op.patch).eq('id', op.rowId));
  } catch (e) {
    error = { message: String((e as Error)?.message ?? e) };
  }
  if (!error) {
    if (alertsDoctor(op)) flushClinicPush();
    return 'sent';
  }
  if (isNetworkError(error)) {
    await enqueue(op);
    return 'queued';
  }
  return { error: error.message };
}

/** Keeps the queue tied to the signed-in user and flushes it whenever the app is online. */
export function useQueueSync(currentUserId: string | null, online: boolean) {
  useEffect(() => {
    initQueue(currentUserId).then(() => flushQueue());
  }, [currentUserId]);
  useEffect(() => {
    if (online) flushQueue();
  }, [online]);
}
