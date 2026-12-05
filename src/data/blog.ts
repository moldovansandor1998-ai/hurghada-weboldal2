export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImage: string;
  publishedAt?: string;
  seoTitle?: string;
}

export const blogPosts: BlogPost[] = [
  {
    slug: 'elso-nyaralas-hurghadaban-3-kirandulas',
    title: 'Első nyaralás Hurghadában: 3 kirándulás, 3 különböző élmény',
    seoTitle: 'Első nyaralás Hurghadában: 3 kirándulás',
    excerpt: 'Három kirándulás az első hurghadai nyaraláshoz: Orange Bay hajóval, kairói piramisok és Grand Aquarium. Tippek az időbeosztáshoz és a foglaláshoz.',
    coverImage: '/images/orange-bay-new.jpg',
    publishedAt: '2026-12-05',
    content: `Ha először jársz Hurghadában, nem kell minden napra programot szervezned. Egy hajós nap, egy kairói kirándulás és egy rövidebb helyi program már három egészen más élményt ad. Így a szállodában és a parton is marad időd pihenni.

## 1. Orange Bay, ha a Vörös-tenger az első a listádon

Ha egyetlen egész napos hajókirándulást választasz, én ezzel kezdenék. A szigeten strandolhatsz, útközben pedig két sznorkelmegálló van. A felszerelést és az ebédet a hajóúthoz adjuk. Akkor jó választás, ha a strandolást és a zátonyokat ugyanazon a napon szeretnéd látni.

[Nézd meg az Orange Bay hajókirándulást](/program/orange-bay)

## 2. Kairó és a GEM, ha a piramisokat is látni szeretnéd

Ezen a túrán a gízai piramisok és a Szfinx mellett a Nagy Egyiptomi Múzeumot (GEM) is megnézheted. Ez a három közül a leghosszabb kirándulás: a transzfer már hajnalban indul, a visszaérkezés késő este várható. Másnapra én nem terveznék kora reggeli indulást.

[Nézd meg a kairói piramisos és múzeumos programot](/program/kairo-gem)

## 3. Grand Aquarium, ha csak fél napra mozdulnál ki

Az akvárium jó választás, ha gyerekkel utazol, vagy nem szeretnél még egy egész napos túrát. A program körülbelül 3–4 órás, így a nap másik felére még belefér a strand vagy a medence.

[Nézd meg a Grand Aquarium programot](/program/grand-aquarium)

## Három fizetős program mellé ajándék Super Safari

Ha ugyanabban a foglalásban mindhárom fizetős programon részt veszel, választhatsz egy ajándék Super Safari-időpontot is. A kedvezmény a részvételi díjra vonatkozik; egyes szállodáknál transzferfelár lehet. [Az ajánlat részletei](/ajanlatok)

A [programlistán](/programok) megnézheted az aktuális árakat és indulási napokat. Összeállíthatod a saját programjaidat és fizethetsz egyben online kártyával. Ha inkább induláskor fizetnél, egyeztesd a foglalást velünk WhatsAppon.`,
  },
  {
    slug: 'korallbarat-naptej-hurghadaban',
    title: 'Miért fontos a korallbarát naptej Hurghadában?',
    excerpt: 'A nyaralás nemcsak a pihenésről szól – vigyázz a Vörös-tenger élővilágára a megfelelő naptej választásával.',
    coverImage: '/images/blog-korall-naptej.jpg',
    content: `A nyaralás nemcsak a pihenésről szól, hanem arról is, hogy vigyázzunk arra a környezetre, ahol éppen vagyunk. Hurghada környékén a Vörös-tenger élővilága különösen érzékeny, ezért nagyon fontos, hogy milyen naptejet használunk.

Sokan nem tudják, de bizonyos naptejek olyan anyagokat tartalmaznak, amelyek károsíthatják a korallokat és a tengeri élőlényeket. Ezért érdemes tudatosan választani.

Mire figyelj naptej választáskor?

– Ne tartalmazzon oxybenzone-t vagy octocrylene-t
– Kerüld a mikroműanyagot tartalmazó termékeket
– Ha lehet, válassz fizikai fényvédőt

A korallbarát naptejek nemcsak a környezetet védik, hanem a bőrödnek is jobbak lehetnek, főleg érzékeny bőr esetén.

Alternatív megoldás:

Sznorkelezéshez ajánlott UV-védős pólót viselni, ami csökkenti a naptej használatát és védi a bőrt is.

Egy kis odafigyeléssel te is hozzájárulhatsz ahhoz, hogy a tengeri élővilág sokáig megmaradjon.`,
  },
  {
    slug: 'idojaras-hurghadaban',
    title: 'Időjárás Hurghadában – mikor érdemes utazni?',
    excerpt: 'Sokan kérdezik, hogy mikor a legjobb idő Hurghadába utazni. A válasz egyszerű: szinte egész évben.',
    coverImage: '/images/blog-idojaras.jpg',
    content: `Sokan kérdezik, hogy mikor a legjobb idő Hurghadába utazni. A válasz egyszerű: szinte egész évben.

Téli hónapok:

– nappal 20–30°C
– este hűvösebb lehet
– szelesebb idő előfordul

Nyár:

– nagyon meleg (35–40°C)
– szinte mindig napsütés

Ami fontos:

– eső nagyon ritka
– a nap szinte mindig süt
– a szél befolyásolja a hőérzetet

Tenger hőmérséklet:

– télen sem megy 20°C alá
– nyáron nagyon kellemes

Összességében:

Hurghada egész évben jó választás, csak az számít, hogy mennyire szereted a meleget.`,
  },
  {
    slug: 'idojaras-egyiptomban',
    title: 'Milyen az időjárás Egyiptomban?',
    excerpt: 'Mikor érdemes utazni Hurghadába? Minden évszak előnyeit és hátrányait összegyűjtöttük.',
    coverImage: '/images/blog-weather.jpg',
    content: `Egyiptom egész évben napos, ezért szinte bármikor ideális úti cél. Hurghadában nagyon kevés az eső, a napsütés viszont garantált.

Nyáron (június–augusztus) nagyon meleg van, gyakran 35–40 fok fölött. Ez főleg azoknak ideális, akik szeretik a forróságot és a tengerpartot.

Tavasszal és ősszel (március–május, szeptember–november) a legkellemesebb az idő. Ilyenkor nincs extrém hőség, mégis tökéletes a strandoláshoz és kirándulásokhoz.

Télen (december–február) nappal 20–25 fok körül van, estére viszont lehűlhet. Ez az időszak ideális városnézéshez és programokhoz.

Ha a tökéletes egyensúlyt keresed, akkor a tavasz és az ősz a legjobb választás.`,
  },
  {
    slug: 'sim-kartya-egyiptomban',
    title: 'SIM kártya Egyiptomban',
    excerpt: 'Hogyan legyen mobilneted Hurghadában gyorsan és olcsón? Tippek az internet használathoz.',
    coverImage: '/images/blog-sim.jpg',
    content: `Egyiptomban a mobilinternet könnyen elérhető, és érdemes is használni, főleg ha programokra mész vagy navigáció kell.

A reptéren már lehet SIM kártyát vásárolni, de sokszor drágább. Jobb megoldás, ha városban veszed meg hivatalos szolgáltatónál (pl. Vodafone, Orange).

Általában pár euróért kapsz több gigabájtos csomagot, ami bőven elég egy nyaralásra.

Fontos:
– mindig kérd meg az eladót, hogy aktiválja
– ellenőrizd, hogy működik-e

Alternatíva:
Használhatsz eSIM-et is, ha a telefonod támogatja.

Összességében a helyi SIM a legegyszerűbb és legolcsóbb megoldás.`,
  },
  {
    slug: 'borravalo-egyiptomban',
    title: 'Borravaló Egyiptomban',
    excerpt: 'Mennyit illik adni? Segítünk eligazodni a baksis világában.',
    coverImage: '/images/blog-tips.jpg',
    content: `Egyiptomban a borravaló a mindennapok része, és szinte minden szolgáltatásnál szokás adni.

Ez nem kötelező, de elvárt, és a helyiek nagy része ebből él.

Általános irány:
– kisebb szolgáltatás: 1–2€
– idegenvezető / sofőr: 5–10€
– étterem: 5–10%

Fontos:
Mindig apró pénzzel készülj.

Ne érezd kötelezőnek, de ha elégedett vagy, érdemes adni – sokat jelent nekik.

Ez Egyiptomban a tisztelet jele.`,
  },
];
