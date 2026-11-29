export interface Product {
    id: number;
    name: string;
    description: string;
    price: number;
    category_id: number;
    image_url: string | null;
}

export interface User { id: number; username: string; firstname: string | null }
export interface OrderItem { product_id: number; product_name: string; quantity: number }
export interface Order {
    id: number;
    total_price: number;
    status: string;
    created_at: string;
    items: OrderItem[];
}
export interface Payment { id: number; amount: number; status: string }
export interface OrderNotification {
    id: number;
    status: string;
    message: string;
}
export interface CartLine extends OrderItem { subtotal: number }
export interface Cart { items: CartLine[]; total: number }
export type Quantities = Record<number, number>;

export class ApiError extends Error {
    constructor(public status: number) {
        super(`HTTP ${status}`);
    }
}

export async function api<T>(
    path: string, options: { auth?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
    const headers = new Headers();
    if (options.auth) headers.set("Authorization", options.auth);
    if (options.body !== undefined) headers.set("Content-Type", "application/json");
    const response = await fetch(`/api${path}`, {
        method: options.body === undefined ? "GET" : "POST",
        headers, body: JSON.stringify(options.body),
        signal: options.signal ?? AbortSignal.timeout(20_000),
        cache: "no-store",
    });
    if (!response.ok) throw new ApiError(response.status);
    return response.json() as Promise<T>;
}

export const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" });

export function is_missing(error: unknown) {
    return error instanceof ApiError && error.status === 404;
}
