import { useEffect, useRef, useState } from "react";
import type { Product } from "./api";
import { api, money } from "./api";

import { Dialog } from "./Dialog";

const scenes = [
    { title: "Предметы", emphasis: "для дома.", art: "lamp",
        text: "Тёплый свет и простые формы на каждый день." },
    { title: "Детали", emphasis: "в интерьере.", art: "vase",
        text: "Ваза на столе, часы на стене и место для любимых книг." },
    { title: "На каждый", emphasis: "день.", art: "cup",
        text: "Кружка для утреннего кофе и поднос для мелочей." },
];
const art_names = ["lamp", "vase", "tray", "clock", "cup", "bookend"];

export function Art({ variant, image }: { variant: string; image?: string | null }) {
    return <span className={`product-art art-${variant}`} aria-hidden="true">
        {image ? <img src={image} alt="" /> : <span className="art-object" />}
    </span>;
}

export function Story() {
    const section = useRef<HTMLElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const controls = useRef<HTMLElement>(null);

    function jump(index: number) {
        if (!section.current || !stage.current) return;
        const top = Number.parseFloat(getComputedStyle(stage.current).top);
        const distance = section.current.offsetHeight - stage.current.offsetHeight;
        window.scrollTo({
            top: window.scrollY + section.current.getBoundingClientRect().top - top
                + distance * index / (scenes.length - 1),
        });
    }

    useEffect(() => {
        const element = section.current!;
        const panel = stage.current!;
        const buttons = Array.from(controls.current!.querySelectorAll("button"));
        const media = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 431px)");
        let frame = 0;
        function update() {
            frame = 0;
            if (!media.matches) return;
            const distance = element.offsetHeight - panel.offsetHeight;
            if (distance <= 0) return;
            const offset = parseFloat(getComputedStyle(panel).top)
                - element.getBoundingClientRect().top;
            const position = Math.max(0, Math.min(1, offset / distance)) * (scenes.length - 1);
            element.style.setProperty("--story-translation", `${position * -100}%`);
            buttons.forEach((button, index) => {
                if (index === Math.round(position)) button.setAttribute("aria-current", "true");
                else button.removeAttribute("aria-current");
            });
        }
        function schedule() {
            if (!frame) frame = requestAnimationFrame(update);
        }
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        media.addEventListener("change", schedule);
        update();
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
            media.removeEventListener("change", schedule);
        };
    }, []);

    return <section ref={section} className="story story-scroll">
        <div ref={stage} className="story-stage">
            <div className="story-window"><div className="story-track">
                {scenes.map(({ title, emphasis, art, text }, index) => {
                    const Heading = index === 0 ? "h1" : "h2";
                    return <div className="hero" key={art}>
                        <div className="hero-copy">
                            <Heading>{title}<br /><em>{emphasis}</em></Heading><p>{text}</p>
                        </div>
                        <div className="hero-art"><Art variant={art} /></div>
                    </div>;
                })}
            </div></div>
            <div className="story-footer">
                <nav ref={controls} className="story-navigation" aria-label="Разделы витрины">
                    {["Для дома", "Детали", "На каждый день"].map((name, index) =>
                        <button key={name} onClick={() => jump(index)}>{name}</button>)}
                </nav>
                <a className="pill" href="#catalog">Смотреть каталог <span>↘</span></a>
            </div>
        </div>
    </section>;
}

export function Catalog(
    { products, choose }: { products: Product[]; choose: (product: Product) => void },
) {
    const grid = useRef<HTMLUListElement>(null);
    useEffect(() => {
        if (!grid.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const observer = new IntersectionObserver(entries => {
            for (const { target, isIntersecting } of entries) {
                if (!isIntersecting) continue;
                target.classList.add("card-enter");
                observer.unobserve(target);
            }
        }, { threshold: 0.15 });
        grid.current.querySelectorAll(".product-card").forEach(card => observer.observe(card));
        return () => observer.disconnect();
    }, [products]);

    return <>
        <div className="section-heading"><h2>Каталог</h2><span>{products.length}</span></div>
        {!products.length && <p>В каталоге пока нет товаров.</p>}
        <ul className="product-grid" ref={grid}>
            {products.map((product, index) => <li key={product.id}>
                <button type="button" className="product-card" onClick={() => choose(product)}
                        aria-haspopup="dialog">
                    <Art variant={art_names[index % art_names.length]} image={product.image_url} />
                    <span className="card-information">
                        <span className="product-name">{product.name}</span>
                        <span className="product-price">{money.format(product.price)}</span>
                    </span>
                </button>
            </li>)}
        </ul>
    </>;
}


export function useCatalog() {
    const [products, setProducts] = useState<Product[]>();
    const [catalogError, setCatalogError] = useState(false);
    const [catalogVersion, setCatalogVersion] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setCatalogError(false);
        api<Product[]>("/products/", {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
        }).then(setProducts).catch(() => {
            if (!controller.signal.aborted) setCatalogError(true);
        });
        return () => controller.abort();
    }, [catalogVersion]);

    return { products, catalogError, reload: () => setCatalogVersion(value => value + 1) };
}

export function Store({ catalog, choose }: {
    catalog: ReturnType<typeof useCatalog>; choose: (product: Product) => void;
}) {
    const { products, catalogError, reload } = catalog;
    return <main><Story /><section id="catalog" className="shell catalog">
        {products && <Catalog products={products} choose={choose} />}
        {catalogError ? <p role="alert">Каталог недоступен.{" "}
            <button onClick={reload}>Повторить</button></p>
            : !products && <p role="status">Загружается каталог…</p>}
    </section></main>;
}

export function ProductDialog({ product, close, add }: {
    product: Product; close: () => void; add: () => void;
}) {
    return <Dialog label={product.name} close={close}>
        <div className="product-detail">
            <button className="close-button detail-close" aria-label="Закрыть карточку"
                    onClick={close}>×</button>
            <div className="detail-art"><Art variant="lamp" image={product.image_url} /></div>
            <div className="detail-copy">
                <h2>{product.name}</h2><p className="detail-description">{product.description}</p>
                <p className="detail-price">{money.format(product.price)}</p>
                <button className="pill" onClick={add}>В корзину</button>
            </div>
        </div>
    </Dialog>;
}
