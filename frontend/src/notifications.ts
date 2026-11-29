import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { OrderNotification } from "./api";

type Status = "created" | "paid";
type Watch = { orderId: number; status: Status };
const POLL_MS = 1_000;
const WATCH_MS = 30_000;
const TOAST_MS = 10_000;

export function useNotifications(auth?: string) {
    const [toasts, setToasts] = useState<OrderNotification[]>([]);
    const [missed, setMissed] = useState<Watch[]>([]);
    const seen = useRef(new Set<number>());
    const completed = useRef(new Set<string>());
    const watches = useRef(new Map<string, AbortController>());
    const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

    useEffect(() => {
        setToasts([]);
        setMissed([]);
        return () => {
            for (const controller of watches.current.values()) controller.abort();
            for (const timer of timers.current.values()) clearTimeout(timer);
            watches.current.clear();
            timers.current.clear();
            seen.current.clear();
            completed.current.clear();
        };
    }, [auth]);

    const watch = useCallback((orderId: number, status: Status) => {
        const key = `${orderId}:${status}`;
        if (!auth || watches.current.has(key) || completed.current.has(key)) return;
        const controller = new AbortController();
        watches.current.set(key, controller);
        setMissed(items => items.filter(item => item.orderId !== orderId || item.status !== status));
        const deadline = Date.now() + WATCH_MS;

        async function poll() {
            while (!controller.signal.aborted && Date.now() < deadline) {
                const signal = AbortSignal.any([
                    controller.signal,
                    AbortSignal.timeout(Math.max(1, Math.min(4_000, deadline - Date.now()))),
                ]);
                const records = await api<OrderNotification[]>(
                    `/store/notifications?order_id=${orderId}`, { auth, signal },
                ).catch(() => []);
                if (controller.signal.aborted) return;
                const entry = records.find(record => record.status === status);
                if (entry) {
                    completed.current.add(key);
                    if (!seen.current.has(entry.id)) {
                        seen.current.add(entry.id);
                        setToasts(items => [...items, entry]);
                        timers.current.set(entry.id, setTimeout(() => {
                            setToasts(items => items.filter(item => item.id !== entry.id));
                            timers.current.delete(entry.id);
                        }, TOAST_MS));
                    }
                    return;
                }
                await new Promise(resolve => setTimeout(resolve, POLL_MS));
            }
            if (!controller.signal.aborted) setMissed(items => [...items, { orderId, status }]);
        }
        void poll().finally(() => {
            if (watches.current.get(key) === controller) watches.current.delete(key);
        });
    }, [auth]);

    return { toasts, missed, watch };
}
