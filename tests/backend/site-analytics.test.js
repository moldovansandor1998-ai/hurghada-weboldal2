import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { analyticsInput, analyticsDevice } from "../../server/site-analytics.js";
import { analyticsPaths } from "../../server/site-analytics-paths.js";
import { indexablePaths } from "../../src/lib/seo";
import { classifySource } from "../../src/lib/siteAnalytics";

const id = "12345678-1234-4234-8234-123456789001";
const visit = "12345678-1234-4234-8234-123456789002";
const headers = { origin: "https://www.hurghadaprogramok.hu", "content-type": "application/json", "user-agent": "Mozilla/5.0 iPhone", "sec-fetch-site": "same-origin", "x-vercel-ip-country": "HU" };
const body = { id, visit, path: "/program/super-safari", source: "Facebook", seconds: 0, open: true, whatsapp: false };

describe("site analytics collection", () => {
  it("limits collection to actual public content and drops submitted private data", () => {
    expect([...analyticsPaths].sort()).toEqual([...indexablePaths].sort());
    expect(analyticsInput({ headers, body: { ...body, ignored: "private", country: "GB" } })).toEqual({
      p_id: id, p_visit: visit, p_path: "/program/super-safari", p_source: "Facebook",
      p_country: "HU", p_device: "mobile", p_seconds: 0, p_open: true, p_whatsapp: false,
    });
    for (const path of ["/admin/latogatottsag", "/foglalas/allapot", "/foglalas/super-safari", "/program/super-safari?email=secret", "/program/private-data"])
      expect(analyticsInput({ headers, body: { ...body, path } })).toBeNull();
    expect(analyticsInput({ headers: { ...headers, origin: "https://outside.example" }, body })).toBeNull();
    expect(analyticsInput({ headers: { ...headers, "user-agent": "Googlebot" }, body })).toBeNull();
    expect(analyticsInput({ headers, body: { ...body, seconds: 86400 } })).toBeNull();
  });
  it("reports coarse categories rather than sending raw campaigns, addresses or agents", () => {
    expect(classifySource("https://www.hurghadaprogramok.hu/?utm_source=facebook", "")).toBe("Facebook");
    expect(classifySource("https://www.hurghadaprogramok.hu/", "https://l.instagram.com/?pii=1")).toBe("Instagram");
    expect(classifySource("https://www.hurghadaprogramok.hu/", "https://www.google.hu/search?q=secret")).toBe("Google");
    expect(classifySource("https://www.hurghadaprogramok.hu/?utm_source=myemail", "https://personal.example/a")).toBe("Egyéb weboldal");
    expect(classifySource("https://www.hurghadaprogramok.hu/", "https://www.hurghadaprogramok.hu/programok")).toBe("Közvetlen / ismeretlen");
    expect(analyticsDevice("Mozilla Android Tablet")).toBe("tablet");
    expect(analyticsDevice("Mozilla Android Mobile")).toBe("mobile");
  });
});

describe("site analytics database", () => {
  let db;
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    `);
    await db.exec(await readFile("supabase/migrations/20261205143000_site_analytics.sql", "utf8"));
  }, 20000);
  afterAll(async () => { await db?.close(); });
  const record = (view, path, seconds, clicked, open) => db.query(
    "select site_analytics_record($1,$2,$3,'Facebook','HU','mobile',$4,$5,$6)",
    [view, visit, path, seconds, clicked, open]
  );
  it("deduplicates views and cumulative timing, groups visits and protects the summary", async () => {
    const second = "12345678-1234-4234-8234-123456789003";
    await record(id, "/", 0, false, false);
    expect((await db.query("select count(*)::int as n from site_analytics_views")).rows[0].n).toBe(0);
    await record(id, "/", 0, false, true);
    await db.query("update site_analytics_views set started_at=now()-interval '30 seconds' where id=$1", [id]);
    await record(id, "/", 18, true, true);
    await record(id, "/", 8, false, false);
    await record(second, "/program/super-safari", 0, false, true);
    const { result } = (await db.query("select site_analytics_summary(7) as result")).rows[0];
    expect(result).toMatchObject({ visits: 1, views: 2, measuredVisits: 1, avgSeconds: 18, whatsappVisits: 1 });
    expect(result.breakdowns.countries).toEqual([{ label: "HU", count: 1 }]);
    expect(result.breakdowns.sources).toEqual([{ label: "Facebook", count: 1 }]);
    expect(result.trend).toHaveLength(7);
    const access = (await db.query(`select
      has_table_privilege('anon','public.site_analytics_views','SELECT') as anonymous_read,
      has_function_privilege('authenticated','public.site_analytics_summary(integer)','EXECUTE') as user_report,
      has_function_privilege('service_role','public.site_analytics_summary(integer)','EXECUTE') as server_report`)).rows[0];
    expect(access).toEqual({ anonymous_read: false, user_report: false, server_report: true });
    await db.query("update site_analytics_views set started_at=now()-interval '91 days' where id=$1", [id]);
    await db.query("set role service_role");
    await db.query("select site_analytics_prune()");
    expect((await db.query("select count(*)::int as n from site_analytics_views")).rows[0].n).toBe(1);
    await db.query("reset role");
  });
});
