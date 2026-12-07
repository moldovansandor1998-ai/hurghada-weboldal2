import { expect, it } from "vitest";
import { paidPartnerDraft } from "../../src/lib/bookingAdmin";

it("uses the trip's Cairo date and headcount, without inventing guest names or a collection amount",()=>{
  const draft = paidPartnerDraft(
    {programName:"Super Safari", startsAt:"2026-12-10T22:15:00Z", adults:2,children:1,infants:1},
    {name:"Foglaló Eset",hotel:"Makadi Resort",room:"3264",phone:"+36 20 466 0000"},
    new Date("2026-12-09T22:15:00Z")
  );
  expect(draft.split("\n")).toEqual([
    "(code [add partner code])","Super Safari tomorrow, 11 Dec 2026","Makadi Resort","Room:3264",
    "4 persons","Foglaló Eset","[Add other guest names if required]","+36 20 466 0000","Collect 0€ (paid online)",
  ]);
});
it("does not copy a provisional room number or falsely present the trip time as pickup time",()=>{
  const draft = paidPartnerDraft(
    {programName:"Test", startsAt:"2026-12-10T22:15:00Z", adults:1,children:0,infants:0},
    {roomPending:true, room:"unverified"},new Date("2026-12-10T22:15:00Z")
  );
  expect(draft).toContain("Room:[to be confirmed]");
  expect(draft).toContain("1 person");
  expect(draft).not.toMatch(/tomorrow|unverified|00:15|other guest/);
});
