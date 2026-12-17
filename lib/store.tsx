"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AppData, Transaction } from "./types";
import { demoData } from "./demo";
import { inPeriod } from "./format";

const KEY = "vatdrawer:v1";

interface Store {
  ready: boolean;
  data: AppData;
  periodTx: Transaction[];
  update: (fn: (d: AppData) => AppData) => void;
  updateTx: (id: string, patch: Partial<Transaction>) => void;
  resetDemo: () => void;
  toast: (msg: string) => void;
  toastMsg: string;
}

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
    <Ctx.Provider value={{ ready, data, periodTx, update, updateTx, resetDemo, toast, toastMsg }}>{children}</Ctx.Provider>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("StoreProvider 필요");
  return s;
}
