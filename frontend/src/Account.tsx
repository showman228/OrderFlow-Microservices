import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api, money } from "./api";
import type { Order } from "./api";
import type { Session } from "./Login";
import type { Route } from "./routes";

export function useOrderHistory(session: Session | undefined, screen: Route) {
    const [orders, setOrders] = useState<Order[]>();
    const [historyError, setHistoryError] = useState(false);
    const [historyVersion, setHistoryVersion] = useState(0);

    useEffect(() => {
        if (!session || screen.screen !== "account") return;
        const controller = new AbortController();
        setHistoryError(false);
        setOrders(undefined);
        api<Order[]>("/store/orders", {
            auth: session.auth,
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
        }).then(result => {
            if (!controller.signal.aborted) {
                setOrders(result.sort((first, second) => second.id - first.id));
            }
        })
            .catch(() => { if (!controller.signal.aborted) setHistoryError(true); });
        return () => controller.abort();
    }, [session, screen, historyVersion]);

    return {
        orders, historyError, clear: () => setOrders(undefined),
        reload: () => setHistoryVersion(value => value + 1),
    };
}

export function Account({ user, basket, orders, historyError, reload, creating, signOut,
    createError, unknownOrder, confirmHistory }: {
    user: Session["user"]; basket: ReactNode; orders?: Order[]; historyError: boolean;
    reload: () => void; creating: boolean; signOut: () => void; createError: string;
    unknownOrder: boolean; confirmHistory: () => void;
}) {
    return <>
        <h1>Личный кабинет</h1>
        <p>{user.firstname || user.username}{" "}
            <button disabled={creating} onClick={signOut}>Выйти</button></p>
        {createError && <p role="alert">{createError}</p>}
        {unknownOrder && orders && !historyError &&
            <button onClick={confirmHistory}>Я проверил историю</button>}
        <div className="account-columns">
            <section><h2>Моя корзина</h2>{basket}</section>
            <section><h2>История заказов</h2>
                {historyError ? <p role="alert">История недоступна.{" "}
                    <button onClick={reload}>Повторить</button></p>
                    : !orders ? <p role="status">Загружается история…</p>
                        : orders.length ? <ul className="order-list">
                            {orders.map(order => <li key={order.id}>
                                <a href={`#/checkout/${order.id}`}>Заказ №{order.id}</a>
                                <span>{money.format(order.total_price)} · {order.status === "paid"
                                    ? "Оплачен" : order.status === "pending"
                                        ? "Ожидает оплаты" : order.status}</span>
                                <small>{order.items.map(item =>
                                    `${item.product_name} × ${item.quantity}`).join(", ")}</small>
                            </li>)}
                        </ul> : <p>Заказов пока нет.</p>}
            </section>
        </div>
    </>;
}
