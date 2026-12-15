export interface Program {
  id: string;
  name: string;
  category: 'tengeri' | 'sivatagi' | 'varosnezes' | 'csaldi';
  price: number;
  childPrice?: string;
  bookingOnRequest?: boolean;
  requiresAdvancePayment?: boolean;
  flightCover?: boolean;
  english?: Pick<Program, "name" | "tagline" | "highlight" | "duration" | "availability" | "guideInfo" | "fullDescription" | "childPrice">;
  image: string;
  gallery?: string[];
  tagline: string;
  duration: string;
  availability: string;
  hasBalloonOption?: boolean;
  balloonPrice?: string;
  guideInfo?: string;
  highlight: string;
  fullDescription: string;
}

// Remove a slug from this set when the corresponding tour is offered again.
const pausedProgramIds = new Set(['orange-bay-plus']);

const programDefinitions: Program[] = [
  {
    "id": "adventour-vip",
    "name": "Adventour VIP – Magawish-sziget, félig merülő hajó és luxusjacht",
    "category": "tengeri",
    "price": 45,
    "childPrice": "30 € (4–9 éveseknek); 0–3 éves korig ingyenes",
    "image": "/images/adventour-vip-4.jpg",
    "gallery": [
      "/images/adventour-vip-4.jpg",
      "/images/adventour-vip-9.jpg",
      "/images/adventour-vip-5.jpg",
      "/images/adventour-vip-7.jpg",
      "/images/adventour-vip-3.jpg",
      "/images/adventour-vip-8.jpg",
      "/images/adventour-vip-6.jpg",
      "/images/adventour-vip-1.jpg",
      "/images/adventour-vip-2.jpg"
    ],
    "tagline": "Magawish-sziget, víz alatti panoráma és két sznorkelmegálló egy négyszintes, medencés luxusjachtos kiránduláson.",
    "duration": "A pontos indulási és transzferidőt foglaláskor egyeztetjük",
    "availability": "Hétfő • Szerda • Péntek",
    "highlight": "Magawish-sziget • Félig merülő hajó • Fedélzeti medence • Ebéd",
    "fullDescription": "Az Adventour VIP kiránduláson egy négyszintes luxusjachttal fedezheted fel Hurghada partvidékét. A félig merülő hajó panorámaablakain keresztül egy órán át nézheted a Vörös-tenger víz alatti világát. A Magawish-szigeten kb. két óra szabadidő vár, a korallzátonyoknál pedig két sznorkelmegálló lesz. A jacht felső fedélzetén medence is van.\n\nAz ár tartalmazza:\n– Oda-vissza szállodai transzfer\n– Üdvözlőital a fedélzeten\n– 1 óra a félig merülő hajón és kb. 2 óra szabadidő Magawish-szigeten\n– Két sznorkelmegálló a korallzátonyoknál, felszereléssel\n– A felső fedélzeti medence használata\n– Svédasztalos ebéd és korlátlan üdítőital a program alatt\n– Zene és szórakoztató program a fedélzeten\n\nÁrak:\n– 10 éves kortól: 45 € / fő\n– 4–9 éves gyerekeknek: 30 € / fő\n– 0–3 éves korig: ingyenes",
    "english": {
      "name": "Adventour VIP – Magawish Island, Semi-Submarine & Luxury Yacht",
      "tagline": "Magawish Island, underwater views and two snorkelling stops on a four-deck luxury yacht with a pool.",
      "highlight": "Magawish Island • Semi-submarine • Upper-deck pool • Lunch",
      "duration": "Exact departure and transfer times confirmed when booking",
      "availability": "Monday • Wednesday • Friday",
      "childPrice": "€30 (ages 4–9); free for ages 0–3",
      "fullDescription": "Cruise the Red Sea on a four-deck luxury yacht, spend one hour watching marine life through the semi-submarine’s panoramic windows, and relax on Magawish Island for approximately two hours.\n\nWhat is included:\n– Round-trip hotel transfer and a welcome drink\n– One-hour semi-submarine experience and about two hours on Magawish Island\n– Two coral-reef snorkelling stops, with equipment\n– Upper-deck pool access\n– Buffet lunch, unlimited soft drinks, music and onboard entertainment\n\nPrices:\n– Ages 10 and over: €45 per person\n– Ages 4–9: €30 per person\n– Ages 0–3: free"
    }
  },
  {
    id: 'orange-bay-hula-hula',
    name: 'Orange Bay + Hula Hula – Hajós kirándulás',
    category: 'tengeri',
    price: 42,
    bookingOnRequest: true,
    image: '/images/orange-bay-hula-hula.webp',
    tagline: 'Két vörös-tengeri strand egy nap alatt, sznorkelezéssel, fedélzeti ebéddel és italokkal.',
    highlight: 'Orange Bay és Hula Hula • Sznorkelfelszerelés • Ebéd és italok',
    duration: 'Kb. 08:00–16:00',
    availability: 'Kedd • Csütörtök • Szombat • Vasárnap',
    guideInfo: 'Angol nyelvű idegenvezetés',
    fullDescription: `Reggel 8 óra körül indul a program, a visszaérkezés várhatóan 16:00 körül van. Orange Bayen és Hula Hula Beachen is kb. másfél órát tölthetsz fürdéssel és pihenéssel.

Az ár tartalmazza:
– Hajókirándulás és szabadidő mindkét strandon
– Egy sznorkeles megálló, felszereléssel
– Ebéd és italok a hajón
– Angol nyelvű idegenvezetés

Gyermekek:
– 5 éves kor alatt ingyenes; 5 éves kortól 42 €/fő.

Fontos információk:
– A pontos indulást és a szállodai transzfer részleteit foglalás előtt egyeztetjük.`,
    english: {
      name: 'Orange Bay + Hula Hula – Boat Trip',
      tagline: 'Two Red Sea beaches in one day, with snorkelling, lunch and drinks on board.',
      highlight: 'Orange Bay and Hula Hula • Snorkelling gear • Lunch and drinks',
      duration: 'Approx. 08:00–16:00',
      availability: 'Tuesday • Thursday • Saturday • Sunday',
      guideInfo: 'English-speaking guide',
      fullDescription: `The trip starts around 08:00 and returns around 16:00. Spend about 90 minutes swimming and relaxing at each beach: Orange Bay and Hula Hula.

What is included:
– Boat trip with time at both beaches
– One snorkelling stop, with equipment
– Lunch and drinks on board
– English-speaking guide

Children:
– Free under 5; €42 per person from age 5.

Important information:
– We confirm the exact start time and any hotel transfer arrangements before booking.`,
    },
  },
  {
    id: 'luxor-repulovel',
    requiresAdvancePayment: true,
    name: 'Luxor repülővel Hurghadából',
    category: 'varosnezes',
    price: 250,
    childPrice: '235 € (11 éves korig)',
    bookingOnRequest: true,
    flightCover: true,
    image: '/images/luxor-repulovel.webp',
    tagline: 'Egynapos repülős kirándulás Karnak templomához és a Királyok völgyébe.',
    highlight: 'Oda-vissza repülőút • Karnak • Királyok völgye • Ebéd',
    duration: 'Oda: 07:00 • Visszajárat: 19:00',
    availability: 'Hétfő • Kedd • Szombat',
    guideInfo: 'Angol nyelvű idegenvezetés',
    fullDescription: `A hurghadai szállodádtól a reptérre viszünk. A gép tervezett indulása 07:00. Luxorban Karnak templomát, a Királyok völgyét, Hatsepszut templomát és a Memnón-kolosszusokat látogatjuk meg. Az ebéd után a program végén visszaviszünk a luxori reptérre. A visszajárat tervezett indulása 19:00, Hurghadában transzfer visz a szállodádhoz.

Az ár tartalmazza:
– Oda-vissza utazás magángéppel és szállodai transzferek
– A felsorolt helyszínek meglátogatása angol nyelvű idegenvezetéssel
– Ebéd

Gyermekek:
– A gyerekár 11 éves korig érvényes.

Fontos információk:
– A 07:00 és a 19:00 a járatok tervezett indulási ideje, nem a szállodai felvétel vagy érkezés ideje.
– A pontos időpontokat és a belépők részleteit WhatsAppon egyeztetjük. WhatsAppos foglalásnál a szabad helyeket is ott ellenőrizzük.`,
    english: {
      name: 'Luxor by Plane from Hurghada',
      tagline: 'A day trip by plane to Karnak Temple and the Valley of the Kings.',
      highlight: 'Return flights • Karnak • Valley of the Kings • Lunch',
      duration: 'Outbound: 07:00 • Return flight: 19:00',
      availability: 'Monday • Tuesday • Saturday',
      guideInfo: 'English-speaking guide',
      childPrice: '€235 (ages 11 and under)',
      fullDescription: `Transfer from your Hurghada hotel to the airport for the planned 07:00 flight. Visit Karnak Temple, the Valley of the Kings, the Temple of Hatshepsut and the Colossi of Memnon. The planned return flight leaves Luxor at 19:00, followed by a transfer to your hotel in Hurghada.

What is included:
– Return travel by private aircraft and hotel transfers
– Visits to the listed sites with an English-speaking guide
– Lunch

Children:
– The child rate applies through age 11.

Important information:
– 07:00 and 19:00 are planned flight departure times, not hotel pick-up or drop-off times.
– We confirm exact times and admission arrangements on WhatsApp. For WhatsApp bookings, we also check availability there.`,
    },
  },
  {
    id: 'abu-szimbel-repulovel',
    requiresAdvancePayment: true,
    name: 'Abu Szimbel repülővel, Asszuánon át',
    category: 'varosnezes',
    price: 350,
    childPrice: '335 € (11 éves korig)',
    bookingOnRequest: true,
    flightCover: true,
    image: '/images/abu-szimbel-repulovel.webp',
    tagline: 'II. Ramszesz és Nefertari sziklatemplomai egy nap alatt, repülővel Asszuánig.',
    highlight: 'Repülőút Asszuánig • Abu Szimbel két temploma • Ebéd',
    duration: 'Oda: 07:00 • Visszajárat: 19:00',
    availability: 'Szerda • Péntek',
    guideInfo: 'Angol nyelvű idegenvezetés',
    fullDescription: `Szállodai transzferrel indulsz a hurghadai reptérre. A gép tervezett indulása 07:00 Asszuánba. Innen kb. 2,5–3 óra az út autóval Abu Szimbelig. Megnézzük II. Ramszesz nagytemplomát és a Nefertarinak szentelt kistemplomot. Az ebéd után visszautazunk Asszuánba. A visszajárat tervezett indulása 19:00, Hurghadában transzfer visz a szállodádhoz.

Az ár tartalmazza:
– Oda-vissza utazás magángéppel Hurghada és Asszuán között
– Szállodai és asszuáni közúti transzferek
– A két templom meglátogatása angol nyelvű idegenvezetéssel
– Ebéd

Gyermekek:
– A gyerekár 11 éves korig érvényes.

Fontos információk:
– A repülő Asszuánban száll le, Abu Szimbelig autóval megyünk tovább.
– A 07:00 és a 19:00 a járatok tervezett indulási ideje. A pontos időpontokat és a belépők részleteit WhatsAppon egyeztetjük. WhatsAppos foglalásnál a szabad helyeket is ott ellenőrizzük.`,
    english: {
      name: 'Abu Simbel by Plane via Aswan',
      tagline: 'Visit the rock temples of Ramesses II and Nefertari in one day, flying to Aswan.',
      highlight: 'Flights to Aswan • Both Abu Simbel temples • Lunch',
      duration: 'Outbound: 07:00 • Return flight: 19:00',
      availability: 'Wednesday • Friday',
      guideInfo: 'English-speaking guide',
      childPrice: '€335 (ages 11 and under)',
      fullDescription: `Transfer from your Hurghada hotel to the airport for the planned 07:00 flight to Aswan. Continue by road for around 2.5–3 hours to Abu Simbel. Visit the Great Temple of Ramesses II and the smaller temple dedicated to Nefertari. After lunch, return to Aswan for the planned 19:00 flight, then transfer to your hotel in Hurghada.

What is included:
– Return travel by private aircraft between Hurghada and Aswan
– Hotel transfers and road transfers via Aswan
– Visits to both temples with an English-speaking guide
– Lunch

Children:
– The child rate applies through age 11.

Important information:
– The flight lands in Aswan; the trip continues by road to Abu Simbel.
– 07:00 and 19:00 are planned flight departure times. We confirm exact times and admission arrangements on WhatsApp. For WhatsApp bookings, we also check availability there.`,
    },
  },
  {
    id: 'luxor-kiralyok-volgye',
    name: 'Luxor kirándulás – Királyok Völgye',
    category: 'varosnezes',
    price: 85,
    childPrice: '60€ (5–11 év)',
    image: '/images/luxor-kiralyok-volgye.jpg',
    tagline: 'Fedezd fel Luxor lenyűgöző világát egyetlen nap alatt – templomok, Nílus, fáraók.',
    highlight: 'Karnak templom + Királyok Völgye + Nílusi hajózás',
    duration: '04:00 – 22:00',
    availability: 'Minden nap',
    guideInfo: '15 fő felett magyar idegenvezető\nKisebb csoportnál angol / német / orosz nyelvű idegenvezetés',
    fullDescription: `Teljes napos luxori kirándulás Hurghadából, kényelmes transzferrel.


Kora reggel kialszol az ágyból – 04:00-kor már jövünk érted.
A szállodád ajtaja elől indulunk, és oda is hozunk vissza este.
Nem kell taxit hívni, nem kell keresgélni.


A buszút Luxorba kb. 4 óra.
Aludj, nézd a tájat, beszélgess – ahogy szeretnéd.


Érkezés után egyből Karnakba megyünk.
Belépsz a világ egyik legnagyobb templomegyüttesébe.
134 oszlop, 15 méter magasan.
A szent tó mellett elsétálsz, a szkarabeusz előtt megállsz.

Ez egy olyan hely, ahol elhallgatsz.


Hajóval kelünk át a Níluson.
Szél a hajadban, a folyó két partja között.

Ebéd a Nílus partján – büfé, ahol mindenki azt eszik, amit szeret.


Délután a Királyok Völgye következik.
Tutanhamon sírjától a színes falfestményekig – belülről látod, hogyan élték az életüket a fáraók.

Ezután Hatshepsut temploma és a Memnón kolosszusai.


Ha szeretnéd, megállunk az alabástrom- és olajgyárnál.
Szuvenír közvetlenül a helyi kézművesektől.


Útközben opcionálisan lehetőség van a Banán-sziget meglátogatására (+10€).
Friss gyümölcs, zöld oázis a Nílus közepén.


Visszaindulás kb. 17:00–18:00.
Érkezés Hurghadába kb. 22:00-re.

Egy nap, amit sosem felejtesz el.


A program sorrendje változhat az időjárástól és az aktuális helyzettől függően.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Karnak templom belépő
– Hajózás a Níluson
– Ebéd (büfé)
– Királyok Völgye belépő
– Hatshepsut temploma belépő
– Idegenvezetés


Az ár nem tartalmazza:
– Italok
– Banán-sziget (+10€)
– Személyes költőpénz


Gyermekek:
– 5 éves korig ingyenes
– 5–11 éves korig kedvezményes ár (60€)`,
  },
  {
    id: 'kairo-piramisok-szfinx',
    name: 'Kairó – Piramisok & Old Museum',
    category: 'varosnezes',
    price: 65,
    childPrice: '40€ (5–11 év)',
    image: '/images/kairo-piramisok.jpg',
    tagline: 'A klasszikus kairói élmény magyar idegenvezetéssel – piramisok, Szfinx és az ókori Egyiptom története.',
    highlight: 'Piramisok + Szfinx + Egyiptomi Múzeum',
    duration: 'Indulás: kb. 01:00–02:00, Visszaérkezés: kb. 23:00',
    availability: 'Kedd • Szerda • Csütörtök • Péntek • Szombat • Vasárnap',
    guideInfo: '15 fő felett magyar idegenvezető – teljesen privát túra\nKisebb csoportnál angol / német nyelvű idegenvezetés',
    fullDescription: `Ez a program a hagyományos, ikonikus kairói élményt kínálja azok számára, akik szeretnék valóban megérteni azt, amit látnak. A privát transzfernek köszönhetően a nap kényelmesen, szervezetten és kiszámíthatóan telik, a magyar idegenvezetés pedig biztosítja, hogy a történelem ne csak látvány, hanem élő történet legyen. A program 15 fő felett magyar nyelvű idegenvezetővel, teljesen privát formában zajlik.


Az első állomás a Gízai piramisok fennsíkja, ahol a Kheopsz-, Khephrén- és Mükerinosz-piramis monumentális tömbjei magasodnak a sivatag fölé. A helyszínen elegendő idő áll rendelkezésre fotózásra és a részletek megfigyelésére, miközben magyar nyelven hallhatod a piramisok építésével, funkciójával és történelmi jelentőségével kapcsolatos legfontosabb tudnivalókat.


A piramisok közelében található a legendás Szfinx, amely évezredek óta őrzi a fennsíkot. Itt szintén lehetőség van kényelmes tempóban körbejárni és megörökíteni az élményt.


A program következő része a híres Egyiptomi Múzeum (Old Museum) meglátogatása. A múzeum termeiben az ókori Egyiptom legértékesebb relikviái sorakoznak: fáraók szobrai, aranykincsek, sírmellékletek és mindennapi használati tárgyak. A magyar idegenvezetés különösen nagy hozzáadott értéket jelent itt, hiszen a kiállítási tárgyak mögötti történetek, összefüggések és érdekességek érthetően, élményszerűen kelnek életre.


A program tartalmaz ebédet, valamint vásárlási lehetőséget megbízható helyszíneken. Igény esetén opcionális nílusi hajókázás is kérhető, amely különleges perspektívából mutatja meg Kairót, és kellemes lezárása lehet a tartalmas napnak.


Ez a túra ideális azoknak, akik a klasszikus kairói látnivalókat szeretnék kényelmes, magyar nyelvű kísérettel felfedezni.


Egy nap, amit nem fogsz elfelejteni:
• Gízai Piramisok
• Szfinx
• Egyiptomi Old Museum
• Ebéd
• Shopping lehetőség
• Opcionális: Nílusi hajókázás


A program sorrendje változhat az időjárástól és az aktuális helyzettől függően.


Az ár tartalmazza:
– Privát légkondícionált transzfer oda-vissza
– Piramisok belépő
– Szfinx belépő
– Egyiptomi Múzeum belépő
– Ebéd
– Magyar idegenvezetés (15 fő felett)


Az ár nem tartalmazza:
– Italok
– Piramis belső belépő (opcionális)
– Nílusi hajókázás (opcionális)
– Személyes költőpénz


Gyermekek:
– 5 éves korig ingyenes
– 5–11 éves korig kedvezményes ár (40€)`,
  },
  {
    id: 'kairo-gem',
    name: 'Kairó – Piramisok & Grand Egyptian Museum (GEM)',
    category: 'varosnezes',
    price: 95,
    image: '/images/kairo-gem.jpg',
    tagline: 'VIP kairói élmény a világ legmodernebb múzeumával – piramisok, Szfinx és a Grand Egyptian Museum.',
    highlight: 'Piramisok + Szfinx + Grand Egyptian Museum',
    duration: 'Indulás: kb. 01:00–02:00, Visszaérkezés: kb. 23:00',
    availability: 'Minden nap',
    guideInfo: '15 fő felett magyar idegenvezető – teljesen privát túra\nKisebb csoportnál angol / német nyelvű idegenvezetés',
    fullDescription: `A VIP Kairó program azoknak készült, akik a klasszikus és a modern Egyiptomot egyszerre szeretnék felfedezni, kényelmes, privát formában. A saját transzfernek köszönhetően a nap gördülékenyen, rugalmas tempóban zajlik, míg a magyar idegenvezetés biztosítja, hogy a látottak valódi történelmi tartalommal teljenek meg. A program 15 fő felett magyar nyelvű idegenvezetővel, teljesen privát formában zajlik.


Az első állomás a Gízai piramisok fennsíkja, ahol a Kheopsz-, Khephrén- és Mükerinosz-piramis monumentális látványa fogad. A helyszínen nem csupán fotózunk, hanem betekintést kapunk az építésükhöz kapcsolódó elméletekbe, a fáraók világába és az ókori mérnöki zsenialitásba. A piramisok lábánál őrzi a fennsíkot a legendás Szfinx, amely az egyiptomi civilizáció egyik legismertebb szimbóluma.


A nap második kiemelt állomása a lenyűgöző Grand Egyptian Museum (GEM), amely a világ egyik legnagyobb és legmodernebb múzeuma. Az impozáns épület már önmagában is látványosság, gyűjteménye pedig páratlan: monumentális szobrok, királyi relikviák és az ókori Egyiptom eddig soha nem látott módon bemutatott öröksége vár. A modern kiállítótér és a letisztult installációk teljesen új szintre emelik a múzeumlátogatás élményét.


A program része az ebéd, valamint igény szerint vásárlási lehetőség megbízható helyszíneken. Opcionálisan nílusi hajókázás is kérhető, amely különleges perspektívából mutatja meg Kairó városát, és elegáns lezárása lehet a napnak.


Ez a túra ideális választás azok számára, akik prémium, átgondolt és tartalmas kairói élményre vágynak, magyar nyelvű szakmai kísérettel.


Egy felejthetetlen nap vár rád:
• Gízai Piramisok
• Szfinx
• Grand Egyptian Museum (GEM)
• Ebéd
• Shopping lehetőség
• Opcionális: Nílusi hajókázás


A program sorrendje változhat az időjárástól és az aktuális helyzettől függően.


Az ár tartalmazza:
– Privát légkondícionált transzfer oda-vissza
– Piramisok belépő
– Szfinx belépő
– Grand Egyptian Museum belépő
– Ebéd
– Magyar idegenvezetés (15 fő felett)


Az ár nem tartalmazza:
– Italok
– Piramis belső belépő (opcionális)
– Nílusi hajókázás (opcionális)
– Személyes költőpénz`,
  },
  {
    id: 'orange-bay',
    name: 'Orange Bay – Hajós kirándulás',
    category: 'tengeri',
    price: 25,
    image: '/images/orange-bay-new.jpg',
    tagline: 'Egész napos hajós kirándulás Hurghadából az Orange Bay szigetre, kristálytiszta vízzel és fehér homokos parttal.',
    highlight: '2 snorkeling megálló + Pihenés a szigeten',
    duration: '08:00 – 18:00',
    availability: 'Minden nap',
    fullDescription: `Egész napos hajós kirándulás Hurghadából az Orange Bay szigetre, kristálytiszta vízzel és fehér homokos parttal.


Reggel kb. 08:00 körül érkezik a transzfer a szállodához, majd a kikötőbe viszünk. Innen indul a hajó a Vörös-tengerre.


A nap során két sznorkeling megálló vár rád gyönyörű korallzátonyoknál, ahol színes halakat és tengeri élővilágot láthatsz.


Ezután megérkezünk az Orange Bay szigetre, ahol kb. 1,5–2 órát tölthetsz. Fürdés, pihenés, napozás és fotózás – igazi paradicsomi élmény.


Egy tökéletes tengerparti nap vár rád:
• 2 snorkeling megálló a nyílt tengeren
• Pihenés az Orange Bay szigeten


Ebéd a hajón, ahol pihenhetsz és élvezheted a kilátást.


Délután visszaindulunk a kikötőbe, majd transzfer a szállodába.
Érkezés kb. 18:00–19:00 között.

Egy nap, ami a nyaralás egyik legjobb élménye lesz.


A program sorrendje változhat az időjárástól és az aktuális helyzettől függően.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Hajókirándulás
– 2 snorkeling megálló
– Teljes snorkeling felszerelés
– Ebéd


Az ár nem tartalmazza:
– Italok
– Személyes költések


Gyermekek:
– 5 éves korig ingyenes`,
  },
  {
    id: 'vip-orange-bay',
    name: 'VIP Orange Bay – Prémium hajós kirándulás',
    category: 'tengeri',
    price: 45,
    childPrice: '5 éves kor alatt ingyenes',
    image: '/images/vip-hajo-1.jpg',
    gallery: [
      '/images/vip-hajo-1.jpg',
      '/images/vip-hajo-2.jpg',
      '/images/vip-hajo-belso-1.jpg',
      '/images/vip-hajo-belso-2.jpg',
    ],
    tagline: 'Az Orange Bay élménye nagyobb, kényelmesebb és luxusabb hajóval, ebéddel és snorkelinggel.',
    highlight: 'Luxushajó + Snorkeling + Ebéd a hajón + 2 óra a szigeten',
    duration: '08:00 – 18:00',
    availability: 'Minden nap',
    fullDescription: `Éld át az Orange Bay programot prémium kivitelben, egy nagyobb, kényelmesebb és luxusabb hajó fedélzetén.


Reggel kb. 08:00 körül érkezik a transzfer a szállodádhoz, majd a kikötőbe viszünk. Innen indulunk a Vörös-tengerre a tágas VIP hajóval, ahol kényelmes belső terek és pihenőhelyek várnak.


A nap során snorkeling megállónál fedezheted fel a Vörös-tenger színes korallzátonyait és különleges élővilágát. A snorkeling felszerelést biztosítjuk.


Ezután megérkezünk az Orange Bay szigetre, ahol kb. 2 órát tölthetsz. Fürdés, napozás, pihenés és fotózás a fehér homokos parton és a türkizkék vízben.


Az ebédet a hajón szolgálják fel, így kényelmes környezetben pihenhetsz és élvezheted a tengeri kilátást.


A VIP élmény részei:
• Nagyobb, luxusabb hajó
• Snorkeling megálló
• Teljes snorkeling felszerelés
• Ebéd a hajón
• Kb. 2 óra az Orange Bay szigetén


Délután visszaindulunk a kikötőbe, majd transzferrel visszaviszünk a szállodádba.


A program sorrendje változhat az időjárástól és az aktuális helyzettől függően.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Prémium hajókirándulás
– Snorkeling megálló
– Snorkeling felszerelés
– Kb. 2 óra az Orange Bay szigetén
– Ebéd a hajón


Az ár nem tartalmazza:
– Személyes költések


Gyermekek:
– 5 éves kor alatt ingyenes`,
  },
  {
    id: 'orange-bay-megawish',
    name: 'Orange Bay & Megawish Island – Hajós kirándulás',
    category: 'tengeri',
    price: 38,
    image: '/images/orange-bay-megawish.jpg',
    tagline: 'Két sziget egy nap alatt – Orange Bay és Megawish Island snorkelinggel, ebéddel és italokkal.',
    duration: '08:00 – 18:00',
    availability: 'Hétfő • Szerda • Péntek',
    highlight: '2 sziget (Orange Bay + Megawish) + 1 snorkeling megálló + Ebéd és italok',
    fullDescription: `Két paradicsomi sziget egyetlen nap alatt – a Vörös-tenger legnépszerűbb hajós kirándulása!


Reggel kb. 08:00 körül érkezik a transzfer a szállodához, majd a kikötőbe viszünk. Innen indul a hajó a Vörös-tengerre.


Az első megálló egy snorkeling helyszín, ahol a Vörös-tenger színes élővilágát és korallzátonyait fedezheted fel. A víz kristálytiszta, a halak színesek – ez az élmény már önmagában megér egy kirándulást.


Ezután megérkezünk az Orange Bay szigetre, ahol kb. 1,5 óra szabadidő áll rendelkezésedre. Fürdés a sekély, türkiz vízben, pihenés a fehér homokos parton, napozás és fotózás – igazi paradicsomi élmény.


A második sziget a Megawish Island, ahol szintén kb. 1,5 órát tölthetsz. Ez a sziget egyedülálló hangulatával és gyönyörű strandjával vár – tökéletes hely a pihenésre, fürödésre és a Vörös-tenger szépségének élvezetére.


A hajón ebédet és italokat (meleg és hideg üdítők) is biztosítunk, így a nap során minden kényelmedről gondoskodunk.


Egy nap, ami a nyaralás egyik legjobb élménye lesz:
• 1 snorkeling megálló
• 1,5 óra Orange Bay szigetén
• 1,5 óra Megawish Island szigetén
• Ebéd és italok a hajón
• Fehér homokos part és türkiz víz


A program sorrendje változhat az időjárástól és az aktuális helyzettől függően.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Hajókirándulás
– 1 snorkeling megálló
– Teljes snorkeling felszerelés
– Ebéd a hajón
– Meleg és hideg üdítők


Az ár nem tartalmazza:
– Személyes költégek`,
  },
  {
    id: 'buvarkirandulas',
    name: 'Búvárkirándulás',
    category: 'tengeri',
    price: 30,
    image: '/images/diving.jpg',
    tagline: 'Egész napos búvárkirándulás Hurghadából a Vörös-tengeren, kezdőknek és haladóknak is.',
    highlight: '2 merülés oktatóval + Teljes felszerelés',
    duration: '08:00 – 17:00',
    availability: 'Minden nap',
    fullDescription: `Egész napos búvárkirándulás Hurghadából a Vörös-tengeren, kezdőknek és haladóknak is.


Reggel kb. 08:00 körül érkezik a transzfer a szállodához, majd a kikötőbe viszünk.


A hajóval a nyílt tengerre indulunk, ahol profi oktatók segítenek a felkészülésben.


A nap során két különböző helyszínen merülhetsz, és felfedezheted a Vörös-tenger lenyűgöző víz alatti világát.


Fedezd fel a tenger mélyét:
• 2 búvármerülés oktatóval
• Ideális kezdőknek is


A merülések között lehetőség van sznorkelingre vagy pihenésre a hajón.


Ebéd a fedélzeten.


Délután visszatérés a kikötőbe, majd transzfer a szállodába.
Érkezés kb. 17:00–18:00 között.

Egy felejthetetlen élmény a tenger alatt.


A program sorrendje változhat.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Hajókirándulás
– Teljes búvárfelszerelés
– 2 merülés oktatóval
– Ebéd


Az ár nem tartalmazza:
– Italok
– Személyes költések


Fontos információk:
– Búvárkodás 10 éves kortól
– Előzetes tapasztalat nem szükséges`,
  },
  {
    id: 'dolphin-house',
    name: 'Dolphin House – Delfin kirándulás',
    category: 'tengeri',
    price: 40,
    image: '/images/dolphins.jpg',
    tagline: 'Egész napos hajós kirándulás Hurghadából a Dolphin House területére, ahol vadon élő delfinekkel találkozhatsz.',
    highlight: 'Delfinekkel úszhatsz + Snorkeling',
    duration: '08:00 – 17:00',
    availability: 'Hétfő • Szerda • Szombat',
    fullDescription: `Egész napos hajós kirándulás Hurghadából a Dolphin House területére, ahol vadon élő delfinekkel találkozhatsz.


A transzfer reggel kb. 08:00 körül érkezik a szállodához, majd a kikötőbe viszünk.


Hajózás a nyílt tengeren, ahol több sznorkeling megálló vár rád a korallzátonyoknál.


Ha szerencséd van, delfineket is láthatsz, sőt akár együtt úszhatsz velük természetes környezetükben.


Egy különleges tengeri élmény:
• Delfin megfigyelés a nyílt tengeren
• Több snorkeling megálló


Ebéd a hajón.


Pihenés, fürdés és sznorkeling a nap folyamán.


Délután visszaindulunk, majd transzfer a szállodába.
Érkezés kb. 17:00–18:00 között.


A delfinek vadon élnek, ezért a megjelenésük nem garantált.


A program sorrendje változhat.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Hajókirándulás
– Snorkeling felszerelés
– Ebéd


Az ár nem tartalmazza:
– Italok
– Személyes költések


Gyermekek:
– 5 éves korig ingyenes`,
  },
  {
    id: 'dolphinarium',
    name: 'Dolphinarium látogatás',
    category: 'csaldi',
    price: 20,
    image: '/images/dolphinarium.jpg',
    tagline: 'Rövid, családbarát program Hurghadában, ahol látványos delfin- és oroszlánfóka show-t nézhetsz meg.',
    highlight: 'Delfin show + Oroszlánfóka show',
    duration: 'Transzfer kb. 14:00-kor',
    availability: 'Minden nap (délután)',
    fullDescription: `Rövid, családbarát program Hurghadában, ahol látványos delfin- és oroszlánfóka show-t nézhetsz meg.


A transzfer délután kb. 14:00-kor érkezik a szállodához.


Felvétel a szállodától, majd transzfer a delfináriumba.


A program során egy kb. 50 perces látványos show-t nézhetsz meg, ahol delfinek és oroszlánfókák mutatják be tudásukat.

A műsor után lehetőség van fotózásra vagy úszásra a delfinekkel (külön díj ellenében).


Ezután visszautazás a szállodába.


Egy különleges családi élmény:
• Delfin- és oroszlánfóka show
• Ideális családi program


Indulási idő:
– Déli turnus: kb. 14:00 (transzfer érkezése)


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer oda-vissza
– Belépő a show-ra


Az ár nem tartalmazza:
– Delfinekkel úszás (kb. 50–60€)
– Fotózás


Gyermekek:
– 3 éves korig ingyenes


Fontos információk:
– Gyerekeknek is ideális`,
  },
  {
    id: 'paradise-island',
    name: 'Paradise Island – Hajós kirándulás',
    category: 'tengeri',
    price: 25,
    image: '/images/paradise-island.jpg',
    tagline: 'Egész napos hajós kirándulás Hurghadából a Paradise Island szigetre, fehér homokos parttal és kristálytiszta vízzel.',
    highlight: '2 snorkeling megálló + Fehér homokos strand',
    duration: '08:00 – 18:00',
    availability: 'Minden nap',
    fullDescription: `Egész napos hajós kirándulás Hurghadából a Paradise Island szigetre, fehér homokos parttal és kristálytiszta vízzel.


Reggeli felvétel a szállodától, majd transzfer a kikötőbe.


Hajózás a Vörös-tengeren, ahol két snorkeling megálló vár rád a korallzátonyoknál.


Ezután érkezés a szigetre, ahol szabadidő strandolásra és pihenésre.


Egy tökéletes tengerparti nap vár rád:
• 2 snorkeling megálló
• Pihenés a szigeten


Ebéd a hajón, majd visszatérés délután.


Érkezés kb. 18:00 körül.


Egy nap, ami a nyaralás egyik legjobb élménye lesz.


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Hajókirándulás
– Snorkeling felszerelés
– Ebéd


Az ár nem tartalmazza:
– Személyes költések


Gyermekek:
– 5 éves korig ingyenes`,
  },
  {
    id: 'el-gouna',
    name: 'El Gouna élmény – Lagúnák és hajókirándulás',
    category: 'varosnezes',
    price: 60,
    image: '/images/el-gouna.jpg',
    tagline: 'Fedezd fel Egyiptom Velencéjét – hajózás lagúnákon, pihenés és városnézés egy programban.',
    highlight: 'Lagúna hajózás + Városnézés El Gounában',
    duration: '08:00 – 16:00',
    availability: 'Minden nap',
    fullDescription: `Fedezd fel Egyiptom Velencéjét – hajózás lagúnákon, pihenés és városnézés egy programban.


Felvétel a szállodából reggel, majd transzfer El Gounába.


Hajókirándulás a lagúnákon, pihenés, fürdés és snorkeling lehetőség.


Egy felejthetetlen nap vár rád:
• Hajózás a lagúnákon
• Városnézés El Gounában


Szabadidő a városban, majd ebéd a hajón.


Délután visszatérés a szállodába.


Érkezés kb. 16:00 körül.


Egy nap, amit nem fogsz elfelejteni.


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Hajókirándulás
– Ebéd és italok
– Snorkeling felszerelés


Az ár nem tartalmazza:
– Személyes költések`,
  },
  {
    id: 'parasailing',
    name: 'Parasailing – Ejtőernyős repülés',
    category: 'tengeri',
    price: 25,
    image: '/images/parasailing.jpg',
    tagline: 'Repülj a Vörös-tenger felett és élvezd a lélegzetelállító kilátást!',
    highlight: '7–8 perces repülés a tenger felett',
    duration: 'Kb. 1–2 óra',
    availability: 'Naponta 2x (reggel és délután)',
    fullDescription: `Repülj a Vörös-tenger felett és élvezd a lélegzetelállító kilátást!


Transzfer a szállodából, majd a kikötőbe.


Rövid eligazítás után következik a parasailing repülés a hajó mögött.


Egy felejthetetlen élmény vár rád:
• 7–8 perces repülés
• Egyedül vagy párosan


Ezután visszatérés és transzfer a szállodába.


Indulási idő:
– Reggeli turnus: kb. 08:00 (transzfer érkezése)
– Délutáni turnus: kb. 14:00 (transzfer érkezése)


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Felszerelés
– Repülés


Fontos információk:
– Max súly: 150 kg`,
  },
  {
    id: 'quad-safari',
    name: 'Quad Safari – Sivatagi túra',
    category: 'sivatagi',
    price: 25,
    image: '/images/quad.jpg',
    tagline: 'Izgalmas quad túra a sivatagban, beduin falulátogatással.',
    highlight: '40 km sivatagi túra + Beduin falu',
    duration: 'Kb. 3–4 óra',
    availability: 'Naponta 2x (reggel és délután)',
    fullDescription: `Izgalmas quad túra a sivatagban, beduin falulátogatással.


Felvétel a szállodából, majd transzfer a bázisra.


Rövid oktatás után quad túra a homokdűnéken.


Látogatás egy beduin faluban, tevegelés és tea.


Egy különleges sivatagi élmény vár rád:
• 40 km sivatagi túra
• Beduin élmény


Visszatérés a szállodába.


Indulási idő:
– Reggeli turnus: kb. 08:00 (transzfer érkezése)
– Délutáni turnus: kb. 14:00 (transzfer érkezése)


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Quad használat
– Oktatás
– Beduin látogatás
– Tea


Az ár nem tartalmazja:
– Személyes költékek


Fontos információk:
– Kendő (arafatka) és porvédő szemüveg a helyszínen is megvásárolható
– Érdemes előre beszerezni bazárokban olcsóbban
– Lehetőség van kis állatokkal fotózkodni:
  • kis oroszlán
  • majom
– A kisállatokkal való fotóztatást egy különálló cég biztosítja, a szolgáltatás díját közvetlenül náluk, a helyszínen kell fizetni.`,
  },
  {
    id: 'super-safari',
    name: 'Super Safari – Teljes sivatagi kaland',
    category: 'sivatagi',
    price: 30,
    image: '/images/super-safari-new.jpg',
    tagline: 'Izgalmas sivatagi program, ahol többféle járművet és élményt is kipróbálhatsz egyetlen nap alatt.',
    duration: '14:00 – 20:00',
    availability: 'Minden nap',
    highlight: 'Quad + buggy + jeep + Naplemente + Vacsora',
    fullDescription: `Izgalmas sivatagi program, ahol többféle járművet és élményt is kipróbálhatsz egyetlen nap alatt.


Felvétel a szállodából, majd transzfer a sivatagi bázisra.


Quad túra a homokdűnéken, majd buggy vezetés és jeep utazás.


Látogatás egy beduin faluban, tevegelés és tea.


Naplemente a sivatagban, majd vacsora és esti show műsor.


Visszatérés a szállodába.


Egy felejthetetlen sivatagi élmény vár rád:
• Quad + buggy + jeep
• Naplemente + vacsora


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Quad és buggy használat
– Jeep túra
– Beduin látogatás
– Tevegelés
– Vacsora
– Esti műsor


Az ár nem tartalmazza:
– Italok
– Személyes költések


Fontos információk:
– Kendő (arafatka) és porvédő szemüveg a helyszínen is megvásárolható
– Érdemes előre beszerezni bazárokban olcsóbban
– Lehetőség van kis állatokkal fotózkodni:
  • kis oroszlán
  • majom
– A kisállatokkal való fotóztatást egy különálló cég biztosítja, a szolgáltatás díját közvetlenül náluk, a helyszínen kell fizetni.`,
  },
  {
    id: 'jeep-safari',
    name: 'Jeep Safari – Sivatagi túra',
    category: 'sivatagi',
    price: 30,
    image: '/images/jeep-safari.jpg',
    tagline: 'Fedezd fel a sivatagot 4x4 terepjáróval és ismerd meg a beduin életet.',
    duration: '14:00 – 20:00',
    availability: 'Minden nap',
    highlight: 'Jeep off-road túra + Beduin élmény',
    fullDescription: `Fedezd fel a sivatagot 4x4 terepjáróval és ismerd meg a beduin életet.


Felvétel a szállodából, majd jeep túra a sivatagban.


Látogatás egy beduin faluban, tevegelés és tea.


Naplemente megtekintése, majd vacsora és show.


Visszatérés a szállodába.


Egy különleges sivatagi élmény vár rád:
• Jeep off-road túra
• Beduin élmény


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Jeep túra
– Beduin látogatás
– Tevegelés
– Vacsora
– Esti műsor


Az ár nem tartalmazza:
– Italok


Fontos információk:
– Kendő (arafatka) és porvédő szemüveg a helyszínen is megvásárolható
– Érdemes előre beszerezni bazárokban olcsóbban
– Lehetőség van kis állatokkal fotózkodni:
  • kis oroszlán
  • majom
– A kisállatokkal való fotóztatást egy különálló cég biztosítja, a szolgáltatás díját közvetlenül náluk, a helyszínen kell fizetni.`,
  },
  {
    id: 'batiskaf',
    name: 'Batiskaf – Üvegfenekű hajó + snorkeling',
    category: 'tengeri',
    price: 25,
    image: '/images/snorkeling.jpg',
    tagline: 'Fedezd fel a Vörös-tenger élővilágát anélkül, hogy lemerülnél.',
    duration: 'Kb. 3 óra',
    availability: 'Naponta 2x (reggel és délután)',
    highlight: 'Panoráma ablakos hajó + Snorkeling',
    fullDescription: `Fedezd fel a Vörös-tenger élővilágát anélkül, hogy lemerülnél.


Transzfer a szállodából, majd hajókirándulás.


Megfigyelés a hajó alsó szintjén, majd snorkeling a korallzátonynál.


Visszatérés a szállodába.


Egy különleges víz alatti élmény vár rád:
• Panoráma ablakos hajó
• Snorkeling lehetőség


Indulási idő:
– Reggeli turnus: kb. 08:00
– Délutáni turnus: kb. 14:00


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Hajókirándulás
– Snorkeling felszerelés


Az ár nem tartalmazza:
– Italok`,
  },
  {
    id: 'lovaglas',
    name: 'Lovaglás + fürdés a tengerben',
    category: 'csaldi',
    price: 35,
    image: '/images/lovaglas.jpg',
    tagline: 'Egy különleges élmény: lovaglás a tengerparton és fürdés a lóval.',
    duration: 'Kb. 2 óra',
    availability: 'Naponta 2x (reggel és délután)',
    highlight: 'Lovaglás a parton + Fürdés a lóval',
    fullDescription: `Egy különleges élmény: lovaglás a tengerparton és fürdés a lóval.


Transzfer az istállóhoz, majd lovaglás a parton.


Fürdés a lóval a tengerben, fotózás.


Visszatérés a szállodába.


Egy felejthetetlen élmény vár rád:
• Lovaglás a tengerparton
• Fürdés a lóval


Indulási idő:
– Reggeli turnus: kb. 08:00
– Délutáni turnus: kb. 14:00


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Lovaglás
– Fürdés a lóval
– Fotózás


Az ár nem tartalmazza:
– Tippek
– Egyéb költségek`,
  },
  {
    id: 'torokfurdo',
    name: 'Törökfürdő & Cleopatra SPA – Hurghada',
    category: 'csaldi',
    price: 30,
    image: '/images/spa.jpg',
    tagline: 'Pihentető SPA élmény Hurghadában, ahol kipróbálhatod a hagyományos törökfürdőt, masszázsokat és különböző kényeztető kezeléseket.',
    duration: '2–3 óra',
    availability: 'Minden nap',
    highlight: 'Törökfürdő + habmasszázs + Teljes relaxáció',
    fullDescription: `Pihentető SPA élmény Hurghadában, ahol kipróbálhatod a hagyományos törökfürdőt, masszázsokat és különböző kényeztető kezeléseket.


Transzfer a szállodából a SPA központba.


A program során gőzfürdők, bőrradír, habmasszázs, jakuzzi és pihenés vár rád.


A választott csomagtól függően különböző kezelések és masszázsok érhetők el.


A program végén visszatranszfer a szállodába.


Egy tökéletes relaxáció vár rád:
• Törökfürdő + habmasszázs
• Teljes relaxáció


Elérhető csomagok:

PROGRAM 1 – Törökfürdő
Ár: 30€
• Száraz gőzfürdő
• Nedves törökfürdő
• Bőrradír + habmasszázs
• Jakuzzi + pihenés

PROGRAM 2 – Cleopatra SPA
Ár: 45€
• Gőzfürdők
• Bőrradír + habmasszázs
• Arcpakolás
• Jakuzzi
• 45 perces teljes test masszázs

PROGRAM 3 – Gyógymasszázs
Ár: 40€
• 90 perces masszázs
• Pihenés és italok

VIP PROGRAM
Ár: 65€
• Teljes Cleopatra program
• Külön VIP szoba
• Extra italok és gyümölcs


A program sorrendje változhat.


Az ár tartalmazza:
– Hotel–hotel transzfer
– SPA kezelések (csomagtól függően)
– Italok


Az ár nem tartalmazza:
– Személyes költések
– Borravaló


Fontos információk:
– Nőknek női masszőr
– Férfiaknak férfi masszőr
– Öltöző és széf biztosított
– Ajánlott kényelmes ruházat

– Nincs szükség előre foglalásra
– Elég 1 nappal előtte jelezni WhatsAppon
– Fizetés a program indulásakor`,
  },
  {
    id: 'hula-hula-sziget',
    name: 'Hula Hula Sziget – Karibi hangulat a Vörös-tengeren',
    category: 'tengeri',
    price: 35,
    image: '/images/hula-hula.jpg',
    tagline: 'Karibi hangulatú szigetpihenés snorkelinggel és vízi játékokkal a Vörös-tengeren.',
    duration: '08:00 – 17:00',
    availability: 'Minden nap',
    highlight: 'Snorkeling + Vízi játékok + Szigetpihenés',
    fullDescription: `Ha valódi kikapcsolódásra vágysz, távol a zsúfolt partoktól és a rohanós programoktól, a Hula Hula Sziget tökéletes választás. Ez a különleges kis sziget Hurghada közelében a „mezítlábas luxus" életérzést kínálja: természetes környezet, nyugodt atmoszféra és az a fajta szabadság, amit egy tengerparti nyaralástól igazán várunk.


A program kényelmes indulással kezdődik a szállodádtól, majd hajóra szállunk, és a Vörös-tenger türkiz vizén haladva közelítjük meg a szigetet. Már az út is élmény: napsütés, tengeri szellő és a végtelen kék horizont kísér végig.


Útközben egy sznorkelezési megálló vár, ahol testközelből fedezheted fel a Vörös-tenger híres, színes élővilágát. A korallzátonyok között úszva trópusi halak és kristálytiszta víz vesz körül.


A szigetre érkezve fehér homokos part, rendezett napágyak, árnyékos pihenők és barátságos, laza hangulat fogad. Itt nincs sietség – a napod a pihenésről szól. Fürödhetsz a sekély, átlátszó vízben, napozhatsz a parton, készíthetsz látványos fotókat a karibi hangulatú háttérrel, vagy egyszerűen csak élvezheted a csendet egy hűsítő ital társaságában.


A Hula Hula Sziget program nem az extrém kalandokról szól – hanem a minőségi kikapcsolódásról. Ideális pároknak, baráti társaságoknak és mindenkinek, aki szeretné egy napra teljesen elengedni a hétköznapokat.


Egy felejthetetlen élmény vár rád:
• 1 snorkeling megálló a korallzátonynál
• Vízi játékok a hajón
• Kb. 2 óra pihenés a szigeten
• Fehér homokos part és türkiz víz


A program sorrendje változhat.


Az ár tartalmazza:
– Légkondícionált transzfer oda-vissza
– Hajókirándulás
– Snorkeling felszerelés
– Vízi játékok
– Ebéd a hajón
– Hideg és meleg üdítők


Az ár nem tartalmazza:
– Személyes költégek`,
  },
  {
    id: 'vip-hula-hula',
    name: 'VIP Hula Hula – Prémium hajós kirándulás',
    category: 'tengeri',
    price: 50,
    childPrice: '5 éves kor alatt ingyenes',
    image: '/images/vip-hajo-2.jpg',
    gallery: [
      '/images/vip-hajo-2.jpg',
      '/images/vip-hajo-1.jpg',
      '/images/vip-hajo-belso-1.jpg',
      '/images/vip-hajo-belso-2.jpg',
    ],
    tagline: 'A Hula Hula sziget élménye nagyobb, kényelmesebb és luxusabb hajóval, ebéddel és snorkelinggel.',
    duration: '08:00 – 17:00',
    availability: 'Minden nap',
    highlight: 'Luxushajó + Snorkeling + Ebéd a hajón + 2 óra a szigeten',
    fullDescription: `Éld át a Hula Hula sziget programját VIP kivitelben, egy nagyobb, kényelmesebb és luxusabb hajó fedélzetén.


Reggel kb. 08:00 körül érkezik a transzfer a szállodádhoz, majd a kikötőbe viszünk. A tágas VIP hajón kényelmes belső terek és pihenőhelyek teszik még kellemesebbé az utazást.


Útközben snorkeling megálló vár, ahol felfedezheted a Vörös-tenger színes korallzátonyait és különleges élővilágát. A snorkeling felszerelést biztosítjuk.


A Hula Hula szigetre érkezve kb. 2 órád lesz fürdésre, napozásra, pihenésre és fotózásra a fehér homokos parton, a türkizkék víz mellett.


Az ebédet a hajón szolgálják fel, így kényelmes környezetben pihenhetsz és élvezheted a tengeri kilátást.


A VIP élmény részei:
• Nagyobb, luxusabb hajó
• Snorkeling megálló
• Teljes snorkeling felszerelés
• Ebéd a hajón
• Kb. 2 óra a Hula Hula szigeten


Délután visszaindulunk a kikötőbe, majd transzferrel visszaviszünk a szállodádba.


A program sorrendje változhat az időjárástól és az aktuális helyzettől függően.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Prémium hajókirándulás
– Snorkeling megálló
– Snorkeling felszerelés
– Kb. 2 óra a Hula Hula szigeten
– Ebéd a hajón


Az ár nem tartalmazza:
– Személyes költések


Gyermekek:
– 5 éves kor alatt ingyenes`,
  },
  {
    id: 'mahmya-island',
    requiresAdvancePayment: true,
    name: 'Mahmya Island – All Inclusive hajós kirándulás',
    category: 'tengeri',
    price: 100,
    image: '/images/mahmya.jpg',
    tagline: 'Prémium hajós kirándulás fehér homokos szigetre all inclusive ellátással.',
    duration: '08:00 – 16:00',
    availability: 'Minden nap',
    highlight: 'Prémium sziget + All inclusive élmény',
    fullDescription: `Prémium hajós kirándulás fehér homokos szigetre all inclusive ellátással.


Hajózás a Mahmya szigetre, ahol egész nap pihenés, fürdés és snorkeling vár.


Ebéd és italok a tengerparti étteremben.


Visszatérés délután.


Egy különleges prémium élmény vár rád:
• Prémium sziget
• All inclusive élmény


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Hajókirándulás
– Ebéd és italok


Az ár nem tartalmazza:
– Alkoholos italok`,
  },
  {
    id: 'makadi-aquapark',
    name: 'Makadi Water World Aqua Park',
    category: 'csaldi',
    price: 60,
    image: '/images/aquapark.jpg',
    tagline: 'Egész napos vízi élmény több mint 50 csúszdával és medencével.',
    duration: '10:00 – 17:00',
    availability: 'Minden nap',
    highlight: '50+ csúszda + Családi program',
    fullDescription: `Egész napos vízi élmény több mint 50 csúszdával és medencével.


Transzfer a szállodából, majd érkezés az aquaparkba.


Egész napos szabad program csúszdákkal, medencékkel és pihenéssel.


Ebéd a helyszínen.


Visszatérés délután.


Egy tökéletes családi nap vár rád:
• 50+ csúszda
• Családi program


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Belépő
– Ebéd és italok


Az ár nem tartalmazza:
– Törölköző`,
  },
  {
    id: 'grand-aquarium',
    name: 'Grand Aquarium & Zoo',
    category: 'csaldi',
    price: 50,
    image: '/images/grand-aquarium.jpg',
    tagline: 'Fedezd fel a tengeri világot és egzotikus állatokat egy helyen.',
    duration: 'Kb. 3–4 óra',
    availability: 'Minden nap',
    highlight: 'Üveg alagút + 1200+ állat',
    fullDescription: `Fedezd fel a tengeri világot és egzotikus állatokat egy helyen.


Transzfer a szállodából, majd érkezés az akváriumba.


Szabad bejárás, fotózás és állatok megfigyelése.


Visszatérés a hotelbe.


Egy különleges élmény vár rád:
• Üveg alagút
• 1200+ állat


A program sorrendje változhat.


Az ár tartalmazza:
– Transzfer
– Belépő


Az ár nem tartalmazza:
– Személyes költékek`,
  },
  {
    id: 'snorkeling-teknosokkel',
    name: 'Snorkeling teknősökkel',
    category: 'tengeri',
    price: 90,
    image: '/images/teknos-snorkeling.jpg',
    tagline: 'Snorkeling vadon élő teknősökkel a Vörös-tengerben – egy felejthetetlen élmény.',
    duration: '08:00 – 17:00',
    availability: 'Hétfő • Péntek',
    highlight: 'Teknősök a természetes élőhelyükön + Snorkeling',
    fullDescription: `Snorkeling vadon élő teknősökkel a Vörös-tengerben – egy felejthetetlen élmény.


Reggel felvétel a szállodából, majd transzfer a kikötőbe.


Hajózás a teknősökhöz, ahol biztonságos körülmények között merülhetsz velük.


A program során snorkeling felszerelést biztosítunk, így közelről figyelheted meg a tengeri teknősöket.


Egy különleges élmény vár rád:
• Teknősök a természetes élőhelyükön
• Snorkeling


Délután visszatérés, transzfer a hotelbe.


A program sorrendje változhat.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Hajókirándulás
– Snorkeling felszerelés
– Ebéd


Az ár nem tartalmazza:
– Személyes költések`,
  },
  {
    id: 'eden-sziget',
    name: 'Eden Sziget – Instagram-kompatibilis paradicsom',
    category: 'tengeri',
    price: 75,
    image: '/images/eden-sziget.jpg',
    tagline: 'A Vörös-tenger legfotogénebb szigete – hinták, kilátópontok és türkiz víz.',
    duration: '08:00 – 16:00',
    availability: 'Minden nap',
    highlight: 'Snorkeling + Vízi játékok + Szigetpihenés + Fotózási lehetőségek',
    fullDescription: `Az Eden Sziget az egyik leglátványosabb és legfotogénebb partszakasz Hurghada közelében – egy igazi „nyári álom" a Vörös-tenger közepén. A sziget modern, laza hangulata és a gondosan kialakított strandrészek miatt különösen népszerű a fiatalos, élményközpontú utazók körében.


A program hajózással indul, útközben snorkelezési megállóval, ahol felfedezheted a Vörös-tenger gazdag élővilágát. A korallzátonyok és a színes halak látványa már önmagában különleges élményt nyújt, és tökéletes ráhangolódás a sziget hangulatára.


Az Eden Szigetre érkezve körülbelül 4 óra szabadidő áll rendelkezésedre, ami bőséges idő a teljes kikapcsolódásra. Fürödhetsz a sekély, kristálytiszta vízben, napozhatsz a fehér homokos parton, vagy elkészítheted azokat a bizonyos ikonikus fotókat a vízbe épített hintákon és kilátópontokon. A strand klubhangulata egyszerre nyugodt és vibráló – tökéletes kombinációja a pihenésnek és az élménynek.


Az ebéd és az üdítők a hajón biztosítottak, így a nap során minden adott a kényelmes, gondtalan kikapcsolódáshoz. Neked csak annyi a dolgod, hogy élvezd a napsütést, a tengert és azt a különleges atmoszférát, ami miatt az Eden Sziget az egyik legtrendibb választás a térségben.


Ez a program ideális baráti társaságoknak, pároknak, de bárkinek, aki egy stílusos, mégis természetközeli tengeri élményre vágyik.


Egy látványos nap vár rád:
• 1 snorkeling megálló a korallzátonynál
• 1 megálló vízi játékokra
• Kb. 2 óra pihenés a szigeten
• Vízbe épített hinták és kilátópontok
• Fehér homokos part és kristálytiszta víz


A program sorrendje változhat.


Az ár tartalmazza:
– Légkondícionált transzfer oda-vissza
– Hajókirándulás
– Snorkeling felszerelés
– Ebéd és üdítők a hajón
– Vízi játékok


Az ár nem tartalmazza:
– Személyes költégek`,
  },

  {
    id: 'orange-bay-plus',
    name: 'ORANGE BAY PLUS – Hajós kirándulás + Batiskaf',
    category: 'tengeri',
    price: 45,
    image: '/images/orange-bay-plus.jpg',
    tagline: 'Különleges egész napos tengeri program, amely az Orange Bay sziget élményét egy 45 perces batiskaf (félig tengeralattjáró) kirándulással és snorkelinggel kombinálja.',
    duration: '09:00 – 17:00',
    availability: 'Hétfő • Szerda • Szombat',
    highlight: '45 perc batiskaf + 3 óra Orange Bay + snorkeling + ebéd',
    fullDescription: `Orange Bay Plus – egy programban több vörös-tengeri élmény! 🏝️🐠


A program során hajóval indulunk a Vörös-tengerre, ahol egy különleges 45 perces batiskaf (félig tengeralattjáró) programon is részt vesztek. A víz alatti panorámaablakokon keresztül szárazon ülve figyelhetitek meg a Vörös-tenger színes élővilágát és koralljait.


Ezután az Orange Bay szigetre látogatunk, ahol körülbelül 3 órát tölthettek a gyönyörű homokos parton. Lesz idő fürdésre, pihenésre, napozásra és a sziget felfedezésére.


Az ebédet a szigeten, svédasztalos formában szolgálják fel.


A program része továbbá 1 snorkeling megálló egy korallzátonynál, ahol maszkkal és pipával fedezhetitek fel a Vörös-tenger víz alatti világát.


A program tartalmazza:
🚐 Hoteltől hotelig transzfer
🚢 Hajókirándulás
🟡 45 perces batiskaf (félig tengeralattjáró) program
🏝️ Kb. 3 óra az Orange Bay szigeten
🍽️ Svédasztalos ebéd a szigeten
🤿 1 snorkeling megálló korallzátonynál
🤿 Snorkeling felszerelés
🥤 Üdítő és víz


Ár: 45 € / fő


A program sorrendje változhat.


Az ár tartalmazza:
– Hotel–hotel transzfer
– Hajókirándulás
– 45 perces batiskaf program
– Kb. 3 óra az Orange Bay szigeten
– Svédasztalos ebéd a szigeten
– 1 snorkeling megálló korallzátonynál
– Snorkeling felszerelés
– Üdítő és víz`,
  },

  {
    id: 'ozirea-vip',
    name: 'Ozirea VIP – Prémium szigetprogram',
    category: 'tengeri',
    price: 75,
    image: 'https://ozirea.com/assets/dayuse/dayuse_20260620_221948_3c539a.webp',
    gallery: [
      'https://ozirea.com/assets/dayuse/dayuse_20260620_221948_3c539a.webp',
      'https://ozirea.com/assets/Restaurant/DSC01436.jpg',
    ],
    tagline: 'Prémium egész napos kikapcsolódás az Ozirea Islanden: tengerpart, medence, snorkeling és pihenés exkluzív környezetben.',
    duration: 'Egész napos program',
    availability: 'Minden nap',
    highlight: 'Ozirea Island + medence + snorkeling + svédasztalos ebéd',
    fullDescription: `Ozirea VIP – prémium szigetélmény a Vörös-tengeren. 🏝️✨

A nap során hajóval érkeztek az Ozirea Islandre, ahol modern, igényesen kialakított környezet, tengerpart és medence vár.

A program része egy snorkeling megálló is, ahol felfedezhetitek a Vörös-tenger korallzátonyait és színes tengeri élővilágát.

A szigeten körülbelül 3 óra szabadidő áll rendelkezésre pihenésre, fürdésre, napozásra és a medence használatára.

A programhoz svédasztalos ebéd tartozik, az étkezés alatt vízzel és üdítőkkel.

A program minden nap indul.

Ár: 75 € / fő

A program tartalmazza:
– Hotel–hotel transzfer Hurghada területén
– Hajókirándulás oda-vissza
– Belépés az Ozirea Islandre
– Kb. 3 óra szabadidő a szigeten
– Medencehasználat
– Snorkeling megálló
– Snorkeling felszerelés
– Svédasztalos ebéd
– Víz és üdítők az étkezés alatt

A program sorrendje és a tengeri megállók az időjárás, illetve az aktuális tengeri körülmények függvényében változhatnak.`,
  },

  {
    id: 'dolphin-house-scuba-diving',
    name: 'Dolphin House + Búvárkodás (1 merülés)',
    category: 'tengeri',
    price: 60,
    image: '/images/dolphins.jpg',
    tagline: 'Delfinek a természetes élőhelyükön és egy búvármerülés profi oktató kíséretében – két különleges vörös-tengeri élmény egy programban.',
    duration: '08:00 – 16:00',
    availability: 'Vasárnap • Kedd • Péntek',
    highlight: 'Dolphin House + 1 búvár merülés + ebéd + italok',
    fullDescription: `ÚJ PROGRAM HURGHADÁBÓL! 🐬🤿

Dolphin House + Búvárkodás – egyetlen nap alatt találkozhatsz a Vörös-tenger vadon élő delfinjeivel, és kipróbálhatod a búvárkodást is egy professzionális oktató kíséretében.

A program reggel indul, majd hajóval kihajózunk a gyönyörű Vörös-tengerre. Felkeressük a Dolphin House területét, amely a vadon élő delfinek természetes élőhelye. Itt lehetőség nyílhat arra, hogy természetes környezetükben figyeld meg őket.

A nap egyik különleges része egy búvár merülés. A merülés során professzionális búvároktató kísér, így biztonságosan fedezheted fel a Vörös-tenger víz alatti világát.

A program során jut idő úszásra, pihenésre és a hajó fedélzetén való kikapcsolódásra is.

Ebédet a hajón szolgálnak fel, az italok pedig benne vannak az árban.

📅 Indulási napok: vasárnap, kedd és péntek
🕗 Időtartam: 08:00 – 16:00
💰 Ár: 60 / fő

Az ár tartalmazza:
– Hajókirándulás a Vörös-tengeren
– Dolphin House meglátogatása
– Lehetőség vadon élő delfinek megfigyelésére
– 1 búvár merülés
– Professzionális búvároktató
– Búvárfelszerelés
– Úszási és pihenési lehetőség
– Ebéd a hajón
– Italok

Fontos: a delfinek vadon élő állatok, ezért a megfigyelésük vagy közelségük nem garantálható.

A program sorrendje az időjárási és tengeri körülmények függvényében változhat.`,
  },

];

