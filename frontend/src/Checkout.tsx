import { useEffect, useRef, useState } from "react";
import { api, is_missing, money } from "./api";
import type { Payment } from "./api";

export function Checkout({ orderId, auth, watch }: {
    orderId: number; auth: string; watch: (id: number, status: "created" | "paid") => void;
}) {
    const [payment, setPayment] = useState<Payment>();
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [version, setVersion] = useState(0);
    const running = useRef(false);
    const awaitingConfirmation = useRef(false);
    const scope = useRef<AbortController>(null);

    useEffect(() => {
        const controller = new AbortController();
        scope.current = controller;
        return () => controller.abort();
    }, []);

    async function lookup(signal?: AbortSignal) {
        return api<Payment>(`/store/payments/orders/${orderId}`, { auth, signal });
    }
    useEffect(() => {
        const controller = new AbortController();
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]);
        lookup(signal).catch(issue => {
            if (!is_missing(issue)) throw issue;
            return api<Payment>(`/store/orders/${orderId}/payment`, { auth, body: {}, signal });
        }).then(result => {
            if (controller.signal.aborted) return;
            setPayment(result);
            setError("");
            if (result.status === "paid" && awaitingConfirmation.current) {
                awaitingConfirmation.current = false;
                watch(orderId, "paid");
            }
        }).catch(issue => {
            if (controller.signal.aborted) return;
            setError(is_missing(issue)
                ? "Заказ не найден."
                : "Сервис оплаты недоступен. Обновите статус перед повторной попыткой.");
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [auth, orderId, version, watch]);

    useEffect(() => {
        if (payment?.status !== "processing" || busy || loading || error) return;
        const timer = setTimeout(() => setVersion(value => value + 1), 2_000);
        return () => clearTimeout(timer);
    }, [payment, busy, loading, error, version]);

    async function buy() {
        if (running.current || payment?.status !== "pending") return;
        running.current = true;
        awaitingConfirmation.current = true;
        setBusy(true);
        setError("");
        const signal = AbortSignal.any([scope.current!.signal, AbortSignal.timeout(20_000)]);
        try {
            const current = await lookup(signal);
            const result = current.status === "pending"
                ? await api<Payment>(`/store/payments/${current.id}/pay`, { auth, body: {}, signal })
                : current;
            setPayment(result);
            if (result.status === "paid") {
                awaitingConfirmation.current = false;
                watch(orderId, "paid");
            }
        } catch {
            if (scope.current?.signal.aborted) return;
            setPayment(undefined);
            setError("Ответ об оплате не получен. Проверяем статус платежа.");
            setLoading(true);
            setVersion(value => value + 1);
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    return <>
        <h1>Заказ №{orderId}</h1>
        {error && <p role="alert">{error}</p>}
        {loading && <p role="status">Проверяем статус платежа…</p>}
        {payment && <p><strong>{money.format(payment.amount)}</strong></p>}
        {!loading && payment?.status === "pending" && <>
            <p>Ожидает оплаты. Учебный платёж.</p>
            <button className="pill" disabled={busy} onClick={buy}>Купить</button>
        </>}
        {payment?.status === "paid" && <p role="status">Заказ оплачен.</p>}
        {payment && ["failed", "cancelled"].includes(payment.status) && <p>Платёж не завершён.</p>}
        {(busy || payment?.status === "processing") &&
            <aside className="payment-wait" role="status"><strong>Ожидаем оплату</strong>
                <p>Проверяем подтверждение платежа…</p></aside>}
        <p><a href="#/account">← В личный кабинет</a></p>
        {error && <button disabled={busy || loading} onClick={() => {
            setLoading(true);
            setVersion(value => value + 1);
        }}>Обновить статус</button>}
    </>;
}
