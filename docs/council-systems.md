# Council meeting systems: the towns without a council box

Surveyed December 21, 2026, for when council boxes are built for more towns
(BACKLOG.md, "Council meetings for towns not on eSCRIBE").

## Update, December 23, 2026

- **CivicWeb is on** (app/lib/civicweb.js). Its robots.txt asks automated
  readers in general to stay out; Raj decided to read these public notices
  all the same, lightly and under our own name (councils.js says how).
- **86 CivicWeb towns, not 89.** Every portal's meeting places were read.
  Armstrong's is Armstrong, B.C., Hudson's an American city's, and
  Tecumseh's Tecumseh, Michigan; those three are left out.
- **Hamilton Township, by Cobourg, is on the site** since December 23. It was
  missing from the list of towns, because the city has the same name. Its
  website says its agendas are at `hamilton.civicweb.net`; the city's are on
  eSCRIBE. That makes 118 towns on eSCRIBE and 87 on CivicWeb.
- **Entries that aren't meetings are left out.** All 205 calendars were read:
  31 held some, mostly the week's mail to council (Barrie's "Circulation
  List", Guelph's "Information Items"), also proclamations, notices, minutes
  and test entries. isMeeting in app/lib/meetings.js names them;
  `/api/council?check=escribe&names=1` lists what the box shows and leaves
  out at each portal, to catch new kinds.
- **Brock and The North Shore are on the site.** Kingsville isn't: its
  second portal holds no meetings either, contrary to what is said below.
- **Moonbeam, North Glengarry and Perth East came off the site.** Their
  eSCRIBE portals had not one meeting in six months, so the box told
  readers "No meetings posted" of councils that do meet.

`/api/council?check=escribe&offset=0` lists what each portal holds, twenty at
a time, for the next such check.

## What was checked

Of the 413 towns and cities, **120 have a council box**: 119 on eSCRIBE
(app/lib/councils.js) and Toronto (TMMIS). **293 have none.** Each of those
was tried against the address patterns of two meeting systems, as the
eSCRIBE list itself was found in September:

- eSCRIBE, under other forms of the name: `pub-townof…`, `pub-cityof…`,
  `pub-townshipof…`, `pub-…township`, `pub-municipalityof…` (the plain name
  was tried in September)
- CivicWeb (iCompass/Diligent), `<name>.civicweb.net`, under the same forms

A made-up name gets no answer from either, so a hit is a real portal. Its
page title was checked against the town's name. Two other systems used in
Ontario can't be found this way: **Legistar** refuses every such request,
and **Diligent Community** answers for any name at all. A handful of
CivicWeb checks timed out, so a few more towns may turn out to be there.

## Results

| | Towns |
|---|---|
| On eSCRIBE under another name: the existing reader can show them | 3 |
| On CivicWeb, with a public meeting portal | 89 |
| On CivicWeb, documents only (agendas as files, no meeting calendar) | 17 |
| On CivicWeb, behind a sign-in | 6 |
| Not identified (Legistar, Diligent, their own website, or something else) | 178 |

### eSCRIBE under another name (3)

These need only an entry in `ESCRIBE` in councils.js, once their meeting
locations confirm the place (the September check dropped Dawson City,
Yukon, and Cochrane, Alberta, that way; `pub-cityofdawson` turned up again).

| Town | Portal |
|---|---|
| Brock | `pub-townshipofbrock.escribemeetings.com` |
| Kingsville | `pub-townofkingsville.escribemeetings.com` |
| The North Shore | `pub-townshipofthenorthshore.escribemeetings.com` |

Kingsville's plain-name portal exists but holds no meetings (councils.js);
`pub-townofkingsville` is the one in use.

### CivicWeb, public meeting portal (89)

One new reader for CivicWeb would give these towns a council box. Titles
marked in the third column may be another place of the same name: check
the meeting addresses before adding them.

