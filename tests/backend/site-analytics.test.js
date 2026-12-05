import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { publicTrafficRequest, classifySource } from "../../server/site-traffic.js";
import { analyticsPaths } from "../../server/site-analytics-paths.js";
import { indexablePaths } from "../../src/lib/seo";

const domain = "https://www.hurghadaprogramok.hu";
const headers = { accept: "text/html", "sec-fetch-dest": "document", "sec-fetch-mode": "navigate",
  "user-agent": "Mozilla/5.0 iPhone", "x-vercel-ip-country": "HU", referer: "https://l.facebook.com/example?private=value",
  cookie: "do-not-collect", "x-forwarded-for": "192.0.2.10" };
const request = (path, more = {}, method = "GET") => new Request(domain + path, { method, headers: { ...headers, ...more } });

describe("automatic aggregate traffic", () => {
  it("automatically groups only public documents without reading cookies or retaining identifiers", () => {
    expect([...analyticsPaths].sort()).toEqual([...indexablePaths].sort());
    const path = "/program/super-safari?email=secret";
    const expected = { p_path: "/program/super-safari", p_source: "Facebook", p_country: "HU", p_device: "mobile" };
    expect(publicTrafficRequest(request(path))).toEqual(expected);
    expect(publicTrafficRequest(request(path, { cookie: "", "x-forwarded-for": "" }))).toEqual(expected);
    for (const privatePath of ["/admin/latogatottsag", "/foglalas/allapot", "/assets/index.js", "/program/does-not-exist"])
      expect(publicTrafficRequest(request(privatePath))).toBeNull();
    expect(publicTrafficRequest(request("/", { "sec-purpose": "prefetch" }))).toBeNull();
    expect(publicTrafficRequest(request("/", { "user-agent": "Googlebot" }))).toBeNull();
    expect(publicTrafficRequest(request("/", { "sec-fetch-dest": "image" }))).toBeNull();
    expect(publicTrafficRequest(request("/", {}, "HEAD"))).toBeNull();
    expect(publicTrafficRequest(new Request("https://hurghada-preview.vercel.app/", {headers}))).toBeNull();
  });
  it("uses categories rather than raw campaign or referrer values", () => {
    expect(classifySource(domain + "/?utm_source=facebook", "")).toBe("Facebook");
    expect(classifySource(domain + "/", "https://l.instagram.com/?pii=1")).toBe("Instagram");
    expect(classifySource(domain + "/", "https://www.google.hu/search?q=secret")).toBe("Google");
    expect(classifySource(domain + "/?utm_source=myemail", "https://personal.example/a")).toBe("Egyéb weboldal");
    expect(classifySource(domain + "/", domain + "/programok")).toBe("Belső oldal");
    expect(classifySource(domain + "/", "")).toBe("Közvetlen / ismeretlen");
  });
});
describe("traffic aggregate database", () => {
  let db;
  beforeAll(async () => {
    db = new PGlite();
    await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
    for (const migration of ["20261205143000_site_analytics.sql", "20261205145000_site_traffic.sql"])
      await db.exec(await readFile("supabase/migrations/" + migration, "utf8"));
  }, 20000);
  afterAll(async () => { await db?.close(); });
  it("increments a daily bucket without creating a per-visitor record; report is private", async () => {
    expect((await db.query("select site_traffic_summary(7) as r")).rows[0].r.views).toBe(0);
    await db.query("set role service_role");
    for (let i=0; i<2; i++) await db.query("select site_traffic_count('/','Facebook','HU','mobile')");
    await db.query("select site_traffic_count('/program/super-safari','Google','EG','desktop')");
    const { r } = (await db.query("select site_traffic_summary(7) as r")).rows[0];
    expect(r.views).toBe(3);
    expect(r.trend).toHaveLength(7);
    expect(r.breakdowns.countries).toEqual([{ label:"HU", count:2 }, { label:"EG", count:1 }]);
    expect(r.breakdowns.pages).toEqual([{ label:"/", count:2 }, { label:"/program/super-safari", count:1 }]);
    expect(r).not.toHaveProperty("visits");
    expect(r).not.toHaveProperty("avgSeconds");
    expect((await db.query("select count(*)::int as c from site_traffic_daily")).rows[0].c).toBe(2);
    expect((await db.query("select count(*)::int as c from site_analytics_views")).rows[0].c).toBe(0);
    await db.query("insert into site_traffic_daily(day,path,source,country,device) values (current_date-91,'/','Google','HU','unknown')");
    await db.query("select site_traffic_prune()");
    expect((await db.query("select count(*)::int as c from site_traffic_daily")).rows[0].c).toBe(2);
    await db.query("reset role");
    const access = (await db.query(`select has_table_privilege('anon','public.site_traffic_daily','SELECT') anonymous_read,
      has_function_privilege('authenticated','public.site_traffic_summary(integer)','EXECUTE') user_report,
      has_function_privilege('anon','public.site_traffic_count(text,text,text,text)','EXECUTE') anonymous_write`)).rows[0];
    expect(access).toEqual({ anonymous_read:false, user_report:false, anonymous_write:false });
  });
});
