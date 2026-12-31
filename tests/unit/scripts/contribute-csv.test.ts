import assert from "node:assert/strict";
import { test } from "node:test";

import { batchesBySite, jobFromRow, parseCsv } from "../../../scripts/db/contribute-csv";

test("reads a Find jobs elsewhere export: BOM, quotes, commas and quotes inside fields", () => {
    const text = '\uFEFFTitle,Company,Location\r\n"Dev, Senior","Acme ""Labs""","Cairo, Egypt"\r\nQA,Beta,\r\n';
    assert.deepEqual(parseCsv(text), [
        { Title: "Dev, Senior", Company: 'Acme "Labs"', Location: "Cairo, Egypt" },
        { Title: "QA", Company: "Beta", Location: "" },
    ]);
});

test("a field may hold a line break", () => {
    assert.deepEqual(parseCsv('Title,Company\n"Line one\nline two",Acme\n'), [{ Title: "Line one\nline two", Company: "Acme" }]);
});

test("a row becomes a job: empty cells are null", () => {
    assert.deepEqual(
        jobFromRow({ Title: "Dev", Company: "", Location: "Cairo", Posted: "4 days ago", Salary: "", Site: "bayt", Link: "https://bayt.com/1" }),
        { site: "bayt", job: { title: "Dev", company: null, location: "Cairo", url: "https://bayt.com/1", postedAt: "4 days ago", salary: null } },
    );
});

test("jobs go in batches of at most 100, one site each", () => {
    const rows = [
        ...Array.from({ length: 150 }, (_, i) => ({ site: "bayt", job: { title: `D${i}`, company: "A", location: null, url: `https://b/${i}`, postedAt: null, salary: null } })),
        { site: "indeed", job: { title: "X", company: "B", location: null, url: "https://i/1", postedAt: null, salary: null } },
    ];
    const batches = batchesBySite(rows);
    assert.deepEqual(batches.map((b) => [b.site, b.jobs.length]), [["bayt", 100], ["bayt", 50], ["indeed", 1]]);
});