export const programs = programDefinitions.filter((program) => !pausedProgramIds.has(program.id));

export const categories = [
  { id: 'tengeri' as const, label: 'Tengeri programok', icon: 'Anchor' },
  { id: 'sivatagi' as const, label: 'Sivatagi programok', icon: 'Sun' },
  { id: 'varosnezes' as const, label: 'Városnézés', icon: 'Landmark' },
  { id: 'csaldi' as const, label: 'Családi programok', icon: 'Users' },
];

export const BOOKING_COPY = {
  hu: {
    advanceTitle: 'Legalább 3 nappal előbb: foglalás és fizetés',
    advanceProgram: 'Ezt a programot legalább 3 nappal az indulás előtt le kell foglalni és ki kell fizetni.',
    advanceGeneral: 'A Mahmya Island és a repülős programok esetében a foglalást és a fizetést is legalább 3 nappal az indulás előtt kell intézni.',
    standardGeneral: 'A többi program a program előtti napon is foglalható, és nem szükséges előre fizetni.',
  },
  en: {
    advanceTitle: 'Book and pay at least 3 days ahead',
    advanceProgram: 'You must book and pay for this excursion at least 3 days before departure.',
    advanceGeneral: 'Mahmya Island and excursions by plane must be booked and paid for at least 3 days before departure.',
    standardGeneral: 'Other excursions can be booked the day before departure and do not require advance payment.',
  },
};

export const IMPORTANT_INFO = `– Nincs szükség előre foglalásra
– Elég 1 nappal előtte jelezni WhatsAppon
– Fizetés a program indulásakor:
  Revolut / Wise / EUR / USD / EGP készpénz
– A pontos indulási időt előző este küldjük`;

export const WHATSAPP_NUMBER = '+36206185741';
export const FACEBOOK_URL = 'https://www.facebook.com/profile.php?id=61571060835253';