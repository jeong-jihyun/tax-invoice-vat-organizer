"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AppData, Transaction } from "./types";
import { demoData } from "./demo";
import { inPeriod } from "./format";
import { markDuplicates, sameTx } from "./dedupe";
import { deleteFile } from "./files";

const KEY = "vatdrawer:v1";

interface Store {
  ready: boolean;
  data: AppData;
  periodTx: Transaction[];
  update: (fn: (d: AppData) => AppData) => void;
  updateTx: (id: string, patch: Partial<Transaction>) => void;
  addTx: (t: NewTx) => string;
  deleteTx: (id: string) => void;
  addMany: (txs: NewTx[]) => { added: number; skipped: number; flagged: number };
  resetDemo: () => void;
  toast: (msg: string) => void;
  toastMsg: string;
}

type NewTx = Omit<Transaction, "id" | "createdAt" | "updatedAt">;
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));

const Ctx = createContext<Store | null>(null);

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as AppData;
      if (d && d.version === 1 && Array.isArray(d.transactions)) return d;
    }
  } catch {
    /* 저장소 접근 불가 시 예시 데이터로 시작 */
  }
  return demoData();
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData>(demoData);
  const [toastMsg, setToastMsg] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setData(load());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* 용량 초과 등 — 6단계 백업 기능에서 안내 */
    }
  }, [data, ready]);

  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);
  const updateTx = useCallback(
    (id: string, patch: Partial<Transaction>) =>
      setData((d) => ({
        ...d,
        transactions: d.transactions.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: Date.now() } : t)),
      })),
    []
  );
  const dataRef = useRef(data);
  dataRef.current = data;
  const addTx = useCallback((t: NewTx) => {
    const id = newId();
    const now = Date.now();
    setData((d) => ({ ...d, transactions: markDuplicates([...d.transactions, { ...t, id, createdAt: now, updatedAt: now }], new Set([id])) }));
    return id;
  }, []);
  const addMany = useCallback((txs: NewTx[]) => {
    const cur = dataRef.current.transactions;
    const now = Date.now();
    const fresh: Transaction[] = [];
    let skipped = 0;
    for (const t of txs) {
      if (cur.some((o) => sameTx(t, o)) || fresh.some((o) => sameTx(t, o))) { skipped++; continue; }
      fresh.push({ ...t, id: newId(), createdAt: now, updatedAt: now });
    }
    const merged = markDuplicates([...cur, ...fresh], new Set(fresh.map((f) => f.id)));
    const flagged = merged.filter((t, i) => (t.flags?.includes("중복 의심") ?? false) && !((i < cur.length ? cur[i] : null)?.flags?.includes("중복 의심") ?? false)).length;
    dataRef.current = { ...dataRef.current, transactions: merged };
    setData((d) => ({ ...d, transactions: merged }));
    return { added: fresh.length, skipped, flagged };
  }, []);
  const deleteTx = useCallback((id: string) => {
    dataRef.current.transactions.find((t) => t.id === id)?.attachments?.forEach((a) => deleteFile(a.id));
    setData((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) }));
  }, []);
  const resetDemo = useCallback(() => setData(demoData()), []);
  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastMsg(""), 2600);
  }, []);

  const periodTx = useMemo(
    () => data.transactions.filter((t) => inPeriod(t, data.period)).sort((a, b) => b.date.localeCompare(a.date)),
    [data]
  );

  return (
    <Ctx.Provider value={{ ready, data, periodTx, update, updateTx, addTx, addMany, deleteTx, resetDemo, toast, toastMsg }}>{children}</Ctx.Provider>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("StoreProvider 필요");
  return s;
}
