import { useState } from "react";
import type { FormEvent } from "react";
import { ApiError, api } from "./api";
import type { User } from "./api";

export type Session = { user: User; auth: string };

export function Login({ onLogin }: { onLogin: (session: Session) => void }) {
    const [register, setRegister] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const data = new FormData(event.currentTarget);
        const username = String(data.get("username")).trim();
        const password = String(data.get("password"));
        if (!/^[\x21-\x39\x3b-\x7e]+$/.test(username) || !/^[\x20-\x7e]+$/.test(password)) {
            setError("Для входа используйте латинские символы, цифры и знаки ASCII.");
            return;
        }
        const auth = `Basic ${btoa(`${username}:${password}`)}`;
        setBusy(true);
        setError("");
        try {
            if (register) {
                await api("/users/register", {
                    body: { username, password, email: data.get("email"), firstname: null },
                });
            }
            const user = await api<User>("/users/me", { auth });
            onLogin({ user, auth });
        } catch (issue) {
            setError(issue instanceof ApiError && issue.status < 500
                ? "Проверьте данные. При регистрации используйте свободный логин и почту."
                : "Сервис входа недоступен. Попробуйте снова.");
        } finally {
            setBusy(false);
        }
    }
    return <form className="login-form" onSubmit={submit}>
        {register && <label>Электронная почта <input name="email" type="email" required /></label>}
        <label>Логин <input name="username" autoComplete="username" required /></label>
        <label>Пароль <input name="password" type="password" required maxLength={72}
                             autoComplete={register ? "new-password" : "current-password"} /></label>
        {error && <p role="alert">{error}</p>}
        <button className="pill" disabled={busy}>{register ? "Создать аккаунт" : "Войти"}</button>
        <button type="button" disabled={busy} onClick={() => setRegister(!register)}>
            {register ? "Уже есть аккаунт" : "Зарегистрироваться"}
        </button>
    </form>;
}
