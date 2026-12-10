import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { companyForRequest, jobFieldValues } from "./research-input";

const page = (text: string) => ({ url: "https://acme.com/a", title: "A", text });

describe("companyForRequest", () => {
    it("sends nothing without research", () => {
        assert.deepEqual(companyForRequest(undefined, 1000), { trimmed: false });
    });

    it("keeps pages that fit", () => {
        const company = { website: "https://acme.com", pages: [page("x".repeat(100))] };
        assert.deepEqual(companyForRequest(company, 1000), { company, trimmed: false });
    });

    it("cuts to the cap and says so", () => {
        const out = companyForRequest({ website: "https://acme.com", pages: [page("x".repeat(500))] }, 300);
        assert.equal(out.trimmed, true);
        assert.equal(out.company?.pages[0]?.text.length, 300);
    });

    it("omits company when no page is left", () => {
        const out = companyForRequest({ website: "https://acme.com", pages: [page("x".repeat(500))] }, 100);
        assert.deepEqual(out, { trimmed: true });
    });
});

describe("jobFieldValues", () => {
    it("cuts each value to its limit", () => {
        const values = jobFieldValues(
            { url: "u", title: "T".repeat(50), company: " Acme ", posting: "p".repeat(50) },
            { company: 120, title: 10, posting: 20 },
        );
        assert.deepEqual(values, { company: "Acme", title: "T".repeat(10), posting: "p".repeat(20) });
    });
});
