type Fare = { adults:number;children:number;infants:number;adultPriceCents:number;childPriceCents:number|null;infantPriceCents:number|null }
export function previewBasketOffer(fares:Fare[]) {
 const sizes=(t:Fare)=>[t.adults,t.children,t.infants]
 const prices=(t:Fare)=>[t.adultPriceCents,t.childPriceCents??0,t.infantPriceCents??0]
 const sum=(xs:number[])=>xs.reduce((s,x)=>s+x,0)
 let discountCents=0,eligiblePeople=0;
 for(let a=0;a<fares.length;a++)for(let b=a+1;b<fares.length;b++)for(let c=b+1;c<fares.length;c++)for(let d=c+1;d<fares.length;d++){
   const group=[fares[a],fares[b],fares[c],fares[d]],people=Math.min(...group.map(t=>sum(sizes(t))))
   const shared=[0,1,2].map(i=>Math.min(...group.map(t=>sizes(t)[i])))
   const cents=Math.min(...group.map(t=>{
      const n=sizes(t),p=prices(t);let total=sum(shared.map((n,i)=>n*p[i])),left=people-sum(shared)
      for(const seat of n.map((v,i)=>({n:v-shared[i],p:p[i]})).sort((x,y)=>x.p-y.p)){
        const take=Math.min(left,seat.n);total+=take*seat.p;left-=take
      }
      return total
   }))
   if(people>eligiblePeople||(people===eligiblePeople&&cents>discountCents)){eligiblePeople=people;discountCents=cents}
 }
 return {discountCents,eligiblePeople,airportTransfer:fares.length>=4&&fares.some(t=>sum(sizes(t))>=5)}
}
