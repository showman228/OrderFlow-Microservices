import { useEffect, useRef, useState } from "react";

import { Account, useOrderHistory } from "./Account";
import { ApiError, api } from "./api";
import type { Order, Product } from "./api";
import { CartDrawer, CartPanel, useCart } from "./Cart";
import { Checkout } from "./Checkout";
import { Header } from "./Header";
import { Login } from "./Login";
import type { Session } from "./Login";
import { useNotifications } from "./notifications";
import { navigate, route } from "./routes";
import { ProductDialog, Store, useCatalog } from "./Store";

export function App() {
    const [screen, setScreen] = useState(() => route(location.pathname, location.hash));
    const [session, setSession] = useState<Session>();
    const [product, setProduct] = useState<Product>();
    const [drawer, setDrawer] = useState(false);
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState("");
    const [unknownOrder, setUnknownOrder] = useState(false);
    const creatingRef = useRef(false);
    const { toasts, missed, watch } = useNotifications(session?.auth);
    const catalog = useCatalog();
    const history = useOrderHistory(session, screen);
    const basket = useCart();

    useEffect(() => {
        function sync() {
            setDrawer(false);
            setProduct(undefined);
            setScreen(route(location.pathname, location.hash));
        }
        window.addEventListener("hashchange", sync);
        window.addEventListener("popstate", sync);
        return () => {
            window.removeEventListener("hashchange", sync);
            window.removeEventListener("popstate", sync);
        };
    }, []);

    useEffect(() => {
        if (screen.screen === "store" && location.hash === "#catalog") {
            document.querySelector("#catalog")?.scrollIntoView();
        } else {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [screen]);

    function change_quantity(id: number, step: number) {
        if (!creatingRef.current) basket.update(id, step);
    }

    function clear_order_error() {
        setUnknownOrder(false);
        setCreateError("");
    }

    function sign_out() {
        setSession(undefined);
        history.clear();
        clear_order_error();
    }

    async function place_order() {
        setDrawer(false);
        if (!session) {
            navigate("/account");
            return;
        }
        const { items } = basket.cart;
        if (creatingRef.current || unknownOrder || !items.length) return;
        creatingRef.current = true;
        setCreating(true);
        setCreateError("");
        try {
            const order = await api<Order>("/store/orders", {
                auth: session.auth,
                body: { items: items.map(({ product_id, quantity }) => ({ product_id, quantity })) },
            });
            basket.clear();
            navigate(`/checkout/${order.id}`);
            watch(order.id, "created");
        } catch (issue) {
            const ambiguous = !(issue instanceof ApiError) || issue.status >= 500;
            setUnknownOrder(ambiguous);
            setCreateError(ambiguous
                ? "Подтверждение не получено. Проверьте историю перед повторным оформлением."
                : "Заказ отклонён. Проверьте корзину и данные входа.");
            history.reload();
            navigate("/account");
        } finally {
            creatingRef.current = false;
            setCreating(false);
        }
    }

    const cartPanel = <CartPanel cart={basket.cart} quantities={basket.quantities}
        update={change_quantity} checkout={place_order} busy={creating || unknownOrder}
        ready={basket.ready} error={basket.cartError} reload={basket.reload} />;

    function render_page() {
        if (screen.screen === "missing") {
            return <><h1>404 · Страница не найдена</h1><p><a href="/#catalog">В каталог →</a></p></>;
        }
        if (!session) {
            return <>
                <h1>Вход в личный кабинет</h1><Login onLogin={setSession} />
                <h2>Моя корзина</h2>{cartPanel}
            </>;
        }
        if (screen.screen === "checkout") {
            return <Checkout key={screen.orderId} orderId={screen.orderId!}
                auth={session.auth} watch={watch} />;
        }
        return <Account user={session.user} basket={cartPanel} orders={history.orders}
            historyError={history.historyError} reload={history.reload} creating={creating}
            signOut={sign_out} createError={createError} unknownOrder={unknownOrder}
            confirmHistory={clear_order_error} />;
    }

    return <>
        <Header count={basket.count} openCart={() => setDrawer(true)} />
        <div className="page-content">
            {screen.screen === "store" ? <Store catalog={catalog} choose={setProduct} />
                : <main className="shell account-page">{render_page()}</main>}

            <footer className="shell site-footer">
                <a className="wordmark" href="/#top">OrderFlow.</a>
                <a href="/#top">На главную ↑</a>
            </footer>
        </div>
        {product && <ProductDialog product={product} close={() => setProduct(undefined)} add={() => {
            change_quantity(product.id, 1);
            setProduct(undefined);
            setDrawer(true);
        }} />}
        {drawer && <CartDrawer close={() => setDrawer(false)}>{cartPanel}</CartDrawer>}
        <div className="notifications" aria-live="polite">
            {toasts.map(toast => <div className="notification-toast" key={toast.id}>{toast.message}</div>)}
        </div>
        {!!missed.length && <aside className="shell notification-retry">
            {missed.map(({ orderId, status }) => <p key={`${orderId}:${status}`}>
                Уведомление по заказу №{orderId} пока недоступно.{" "}
                <button onClick={() => watch(orderId, status)}>Проверить доставку</button>
            </p>)}
        </aside>}
    </>;
}
