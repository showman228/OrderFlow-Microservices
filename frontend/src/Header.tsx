import { useEffect, useRef, useState } from "react";

export function Header({ count, openCart }: { count: number; openCart: () => void }) {
    const header = useRef<HTMLElement>(null);
    const [showSideNav, setShowSideNav] = useState(false);

    useEffect(() => {
        const element = header.current!;
        const observer = new IntersectionObserver(([entry]) => {
            setShowSideNav(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return <>
        <header ref={header} className="site-header"><div className="shell header-inner">
            <a className="wordmark" href="/#top">OrderFlow<span aria-hidden="true">.</span></a>
            <nav aria-label="Основная навигация"><a href="/#catalog">Каталог</a>
                <a href="/#/account">Кабинет</a></nav>
            <button className="cart-toggle" onClick={openCart} aria-haspopup="dialog">
                Корзина <span>{count}</span>
            </button>
        </div></header>

        {showSideNav && <nav className="side-nav" aria-label="Быстрая навигация">
            <a href="/#catalog" aria-label="Каталог" title="Каталог">
                <span className="nav-icon nav-icon-catalog" aria-hidden="true" />
                <span className="nav-label">Каталог</span>
            </a>
            <a href="/#/account" aria-label="Кабинет" title="Кабинет">
                <span className="nav-icon nav-icon-account" aria-hidden="true" />
                <span className="nav-label">Кабинет</span>
            </a>
            <button className="side-cart" onClick={openCart} aria-haspopup="dialog"
                    aria-label={`Корзина, товаров: ${count}`} title="Корзина">
                <span className="nav-icon nav-icon-cart" aria-hidden="true" />
                <span className="nav-count" aria-hidden="true">{count}</span>
                <span className="nav-label">Корзина</span>
            </button>
        </nav>}
    </>;
}
