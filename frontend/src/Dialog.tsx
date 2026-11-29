import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

export function Dialog({ label, drawer, close, children }: {
    label: string; drawer?: boolean; close: () => void; children: ReactNode;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const element = dialog.current!;
        element.showModal();
        return () => element.close();
    }, []);
    return <dialog ref={dialog} aria-label={label} className={drawer ? "cart-drawer" : "product-dialog"}
                   onCancel={event => { event.preventDefault(); close(); }}>
        {children}
    </dialog>;
}
