import {expect,it} from 'vitest'
import {previewBasketOffer} from '../../src/lib/bookingOfferPreview'

const trip=(slug:string,adults:number,adultPriceCents=5000,children=0,infants=0,childPriceCents=2500,infantPriceCents=0)=>({slug,adults,children,infants,adultPriceCents,childPriceCents,infantPriceCents})

it('discounts the actual Super Safari fare, not the cheapest excursion',()=>{
 const fares=[trip('orange-bay',7,2500),trip('luxor',7,6500),trip('aquarium',3,2000),trip('super-safari',7,3000)]
 expect(previewBasketOffer(fares)).toEqual({discountCents:9000,eligiblePeople:3,airportTransfer:true})
 expect(previewBasketOffer(fares.slice(0,3))).toEqual({discountCents:0,eligiblePeople:0,airportTransfer:false})
})
it('requires three other distinctly named paid excursions, regardless of departures',()=>{
 const fares=[trip('orange-bay',7),trip('orange-bay',7),trip('aquarium',7),trip('super-safari',7)]
 expect(previewBasketOffer(fares)).toEqual({discountCents:0,eligiblePeople:0,airportTransfer:true})
 expect(previewBasketOffer([...fares,trip('spa',2)]).discountCents).toBe(10000)
})
it('keeps adult and child seats separate and excludes zero-priced infant seats',()=>{
 const fares=[trip('orange-bay',7,3000,2,3),trip('luxor',7,3000,2,3),trip('spa',3,3000,2,3),trip('super-safari',3,3000,3,3)]
 expect(previewBasketOffer(fares)).toEqual({discountCents:14000,eligiblePeople:5,airportTransfer:true})
 const zeroChildFare={...fares[1],childPriceCents:0}
 expect(previewBasketOffer([fares[0],zeroChildFare,...fares.slice(2)]).eligiblePeople).toBe(3)
})
it('uses each Safari entitlement once when the basket contains multiple Safari dates',()=>{
 const fares=[trip('orange-bay',3),trip('luxor',3),trip('spa',3),trip('super-safari',2,3000),trip('super-safari',2,3000)]
 expect(previewBasketOffer(fares)).toEqual({discountCents:9000,eligiblePeople:3,airportTransfer:false})
})