| Town | Portal | Check |
|---|---|---|
| Addington Highlands | `addingtonhighlands.civicweb.net` |  |
| Algonquin Highlands | `algonquinhighlands.civicweb.net` |  |
| Alnwick/Haldimand | `alnwickhaldimand.civicweb.net` |  |
| Armstrong | `armstrong.civicweb.net` | same name in BC |
| Atikokan | `atikokan.civicweb.net` |  |
| Aylmer | `aylmer.civicweb.net` |  |
| Bancroft | `bancroft.civicweb.net` |  |
| Bluewater | `bluewater.civicweb.net` |  |
| Brighton | `brighton.civicweb.net` | common name |
| Brockville | `brockville.civicweb.net` |  |
| Brooke-Alvinston | `brookealvinston.civicweb.net` |  |
| Callander | `callander.civicweb.net` |  |
| Central Elgin | `centralelgin.civicweb.net` |  |
| Central Huron | `centralhuron.civicweb.net` |  |
| Centre Hastings | `centrehastings.civicweb.net` |  |
| Centre Wellington | `centrewellington.civicweb.net` |  |
| Chapple | `chapple.civicweb.net` |  |
| Cochrane | `cochrane.civicweb.net` | same name in Alberta |
| Deep River | `deepriver.civicweb.net` | same name in Connecticut |
| Deseronto | `deseronto.civicweb.net` |  |
| Dysart et al | `dysartetal.civicweb.net` |  |
| East Gwillimbury | `eastgwillimbury.civicweb.net` |  |
| Elizabethtown-Kitley | `elizabethtownkitley.civicweb.net` |  |
| Faraday | `faraday.civicweb.net` |  |
| Fauquier-Strickland | `fauquierstrickland.civicweb.net` |  |
| Fort Frances | `fortfrances.civicweb.net` |  |
| French River | `frenchriver.civicweb.net` |  |
| Georgian Bay | `georgianbay.civicweb.net` |  |
| Gore Bay | `gorebay.civicweb.net` |  |
| Greater Madawaska | `greatermadawaska.civicweb.net` |  |
| Greater Napanee | `greaternapanee.civicweb.net` |  |
| Greenstone | `greenstone.civicweb.net` |  |
| Grey Highlands | `greyhighlands.civicweb.net` |  |
| Hastings Highlands | `hastingshighlands.civicweb.net` |  |
| Hearst | `hearst.civicweb.net` |  |
| Highlands East | `highlandseast.civicweb.net` |  |
| Hornepayne | `townshipofhornepayne.civicweb.net` |  |
| Hudson | `hudson.civicweb.net` | titled "City of Hudson"; Ontario's Hudson is a township |
| Ignace | `ignace.civicweb.net` |  |
| Ingersoll | `ingersoll.civicweb.net` |  |
| Innisfil | `innisfil.civicweb.net` |  |
| Kapuskasing | `kapuskasing.civicweb.net` |  |
| Lake of Bays | `lakeofbays.civicweb.net` |  |
| Limerick | `limerick.civicweb.net` |  |
| Loyalist | `loyalist.civicweb.net` |  |
| Madawaska Valley | `madawaskavalley.civicweb.net` |  |
| Manitouwadge | `manitouwadge.civicweb.net` |  |
| Mapleton | `mapleton.civicweb.net` |  |
| Marmora and Lake | `marmoraandlake.civicweb.net` |  |
| McNab/Braeside | `mcnabbraeside.civicweb.net` |  |
| Meaford | `meaford.civicweb.net` |  |
| Midland | `midland.civicweb.net` | common name |
| Minden Hills | `mindenhills.civicweb.net` |  |
| Mono | `mono.civicweb.net` |  |
| Muskoka Lakes | `muskokalakes.civicweb.net` |  |
| New Tecumseth | `newtecumseth.civicweb.net` |  |
| Niagara Falls | `niagarafalls.civicweb.net` |  |
| North Frontenac | `northfrontenac.civicweb.net` |  |
| North Stormont | `northstormont.civicweb.net` |  |
| Northern Bruce Peninsula | `northernbrucepeninsula.civicweb.net` |  |
| Oliver Paipoonge | `oliverpaipoonge.civicweb.net` |  |
| Orillia | `orillia.civicweb.net` |  |
| Oro-Medonte | `oromedonte.civicweb.net` |  |
| Otonabee–South Monaghan | `otonabeesouthmonaghan.civicweb.net` |  |
| Perth | `perth.civicweb.net` | common name |
| Perth South | `perthsouth.civicweb.net` |  |
| Petrolia | `petrolia.civicweb.net` |  |
| Quinte West | `quintewest.civicweb.net` |  |
| Ramara | `ramara.civicweb.net` |  |
| Sarnia | `sarnia.civicweb.net` |  |
| Schreiber | `schreiber.civicweb.net` |  |
| Severn | `severn.civicweb.net` |  |
| Shuniah | `shuniah.civicweb.net` |  |
| Smooth Rock Falls | `townofsmoothrockfalls.civicweb.net` |  |
| South Frontenac | `southfrontenac.civicweb.net` |  |
| Springwater | `springwater.civicweb.net` |  |
| Stone Mills | `stonemills.civicweb.net` |  |
| Tay | `tay.civicweb.net` |  |
| Tecumseh | `tecumseh.civicweb.net` | titled "City of Tecumseh"; Ontario's Tecumseh is a town |
| Terrace Bay | `terracebay.civicweb.net` |  |
| Timmins | `timmins.civicweb.net` |  |
| Tiny | `tiny.civicweb.net` |  |
| Trent Hills | `trenthills.civicweb.net` |  |
| Tyendinaga | `tyendinagatownship.civicweb.net` |  |
| Warwick | `warwick.civicweb.net` | common name |
| Wawa | `wawa.civicweb.net` |  |
| West Perth | `westperth.civicweb.net` |  |
| Wollaston | `wollaston.civicweb.net` |  |
| Zorra | `zorra.civicweb.net` |  |

