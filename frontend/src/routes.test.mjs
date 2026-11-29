import assert from "node:assert/strict";
import { test } from "node:test";
import { route } from "./routes.ts";

test("catalog anchors preserve the storefront", () => {
    assert.equal(route("/", "#catalog").screen, "store");
});

test("account and payment support direct URLs and hash navigation", () => {
    assert.deepEqual(route("/checkout/18", ""), { screen: "checkout", orderId: 18 });
    assert.equal(route("/", "#/account").screen, "account");
});

test("invalid or unknown frontend routes display the not-found screen", () => {
    for (const pathname of ["/checkout/-1", "/checkout/0", "/checkout/9007199254740993", "/missing"]) {
        assert.equal(route(pathname, "").screen, "missing");
    }
    assert.equal(route("/", "#/unknown").screen, "missing");
});
