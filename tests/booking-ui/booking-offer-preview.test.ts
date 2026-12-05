import {expect,it} from 'vitest'
import {previewBasketOffer} from '../../src/lib/bookingOfferPreview'
it('shows the discount even with no dates, hotel or final quote',()=>{
 const fares=[42,250,30,30,40].map(p=>({adults:7,children:0,infants:0,adultPriceCents:p*100,childPriceCents:null,infantPriceCents:null}))
 expect(previewBasketOffer(fares)).toEqual({discountCents:21000,eligiblePeople:7,airportTransfer:true});
 expect(fares.reduce((sum,f)=>sum+f.adults*f.adultPriceCents,0)-previewBasketOffer(fares).discountCents).toBe(253400)
})
it('only discounts 3 of 7 when four trips cover 3 guests',()=>{
 const fares=[42,30,65,25].map((p,i)=>({adults:i<2?7:3,children:0,infants:0,adultPriceCents:p*100,childPriceCents:null,infantPriceCents:null}))
 expect(previewBasketOffer(fares).discountCents).toBe(7500);
 expect(previewBasketOffer(fares.slice(0,3)).discountCents).toBe(0);
})
