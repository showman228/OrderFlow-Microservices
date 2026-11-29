export type Route = { screen: "store" | "account" | "checkout" | "missing"; orderId?: number };

export function route(pathname: string, hash: string): Route {
    const path = hash.startsWith("#/") ? hash.slice(1) : pathname;
    if (path === "/") return { screen: "store" };
    if (path === "/account") return { screen: "account" };
    const checkout = /^\/checkout\/([1-9]\d*)$/.exec(path);
    if (checkout && Number.isSafeInteger(Number(checkout[1]))) {
        return { screen: "checkout", orderId: Number(checkout[1]) };
    }
    return { screen: "missing" };
}

export function navigate(path: string) {
    history.pushState(null, "", `/#${path}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
}