### CivicWeb, documents only (17)

The portal opens on its Document Center rather than a meeting list:
agendas are filed as documents. Possible later, with more care.

| Town | Portal | Check |
|---|---|---|
| Beckwith | `beckwith.civicweb.net` |  |
| Bonfield | `bonfieldtownship.civicweb.net` |  |
| Bracebridge | `bracebridge.civicweb.net` |  |
| Clarence-Rockland | `clarencerockland.civicweb.net` |  |
| Drummond/North Elmsley | `drummondnorthelmsley.civicweb.net` |  |
| Englehart | `englehart.civicweb.net` |  |
| Gravenhurst | `gravenhurst.civicweb.net` |  |
| Iroquois Falls | `iroquoisfalls.civicweb.net` |  |
| Kirkland Lake | `kirklandlake.civicweb.net` |  |
| Montague | `montague.civicweb.net` | same name in PEI |
| Norwich | `norwich.civicweb.net` | common name |
| Penetanguishene | `penetanguishene.civicweb.net` |  |
| Russell | `russell.civicweb.net` | common name |
| South Bruce Peninsula | `southbrucepeninsula.civicweb.net` |  |
| South-West Oxford | `southwestoxford.civicweb.net` |  |
| Trent Lakes | `trentlakes.civicweb.net` |  |
| Westport | `westport.civicweb.net` | titled "City of Westport"; Ontario's Westport is a village |

### CivicWeb, sign-in required (6)

Not public, so not usable: Admaston/Bromley, Carlow/Mayo, Chamberlain, Madoc, South Bruce, Tudor and Cashel.

### Not identified (178)

To be looked at by hand, largest first, when this work starts:

Adjala-Tosorontio, Ajax, Alberton, Alfred and Plantagenet, Armour, Arnprior, Ashfield–Colborne–Wawanosh, Asphodel–Norwood, Athens, Aurora, Baldwin, Bayham, Belleville, Billings, Black River-Matheson, Bonnechere Valley, Brethour, Bruce Mines, Brudenell, Lyndoch and Raglan, Burk's Falls, Burlington, Burpee and Mills, Calvin, Carling, Casey, Central Frontenac, Central Manitoulin, Chapleau, Charlton and Dack, Chisholm, Cobalt, Cockburn Island, Coleman, Conmee, Dawn-Euphemia, Dawson, Dorion, Dubreuilville, Ear Falls, East Zorra-Tavistock, Edwardsburgh/Cardinal, Emo, Enniskillen, Essa, Essex, Evanturel, Front of Yonge, Frontenac Islands, Gananoque, Gauthier, Gillies, Gordon/Barrie Island, Guelph/Eramosa, Haldimand, Harley, Harris, Havelock-Belmont-Methuen, Head, Clara and Maria, Hilliard, Hilton, Hilton Beach, Horton, Howick, Huntsville, Huron East, James, Jocelyn, Johnson, Joly, Kearney, Kerns, Killaloe, Hagarty and Richards, Killarney, La Vallee, Laird, Lake of the Woods, Larder Lake, Latchford, Laurentian Hills, Laurentian Valley, Leamington, Leeds and the Thousand Islands, Macdonald, Meredith and Aberdeen Additional, Machar, Machin, Magnetawan, Malahide, Marathon, Markham, Markstay-Warren, Matachewan, Mattawa, Mattawan, Mattice-Val Côté, McDougall, McGarry, McKellar, McMurrich/Monteith, Melancthon, Merrickville–Wolford, Middlesex Centre, Milton, Minto, Mississauga, Mississippi Mills, Moosonee, Morley, Morris-Turnberry, Mulmur, Nairn and Hyman, Neebing, Newbury, Niagara-on-the-Lake, Nipigon, Nipissing, Norfolk, North Algona Wilberforce, North Dumfries, North Huron, North Kawartha, Northeastern Manitoulin and the Islands, O'Connor, Oil Springs, Opasatika, Papineau-Cameron, Parry Sound, Pelee, Pelham, Pembroke, Perry, Petawawa, Pickle Lake, Plummer Additional, Plympton–Wyoming, Powassan, Prince, Prince Edward, Puslinch, Rainy River, Red Lake, Red Rock, Ryerson, Sables-Spanish Rivers, Sault Ste. Marie, Seguin, Selwyn, Sioux Lookout, Sioux Narrows-Nestor Falls, South Algonquin, South River, Southwold, Spanish, St. Clair, St. Joseph, St. Marys, St.-Charles, Stirling-Rawdon, Strong, Sundridge, Tarbutt, Tay Valley, Tehkummah, Temagami, The Blue Mountains, Thessalon, Thornloe, Val Rita-Harty, Wainfleet, Waterloo, West Nipissing, Whitchurch-Stouffville, White River, Whitestone, Whitewater, Wilmot, Windsor, Woodstock, Woolwich.
