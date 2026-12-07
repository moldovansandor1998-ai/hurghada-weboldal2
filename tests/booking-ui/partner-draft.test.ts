import { expect, it } from "vitest";
import { bookingWhatsAppLink, paidPartnerDraft } from "../../src/lib/bookingAdmin";
import { programs } from "../../src/data/programs";

it("outputs code 40, the English name, Cairo date and headcount without payment details",()=>{
  const draft = paidPartnerDraft(
    {slug:"super-safari",programName:"Super Safari – Teljes sivatagi kaland", startsAt:"2026-12-10T22:15:00Z", adults:2,children:1,infants:1},
    {name:"Booking Guest",hotel:"Makadi Resort",room:"3264",phone:"+36 20 466 0000"},
    new Date("2026-12-09T22:15:00Z")
  );
  expect(draft.split("\n")).toEqual([
    "(code 40)","Super Safari – Full Desert Adventure tomorrow, 11 Dec 2026","Makadi Resort","Room:3264",
    "4 persons","Booking Guest","[Add other guest names if required]","+36 20 466 0000",
  ]);
});
it("leaves a provisional room blank and translates an older booking without a slug",()=>{
  const draft = paidPartnerDraft(
    {programName:"Dolphin House + Búvárkodás (1 merülés)", startsAt:"2026-12-10T22:15:00Z", adults:1,children:0,infants:0},
    {roomPending:true, room:"unverified"},new Date("2026-12-10T22:15:00Z")
  );
  expect(draft.split("\n")).toContain("Room:");
  expect(draft).toContain("Dolphin House + Scuba Diving (1 Dive) 11 Dec 2026");
  expect(draft).not.toMatch(/tomorrow|unverified|00:15|collect|paid|fizetve/i);
});
it("can identify an English name for each current site program",()=>{
  for(const p of programs){
    const draft=paidPartnerDraft({slug:p.id,programName:p.name,startsAt:"2026-12-10T12:00:00Z",adults:1,children:0,infants:0});
    expect(draft.split("\n")[1]).not.toMatch(/Add excursion|[áéíóöőúüű]/i);
  }
});
it("directs Android to the Business package only, with no personal-app fallback",()=>{
  const link=bookingWhatsAppLink("+36123456789","HP-TEST",true);
  expect(link).toContain("intent://send?phone=36123456789&text=");
  expect(link).toContain("#Intent;scheme=whatsapp;package=com.whatsapp.w4b;");
  expect(link).toContain(encodeURIComponent("https://play.google.com/store/apps/details?id=com.whatsapp.w4b"));
  expect(link).not.toContain("wa.me");
  expect(bookingWhatsAppLink("+36123456789","HP-TEST",false)).toMatch(/^https:\/\/wa.me\/36123456789\?text=/);
  expect(bookingWhatsAppLink("not a phone","HP-TEST",true)).toBeNull();
});
