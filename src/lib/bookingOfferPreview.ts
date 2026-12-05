type Fare = {
 slug: string
 adults: number
 children: number
 infants: number
 adultPriceCents: number
 childPriceCents: number | null
 infantPriceCents: number | null
}

const seats = (trip: Fare) => [trip.adults, trip.children, trip.infants]
const prices = (trip: Fare) => [trip.adultPriceCents, trip.childPriceCents ?? 0, trip.infantPriceCents ?? 0]

export function safariEligibleSeats(fares: Fare[]) {
 // Infer overlapping travellers separately for each paid fare category.
 // Multiple departures of one programme count at most once.
 const [adults,children,infants] = [0, 1, 2].map(category => {
   const perProgram = new Map<string, number>()
   for (const trip of fares) {
     if (trip.slug === 'super-safari' || prices(trip)[category] <= 0) continue
     perProgram.set(trip.slug, Math.max(perProgram.get(trip.slug) ?? 0, seats(trip)[category]))
   }
   return [...perProgram.values()].sort((a, b) => b - a)[2] ?? 0
 })
 return {adults,children,infants}
}

export function previewBasketOffer(fares: Fare[]) {
 let eligiblePeople = 0
 let discountCents = 0
 const eligibility=safariEligibleSeats(fares)
 const eligible=[eligibility.adults,eligibility.children,eligibility.infants]

 for (const category of [0, 1, 2]) {
   let remaining = eligible[category]
   for (const trip of fares) {
     if (!remaining || trip.slug !== 'super-safari' || prices(trip)[category] <= 0) continue
     const free = Math.min(remaining, seats(trip)[category])
     remaining -= free
     eligiblePeople += free
     discountCents += free * prices(trip)[category]
   }
 }

 return {
   discountCents, eligiblePeople,
   airportTransfer: fares.length >= 4 && fares.some(t => t.adults + t.children + t.infants >= 5),
 }
}
