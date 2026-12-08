// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import BookingAdmin from "../../src/pages/BookingAdmin";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { getSession: async () => ({data:{session:{access_token:"fixture"}}}) } },
}));

it("shows the WhatsApp number and separates a partially and fully completed booking", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const booked = {
    id:"fake", booking_code:"HP-TEST", booking_status:"confirmed",payment_status:"paid",
    starts_at:"2026-12-08T06:00:00Z",total_cents:15865,customer:{name:"Fixture",phone:"+36123456789"},
    basket_items:[{programName:"Test",startsAt:"2026-12-08T06:00:00Z",adults:1,children:0,infants:0},
      {programName:"Ajándék Safari",startsAt:"2026-12-09T06:00:00Z",adults:1,children:0,infants:0}],
    fulfillment_checked_items: [] as number[],
    fulfillment_completed_at: null as string|null,
  };
  const mocked = vi.fn(async (_url:string, init?:RequestInit) => {
    if(init?.method==="POST"){
      const request=JSON.parse(String(init.body));
      expect(request.action).toBe("setItemCompletion");
      booked.fulfillment_checked_items = booked.fulfillment_checked_items.filter(i=>i!==request.index);
      if(request.completed) booked.fulfillment_checked_items.push(request.index);
      booked.fulfillment_completed_at = booked.fulfillment_checked_items.length===2 ? "2026-12-09T14:00:00Z" : null;
      return new Response("{}");
    }
    return new Response(JSON.stringify({
      programs:[], exceptions:[], orders:booked.fulfillment_completed_at?[]:[booked],
      archivedOrders:booked.fulfillment_completed_at?[booked]:[],
    }));
  });
  vi.stubGlobal("fetch",mocked);
  const tick = () => new Promise(resolve=>setTimeout(resolve,25));
  const check = async (index:number) => {
    await act(async ()=>{host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[index].click();await tick()});
  };
  const filter=async(value:string)=> {
    await act(async()=>{
      const select=host.querySelector<HTMLSelectElement>('select[aria-label="Foglalás állapota"]')!;
      select.value=value;
      select.dispatchEvent(new Event("change",{bubbles:true}));
    });
  };
  try {
    await act(async()=>root.render(<BookingAdmin/>));
    await act(tick);
    expect(host.textContent).toContain("WhatsApp-szám: +36123456789");
    expect(host.querySelector("a[href^='https://wa.me/36123456789?']")).not.toBeNull();
    await check(0);
    expect(host.textContent).toContain("1/2 program lezárva");
    expect(host.textContent).toContain("HP-TEST");
    await check(1);
    expect(host.textContent).not.toContain("HP-TEST");
    await filter("all");
    expect(host.textContent).not.toContain("HP-TEST");
    await filter("completed");
    expect(host.textContent).toContain("2/2 program lezárva");
    expect(host.textContent).toContain("HP-TEST");
    await check(0);
    expect(host.textContent).not.toContain("HP-TEST");
    await filter("confirmed");
    expect(host.textContent).toContain("1/2 program lezárva");
  } finally {
    await act(async()=>root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("sorts the four programs by departure without changing a row's stored basket index", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  document.body.append(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const item = (programName: string, startsAt: string, slug?: string) => ({programName, startsAt, slug, adults:1, children:0, infants:0});
  const order = {
    id:"sort-fixture", booking_code:"HP-SORT", booking_status:"confirmed", payment_status:"paid",
    starts_at:"2026-12-08T06:00:00Z", total_cents:10000, customer:{name:"Fixture"},
    basket_items:[
      item("Dolphin House","2026-12-08T06:00:00Z"),
      item("Orange Bay","2026-12-10T06:00:00Z"),
      item("Kairó","2026-12-10T12:00:00Z"),
      item("Super Safari","2026-12-09T12:00:00Z","super-safari"),
    ],
    fulfillment_checked_items:[1],
  };
  const fetchMock = vi.fn(async (_url:string, init?:RequestInit) => {
    if(init?.method === "POST") {
      const request = JSON.parse(String(init.body));
      order.fulfillment_checked_items = [...order.fulfillment_checked_items, request.index];
      return new Response("{}");
    }
    return new Response(JSON.stringify({programs:[], exceptions:[], orders:[order], archivedOrders:[]}));
  });
  vi.stubGlobal("fetch", fetchMock);
  const tick = () => new Promise(resolve => setTimeout(resolve, 25));
  try {
    await act(async () => root.render(<BookingAdmin/>));
    await act(tick);
    const rows = () => Array.from(host.querySelectorAll("article li"));
    expect(rows().map(row => row.querySelector("label span")?.textContent?.split(" · ")[0]))
      .toEqual(["Dolphin House","Super Safari","Orange Bay","Kairó"]);
    expect(rows().map(row => row.querySelector("input")?.checked)).toEqual([false,false,true,false]);
    await act(async () => rows()[1].querySelector("button")!.click());
    expect(rows()[1].querySelector("textarea")?.value).toContain("Super Safari");
    await act(async () => { rows()[1].querySelector("input")!.click(); await tick(); });
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1];
    expect(JSON.parse(String(post?.body))).toEqual({action:"setItemCompletion",orderId:order.id,index:3,completed:true});
    expect(rows().map(row => row.querySelector("input")?.checked)).toEqual([false,true,true,false]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
