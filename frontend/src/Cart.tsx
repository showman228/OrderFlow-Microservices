import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api, is_missing, money } from "./api";
import type { Cart, Quantities } from "./api";
import { Dialog } from "./Dialog";
import { Art } from "./Store";

const EMPTY_CART: Cart = { items: [], total: 0 };

export function useCart() {
    const [quantities, setQuantities] = useState<Quantities>({});
    const [cartResult, setCartResult] = useState<{ source: Quantities; cart: Cart }>();
    const [cartError, setCartError] = useState("");
    const [cartVersion, setCartVersion] = useState(0);
    const ready = cartResult?.source === quantities;
    const cart = cartResult?.source === quantities ? cartResult.cart : EMPTY_CART;

    useEffect(() => {
        const controller = new AbortController();
        setCartError("");
        if (Object.keys(quantities).length) {
            api<Cart>("/cart/details", {
                body: { cart_data: quantities },
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
            }).then(result => {
                if (!controller.signal.aborted) setCartResult({ source: quantities, cart: result });
            }).catch(issue => {
                if (!controller.signal.aborted) setCartError(is_missing(issue)
                    ? "Один из товаров больше недоступен." : "Сервис корзины недоступен.");
            });
        }
        return () => controller.abort();
    }, [quantities, cartVersion]);

    function update(id: number, step: number) {
        setQuantities(current => {
            const next = { ...current };
            const quantity = (next[id] ?? 0) + step;
            if (quantity <= 0) delete next[id];
            else next[id] = quantity;
            return next;
        });
    }

    return {
        cart, quantities, ready, cartError, update,
        clear: () => setQuantities({}),
        reload: () => setCartVersion(value => value + 1),
        count: Object.values(quantities).reduce((sum, value) => sum + value, 0),
    };
}

export function CartPanel({ cart, quantities, update, checkout, busy, ready, error, reload }: {
    cart: Cart; quantities: Quantities; update: (id: number, step: number) => void;
    checkout: () => void; busy: boolean; ready: boolean; error: string; reload: () => void;
}) {
    return <>
        {error && <p role="alert">{error} <button onClick={reload}>Обновить корзину</button></p>}
        {!Object.keys(quantities).length && <p>Корзина пока пуста.</p>}
        <ul className="cart-lines">{Object.entries(quantities).map(([key, quantity]) => {
            const id = Number(key);
            const item = cart.items.find(line => line.product_id === id);
            const name = item?.product_name ?? `Товар №${id}`;
            return <li className="cart-line" key={id}>
                <div className="cart-art"><Art variant="tray" /></div>
                <div className="cart-line-info">
                    <p>{name}</p>{item && <strong>{money.format(item.subtotal)}</strong>}
                    <div className="quantity">
                        <button disabled={busy} aria-label={`Уменьшить количество: ${name}`}
                                onClick={() => update(id, -1)}>−</button>
                        <span>{quantity}</span>
                        <button disabled={busy} aria-label={`Увеличить количество: ${name}`}
                                onClick={() => update(id, 1)}>+</button>
                    </div>
                </div>
            </li>;
        })}</ul>
        {Object.keys(quantities).length > 0 && <div className="cart-actions">
            <strong>{ready ? `Итого ${money.format(cart.total)}` : "Сумма уточняется"}</strong>
            <button className="pill" disabled={busy || !ready} onClick={checkout}>Оформить заказ</button>
        </div>}
    </>;
}

export function CartDrawer({ close, children }: { close: () => void; children: ReactNode }) {
    return <Dialog label="Корзина" drawer close={close}>
        <div className="drawer-body">
            <div className="drawer-header"><h2>Корзина</h2>
                <button className="close-button" aria-label="Закрыть корзину"
                        onClick={close}>×</button></div>
            <div className="drawer-content">{children}</div>
            <a className="drawer-account" href="#/account" onClick={close}>
                В личный кабинет →
            </a>
        </div>
    </Dialog>;
}
