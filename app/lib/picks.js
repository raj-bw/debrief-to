/* ---- Editor's Picks ----
   A short, hand-chosen list of stories worth reading in full. Unlike the
   feed, nothing here is collected automatically: a story is added by
   putting it in the list below.

   Each pick stays at the top of Editor's Picks for 60 days from the day the
   newsroom published it, then moves on its own to "Past picks", a plain
   list further down the same view. A pick can be given its own end date
   instead (`until`), such as one about an upcoming election, which moves
   down the day after the vote. Nothing needs deleting: the list below is
   the archive.

   A story is at most 14 days old on the day it's added as a pick (12 until
   December 21, 2026). Picks stayed at the top for 90 days until then.

   To add a pick, copy an entry and fill in:
     url        the story's address on the newsroom's own site
     title      the headline, as the newsroom wrote it
     source     the newsroom's name, as it appears on the About page
     published  the publication date (from the article page)
     description  one or two sentences, usually the newsroom's own summary
     image      optional: the article's preview image
     paywall    optional: true if the story is subscriber-only
     until      optional: when to move it to Past picks, instead of after 60 days,
                e.g. "2026-10-27T23:59:59-04:00" for the end of Oct 27 in Toronto
     added      the day it was added as a pick, e.g. "2026-12-21". The newest
                pick is also shown in the main feed for its first 7 days as a
                pick (see featuredPick); without this date, it counts from the
                day it was published.
     featured   optional: true on the one of several added the same day that
                the main feed should show, instead of the latest published
   ---- */

export const PICKS_LABEL = "Editor's Picks";
export const PICKS_DAYS = 60;
// The oldest a story can be on the day it's added as a pick
export const PICK_MAX_AGE_DAYS = 14;
// How long the newest pick is also shown in the main feed
export const FEATURE_DAYS = 7;

export const PICKS = [
  // Added Dec 27 2026
  {
    url: "https://www.torontotoday.ca/local/education/tdsb-investigation-independence-board-takeover-13159114",
    title: "‘They had their marching orders’: FOI raises questions about independence of investigation that led to school board takeover",
    source: "TorontoToday",
    published: "2026-12-22T14:31:00Z",
    added: "2026-12-27",
    featured: true,
    description: "Newly obtained records show PricewaterhouseCoopers was instructed to recommend TDSB supervision if any single financial condition was met",
    image: "https://www.vmcdn.ca/f/files/trillium/cp175434265.JPG;w=960",
  },
  {
    url: "https://www.cbc.ca/news/investigates/navigate-360-crime-stoppers-court-case-us-filings-9.7467612",
    title: "Why it took months — and a U.S. court deadline — for Crime Stoppers' tech vendor to warn victims of its hack",
    source: "CBC Toronto",
    published: "2026-12-21T09:00:00Z",
    added: "2026-12-27",
    description: "Navigate360 was facing a court-set deadline and mounting judicial pressure when it publicly admitted on Oct. 23 it had been hacked, more than seven months after it discovered the breach, CBC reports.",
    image: "https://i.cbc.ca/ais/6da73d09-6397-4c32-b3d6-d9442acf38fd,1797620975125/full/max/0/default.jpg?im=Crop%2Crect%3D%280%2C312%2C6000%2C3375%29%3B",
  },
  {
    url: "https://theijf.org/article/police-involved-deaths-increased-in-five-provinces-this-year",
    title: "Police-involved deaths increased in five provinces this year",
    source: "IJF",
    published: "2026-12-22T13:30:00Z",
    added: "2026-12-27",
    description: "An IJF analysis finds a national average of 14 police-involved deaths per month over the past five years",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/12/CP176789344.JPG",
  },
  {
    url: "https://spacing.ca/toronto/2026/12/22/exclusive-is-something-going-sideways-with-the-bike-lane-removal-contract/",
    title: "EXCLUSIVE: Is something going sideways with the bike lane removal contract?",
    source: "Spacing Toronto",
    published: "2026-12-22T11:00:03Z",
    added: "2026-12-27",
    description: "Why is the Ontario government slowing the process for finding contractors who will rip out the city’s main bike lanes?",
  },
  {
    url: "https://www.torontotoday.ca/local/education/closing-by-stealth-is-the-tdsb-planning-shutter-special-ed-schools-13157731",
    title: "‘Closing by stealth’: Is the TDSB planning to shutter special-ed schools?",
    source: "TorontoToday",
    published: "2026-12-23T21:11:40Z",
    added: "2026-12-27",
    description: "Several grades have been cut from two high-needs secondary schools in the Toronto District School Board. Parents are concerned what the board decisions mean for their children",
    image: "https://www.vmcdn.ca/f/files/torontotoday/images/education/tdsb-general-images/20260205-tdsblogo.jpg;w=960",
  },
  {
    url: "https://www.begiant.ca/stories/places/st-thomas-ont-homelessness",
    title: "The Ontario city that’s 11 people away from solving homelessness",
    source: "Be Giant",
    published: "2026-12-23T11:00:04Z",
    added: "2026-12-27",
    description: "How St. Thomas retooled its main street to house almost every person in town",
    image: "https://cdn.sanity.io/images/l3tzmu37/production/efeaa0cf5b908e9eb13599b8c587deffeb7be8a4-2880x2160.jpg?rect=0,324,2880,1512&w=1200&h=630&fit=crop&auto=format",
  },
  {
    url: "https://theijf.org/article/in-the-line-of-wildfire-the-growing-toll-of-the-climate-crisis-for-first-nations",
    title: "In the line of wildfire: The growing toll of the climate crisis for First Nations",
    source: "IJF",
    published: "2026-12-23T13:30:00Z",
    added: "2026-12-27",
    description: "Indigenous communities face outsized impacts on housing, hunting, air quality and mental health",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/12/CP176975186.JPG",
  },
  {
    url: "https://www.torontotoday.ca/local/politics-government/opp-hands-rcmp-probe-ford-government-jakes-house-paid-millions-to-13137504",
    title: "OPP hands RCMP probe of group the Ford government paid millions to",
    source: "TorontoToday",
    published: "2026-12-16T16:04:23Z",
    added: "2026-12-27",
    description: "The Ontario Provincial Police says it determined ‘the matter should be referred to another police service to avoid any potential perceived conflict of interest’",
    image: "https://www.vmcdn.ca/f/files/trillium/jakes-house-legend-of-distinction-event-doug-ford.jpg;w=960",
  },
  {
    url: "https://theijf.org/article/this-charity-grew-its-donations-by-nearly-1-000-in-a-decade-how-did-that-happen",
    title: "This charity grew its donations by nearly 1,000% in a decade. How did that happen?",
    source: "IJF",
    published: "2026-12-18T13:30:00Z",
    added: "2026-12-27",
    description: "Gift Funds Canada’s success shows how donor-advised funds are booming",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/12/robertomarca-money-3493777.jpg",
  },
  {
    url: "https://thegreenline.to/stories/kensington-market-proposed-hotel-development/",
    title: "Residents push back on proposed hotel development in Kensington Market",
    source: "The Green Line",
    published: "2026-12-22T20:58:50Z",
    added: "2026-12-27",
    description: "Kensington Market residents are concerned about a new proposed hotel development that would displace existing neighbourhood businesses.",
    image: "https://thegreenline.to/wp-content/uploads/2026/12/jason-ng-fdgYNRm76OA-unsplash-1024x683.webp",
  },
  {
    url: "https://www.aptnnews.ca/national-news/audit-of-notice-program-over-destruction-of-residential-school-survivor-testimony-needed-says-former-special-interlocutor/",
    title: "Audit of notice program over destruction of residential school Survivor testimony needed, says former special interlocutor",
    source: "APTN News",
    published: "2026-12-21T22:31:33Z",
    added: "2026-12-27",
    description: "Crown-Indigenous Relations and Northern Affairs Canada says notice campaign underway ahead of 2027 deadline",
    image: "https://www.aptnnews.ca/wp-content/uploads/2025/12/Youville-IRC-courtesy-NCTR.jpg",
  },
  {
    url: "https://thenarwhal.ca/ontario-plug-in-solar-panels/",
    title: "Two opposition bills could make solar power systems accessible to Ontarians",
    source: "The Narwhal",
    published: "2026-12-14T13:00:00Z",
    added: "2026-12-27",
    description: "‘We see renewable energy as an environmental justice priority,’ one advocate says of new legislation that could make smaller, more affordable solar power systems available",
    image: "https://thenarwhal.ca/wp-content/uploads/2026/12/CP174870434-1-1400x933.jpg",
  },
  // Added Dec 21 2026
  {
    url: "https://www.torontotoday.ca/local/politics-government/ford-government-wont-commit-public-release-study-emergency-department-staffing-needs-13152015",
    title: "Ford government won’t commit to public release of key study on emergency departments’ staffing needs",
    source: "TorontoToday",
    published: "2026-12-19T16:30:00Z",
    added: "2026-12-21",
    description: "Emergency department leaders say they believe it will show the province needs to dramatically increase spending",
    image: "https://www.vmcdn.ca/f/files/trillium/cp177379440.jpg;w=960",
  },
  {
    url: "https://www.torontotoday.ca/local/city-hall/ruthless-cuts-toronto-services-ford-new-deal-budget-chief-13144659",
    title: "‘Ruthless’ cuts coming to Toronto services as Ford backs out of New Deal, budget chief says",
    source: "TorontoToday",
    published: "2026-12-17T21:06:10Z",
    added: "2026-12-21",
    description: "City budget chief tells Torontonians to expect ‘cuts such as you’ve never seen before’",
    image: "https://www.vmcdn.ca/f/files/torontotoday/images/government/municipal/council-and-councillors/img_2187.JPG;w=960",
  },
  {
    url: "https://www.thetrillium.ca/news/politics/health-canada-looking-to-curb-consultations-on-pesticide-residue-allowed-in-food-record-shows-13144648",
    title: "Health Canada looking to curb consultations on pesticide residue allowed in food, record shows",
    source: "The Trillium",
    published: "2026-12-17T20:41:09Z",
    added: "2026-12-21",
    description: "Food safety and environmental groups accused the government of eroding pesticide guardrails to favour industry",
    image: "https://www.vmcdn.ca/f/files/trillium/cp177158941.JPG;w=960",
  },
  {
    url: "https://thenarwhal.ca/northern-ontario-glyphosate-moose-boreal-forest/",
    title: "Northern Ontario residents worry glyphosate use in forestry is harming white ‘spirit moose’",
    source: "The Narwhal",
    published: "2026-12-16T13:00:00Z",
    added: "2026-12-21",
    description: "Stop the Spray advocates see the genetically rare moose as a symbol of land stewardship. Scientists are still trying to figure out how much of a threat the herbicide poses",
    image: "https://thenarwhal.ca/wp-content/uploads/2026/12/ON-White-Moose-Clement-1-WEB-1400x830.jpeg",
  },
  {
    url: "https://theijf.org/article/most-canadian-arms-exporters-not-undertaking-human-rights-assessments-documents-reveal",
    title: "Most Canadian arms exporters not undertaking human rights assessments, documents reveal",
    source: "IJF",
    published: "2026-12-15T13:30:00Z",
    added: "2026-12-21",
    description: "Documents released through access to information law show the Crown corporation that brokers deals with foreign governments knows arms exporters are falling short",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/12/CP13269296.jpg",
  },
  {
    url: "https://theijf.org/article/more-than-50-provincial-officials-nationwide-have-investments-in-ai-companies-ijf-analysis-finds",
    title: "More than 50 provincial officials nationwide have investments in AI companies, IJF analysis finds",
    source: "IJF",
    published: "2026-12-14T13:50:00Z",
    added: "2026-12-21",
    description: "Experts say AI’s economic ubiquity is creating conflict of interest challenges for government officials",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/12/Legislature_Stock-Price-Graph.jpg",
  },
  {
    url: "https://thegreenline.to/stories/toronto-housing-advocates-demands/",
    title: "Everything that housing advocates are demanding from the City of Toronto",
    source: "The Green Line",
    published: "2026-12-14T04:00:45Z",
    added: "2026-12-21",
    description: "Toronto housing advocates recently shared wins, but they're asking for the City of Toronto to help them build on these triumphs.",
    image: "https://thegreenline.to/wp-content/uploads/2026/12/Aias-documenters-housing-wins-1024x576.png",
  },
  {
    url: "https://www.torontotoday.ca/local/transportation-infrastructure/ttc-investigates-contract-uk-lali-board-approval-13121680",
    title: "TTC boss approved ‘shocking’ $36 million extra to UK firm without explicit board approval",
    source: "TorontoToday",
    published: "2026-12-11T21:56:00Z",
    added: "2026-12-21",
    description: "TTC CEO Mandeep Lali has previously defended the decision to add millions to the UK firm's contract, saying it was ‘guided by’ a prior board decision.",
    image: "https://www.vmcdn.ca/f/files/torontotoday/images/government/municipal/toronto-city-staff/img_7098.JPG;w=960",
  },
  {
    url: "https://www.nationalobserver.com/2026/12/09/news/feds-environmental-assessment-oilsands-first-nations",
    title: "'Expand our graveyard': Feds refuse environmental assessment for plan to dump oilsands tailings into river",
    source: "National Observer",
    published: "2026-12-10T01:13:36Z",
    added: "2026-12-21",
    description: "The decision comes as Prime Minister Mark Carney pushes through legislation that will gut protections against the environmental and health harms of oil and gas development.",
  },
  // Added Dec 2 2026
  {
    url: "https://www.thetrillium.ca/news/social-services-and-society/ontario-missed-its-deadline-to-make-province-accessible-and-failed-to-track-thousands-of-organizations-for-compliance-ag-finds-13078355",
    title: "Ontario missed its deadline to make province accessible and failed to track thousands of organizations for compliance, AG finds",
    source: "The Trillium",
    published: "2026-12-01T16:01:00Z",
    description: "Audit found significant gaps in province’s oversight, including thousands of missing compliance reports, no formal complaints process and limited enforcement",
    image: "https://www.vmcdn.ca/f/files/sudbury/images/LocalImages/130421_nurses-wheelchair-health-pexels-rodnae-productions-6129583.jpg;w=960",
  },
  {
    url: "https://thegreenline.to/stories/hockey-diversity-alliance-toronto/",
    title: "How this grassroots league is diversifying hockey in Flemingdon Park",
    source: "The Green Line",
    published: "2026-11-30T15:00:00Z",
    description: "The Hockey Diversity Alliance wants to make the game reflect Canada’s diversity by giving low-barrier access to the sport to racialized youth across Toronto.",
    image: "https://thegreenline.to/wp-content/uploads/2026/11/HDA-3-1024x576.webp",
  },
  {
    url: "https://www.torontotoday.ca/local/health/how-life-saving-cancer-drugs-are-held-hostage-in-ontarios-negotiations-with-pharma-firms-13072035",
    title: "How life-saving cancer drugs are ‘held hostage’ in Ontario’s negotiations with pharma firms",
    source: "TorontoToday",
    published: "2026-11-29T19:45:00Z",
    description: "Expensive, niche drugs offer new chances at life for some cancer patients in Ontario — but hardball negotiation tactics are keeping them out of reach",
    image: "https://www.vmcdn.ca/f/files/trillium/nashapitzgrossman1.JPG;w=960",
  },
  {
    url: "https://www.thestar.com/news/gta/the-head-of-the-ttc-awarded-millions-to-a-u-k-firm-prompting-external-review/article_dce082f3-435f-4abe-aee4-cc75b1238df0.html",
    title: "The head of the TTC awarded millions to a U.K. firm, prompting external review",
    source: "Toronto Star",
    published: "2026-11-28T12:00:00Z",
    description: "TTC CEO Mandeep Lali says he followed procurement rules after sources say he awarded a contract without the requisite TTC board approval.",
    paywall: true,
  },
  {
    url: "https://theijf.org/brief/ai-minister-solomon-brother-lobbied-contract",
    title: "Company headed by AI minister’s brother lobbied feds nearly 50 times before getting $2.2M",
    source: "IJF",
    published: "2026-11-27T16:37:42Z",
    description: "Jordan Solomon is the president and CEO of Ecostrat and the brother of AI Minister Evan Solomon",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/11/CP177309781.JPG",
  },
  {
    url: "https://www.nationalobserver.com/2026/11/25/news/federal-department-deleting-its-teams-chats-after-seven-days-despite-staff",
    title: "A federal department is deleting its Teams chats after seven days, despite staff transparency concerns",
    source: "National Observer",
    published: "2026-11-26T18:22:02Z",
    description: "Microsoft Teams messages sent within a key federal department are being permanently deleted after just seven days.",
  },
  {
    url: "https://www.nationalobserver.com/2026/11/21/news/ai-data-centres-federal-memo",
    title: "Internal federal memo warns AI data centres could bring higher power bills, contaminants and rising emissions",
    source: "National Observer",
    published: "2026-11-21T08:55:08Z",
    description: "The memo was signed ten days before the federal government released its AI strategy, which claims that Canadian AI computing is “among the most sustainable on the planet.”",
  },
  {
    url: "https://theijf.org/article/quebecor-launched-a-lobbying-spree-days-before-going-public-with-31b-telus-merger-offer",
    title: "Quebecor launched a lobbying spree days before going public with $31B Telus merger offer",
    source: "IJF",
    published: "2026-11-20T13:50:00Z",
    description: "Country’s fourth-biggest telecom hires help to lobby in B.C., Ontario and federally ahead of announcing plan to acquire its competitor",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/11/CP174524300.JPG",
  },
  // Added Nov 24 2026
  {
    url: "https://www.nationalobserver.com/2026/11/23/news/ford-smith-double-down-oil-pipeline-ontario",
    title: "Ford and Smith double down on oil pipeline to Ontario",
    source: "National Observer",
    published: "2026-11-23T22:39:33Z",
    description: "Ontario Premier Doug Ford is continuing to push his vision for a new crude oil pipeline between Alberta and Ontario, which he says would bring “national security” to Canada.",
  },
  {
    url: "https://www.thetrillium.ca/news/health/premier-says-drugmakers-are-refusing-to-seek-approval-in-canada-as-he-defends-us-cancer-treatment-denials-13050325",
    title: "Premier says drugmakers are refusing to seek approval in Canada as he defends U.S. cancer treatment denials",
    source: "The Trillium",
    published: "2026-11-23T20:34:00Z",
    description: "‘My heart breaks for them,’ Ford said of patients fighting for access to treatment, as his government rejected a call to review and approve denied cases",
    image: "https://www.vmcdn.ca/f/files/trillium/whatsapp-image-2026-11-23-at-124335.jpeg;w=960",
  },
  {
    url: "https://theijf.org/brief/telesat-lobbied-feds-every-other-business-day-prior-to-2-3-billion-contract-award",
    title: "Telesat lobbied feds every other business day prior to $2.3-billion contract award",
    source: "IJF",
    published: "2026-11-23T03:20:41Z",
    description: "Federal Conservatives criticized the deal saying the PM had a conflict of interest due to his friendship with Telesat’s CEO. Carney has since implemented a formal ethics “screen”",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/11/CP2895355--1-.jpg",
  },
  {
    url: "https://thegreenline.to/stories/thorncliffe-park-rent-hikes/",
    title: "400 Thorncliffe Park tenants are saying no to one landlord’s rent hike",
    source: "The Green Line",
    published: "2026-11-20T20:42:40Z",
    description: "Tenants at 47 Thorncliffe Park Dr. are challenging rent increases in a building they say has barely been maintained by the landlord.",
    image: "https://thegreenline.to/wp-content/uploads/2026/11/2-1024x576.png",
  },
  {
    url: "https://www.torontotoday.ca/local/city-hall/ttc-investigation-consultant-billed-4k-per-day-ceo-13031433",
    title: "Meet the TTC’s ‘deputy CEO’: Consultant billed $4K per day to cash-strapped agency",
    source: "TorontoToday",
    published: "2026-11-18T18:15:00Z",
    description: "A consulting firm incorporated six days before Mandeep Lali took over as TTC CEO has since received at least two single-source contracts from the transit agency",
    image: "https://www.vmcdn.ca/f/files/torontotoday/images/transit/satpal-mandeep.png;w=960",
  },
  {
    url: "https://projects.thenarwhal.ca/breathing-lands/",
    title: "Deep in the breathing lands: a 1,700-km paddle to the centre of Ontario’s mining ambitions",
    source: "The Narwhal",
    published: "2026-11-18T16:51:13Z",
    description: "The mineral-rich region of northern Ontario is known also as the breathing lands — a massive carbon-storing peatland traversed by First Nations for millennia. Mining and roads could change that",
    image: "https://thenarwhal.ca/wp-content/uploads/2026/11/breathing-lands-header-site-1400x725.jpg",
  },
  {
    url: "https://www.nationalobserver.com/2026/11/18/news/rcmp-agent-embedded-major-projects-office-indigenous-policing",
    title: "Documents reveal RCMP agent embedded in the Major Projects Office",
    source: "National Observer",
    published: "2026-11-18T16:17:23Z",
    description: "An RCMP agent specializing in Indigenous policing is working in the federal government's Major Projects Office.",
  },
  {
    url: "https://www.cbc.ca/news/canada/toronto/ontario-government-legislation-osap-pause-9.7426005",
    title: "Part of new bill would prevent lawsuits against Ontario government over OSAP pause",
    source: "CBC Toronto",
    published: "2026-11-18T02:03:35Z",
    description: "The Ontario government is taking steps to protect itself from lawsuits related to its provincewide pause on financial assistance payments to students at private post-secondary institutions.",
  },
  {
    url: "https://www.thetrillium.ca/news/education-and-training/education-minister-defends-60m-digital-learning-platform-after-concerns-about-outdated-inappropriate-material-13028736",
    title: "Education minister defends $60M digital learning platform after concerns about outdated, inappropriate material",
    source: "The Trillium",
    published: "2026-11-17T21:18:23Z",
    description: "Paul Calandra says platform is 'updated as required,' after educators questioned whether the $60-million investment was adequately vetted",
    image: "https://www.vmcdn.ca/f/files/trillium/screenshot-2026-11-17-at-34601-pm.png;w=960",
  },
  // Added for launch, Nov 18 2026
  {
    url: "https://www.thetrillium.ca/news/the-trillium-investigations/ford-gov-pledged-175m-for-horse-racing-after-minister-raised-20k-of-political-donations-from-industry-13027672",
    title: "Ford gov pledged $175M for horse racing after minister raised $20K of political donations from industry",
    source: "The Trillium",
    published: "2026-11-17T18:52:00Z",
    description: "It’s part of a wider trend of how the Progressive Conservatives have fundraised in recent years",
    image: "https://www.vmcdn.ca/f/files/trillium/images/stancho-woodbine-kingsplate-2025.jpeg;w=960",
  },
  {
    url: "https://theijf.org/article/clean-harbors-sarnia-mercury",
    title: "Over the limit: Ontario toxic waste incinerator fined as mercury emissions soared",
    source: "IJF",
    published: "2026-11-17T14:00:00Z",
    description: "Clean Harbors says heavy metal released by Sarnia facility poses no risk to human health",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/11/IMG_3135.JPG",
  },
  {
    url: "https://www.thetrillium.ca/news/social-services-and-society/ford-government-audit-finds-kids-needs-not-bonuses-and-taj-mahal-offices-driving-up-childrens-aid-societies-costs-13024031",
    title: "Ford government audit finds kids’ needs, not bonuses and ‘Taj Mahal’ offices, driving up Children's Aid Societies’ costs",
    source: "The Trillium",
    published: "2026-11-16T21:45:25Z",
    description: "The third-party audit validated concerns from parents and child welfare workers about escalating costs for caring for kids with complex needs where provincial services are lacking",
    image: "https://www.vmcdn.ca/f/files/trillium/images/parsa2nov16.JPG;w=960",
  },
  {
    url: "https://www.readthemaple.com/amazon-workers-are-fighting-for-a-gta-union/",
    title: "Amazon Workers Are Fighting For A GTA Union",
    source: "The Maple",
    published: "2026-11-16T12:30:00Z",
    description: "The workers have joined forces with Unifor in a major, new unionization drive.",
    image: "https://storage.ghost.io/c/09/c4/09c4d01a-bbb3-47cd-86e0-7333b3184673/content/images/2026/11/amazon-canada.jpg",
  },
  {
    url: "https://breachmedia.ca/instead-of-supporting-grandparents-ontario-is-putting-money-into-private-group-homes/",
    title: "Instead of supporting grandparents raising children, Ontario is plowing money into private group homes",
    source: "The Breach",
    published: "2026-11-12T17:33:45Z",
    description: "In Ontario, ‘kinship’ caregivers struggle for support while cash from the child welfare system flows to privatized care.",
    image: "https://d1833qsio4cxsx.cloudfront.net/wp-content/uploads/2026/11/12122444/Article_GrandparentsCare_2026v1-414x276.png",
  },
  {
    url: "https://thenarwhal.ca/ontario-bill-140-recycling-garbage/",
    title: "How Ontario’s Bill 140 could trash some recyclables and build more landfills",
    source: "The Narwhal",
    published: "2026-11-12T13:00:00Z",
    description: "The Ford government’s latest omnibus bill rewrites the rules for the Blue Box program and makes more space for landfills and garbage incinerators",
    image: "https://thenarwhal.ca/wp-content/uploads/2026/11/CP2652484-1399x958.jpg",
  },
  {
    url: "https://theijf.org/brief/ccdi-data-centre-policies-ontario",
    title: "Tech, power and construction companies seek data centre friendly policies in Ontario",
    source: "IJF",
    published: "2026-11-10T13:00:00Z",
    description: "As some GTA municipalities hit pause on new data centres, Google, Meta and Amazon are pushing for policies favouring digital infrastructure in Ontario",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/11/CP176626913.JPG",
  },
  {
    url: "https://thenarwhal.ca/canada-pesticides-bill-pushback-2026/",
    title: "As Ottawa loosens pesticide rules, its own water tests keep detecting high-risk chemicals",
    source: "The Narwhal",
    published: "2026-11-09T13:00:00Z",
    description: "Pesticides with environmental risks Health Canada considers unacceptable could still be authorized for use, if the federal government deems them necessary for economic or food security",
    image: "https://thenarwhal.ca/wp-content/uploads/2026/11/11072024JakeLeguee087TS-1400x933.jpg",
  },
  {
    url: "https://thenarwhal.ca/ontario-bill-140-environmental-rights/",
    title: "How the Ford government’s new omnibus bill could affect Ontarians’ say in environmental decisions",
    source: "The Narwhal",
    published: "2026-11-04T11:30:00Z",
    description: "The Ontario government’s proposed Bill 140 would create exemptions for public posting on the environmental registry and limit avenues for residents to raise concerns",
    image: "https://thenarwhal.ca/wp-content/uploads/2023/05/ON-development-DuffinsPreserve-CKL106DRAP-1400x933.jpg",
  },
  {
    url: "https://theijf.org/article/migrant-workers-visa-applications",
    title: "Record numbers of Canadian foreign workers claim abuse by employers",
    source: "IJF",
    published: "2026-11-03T13:50:00Z",
    description: "More than 15,000 applied for emergency permit last year, leading to longer wait times",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/11/_MG_5596.webp",
  },
  {
    url: "https://thegreenline.to/stories/toronto-chinatown-city-council-candidates/",
    title: "Toronto councillors outline plan to protect Chinatown",
    source: "The Green Line",
    published: "2026-10-28T20:30:31Z",
    description: "Toronto Chinatown residents ask Spadina Fort-York and University-Rosedale candidates about affordability and cultural preservation plans.",
    image: "https://thegreenline.to/wp-content/uploads/2026/10/CHINATOWN--1024x768.webp",
  },
  {
    url: "https://www.thetrillium.ca/news/energy-and-the-environment/ontario-environment-minister-hopes-to-burn-more-garbage-build-more-landfills-12952369",
    title: "Ontario environment minister hopes to burn more garbage, build more landfills",
    source: "The Trillium",
    published: "2026-10-28T19:58:35Z",
    description: "Ontario's environment minister hopes to burn more garbage for energy and build more landfills as the province runs out of space to dump its trash.",
    image: "https://www.vmcdn.ca/f/files/shared/feeds/cp/2026/10/3f6d0fdb82d78f07c8e2a10a27594ed53f404dc5d2df237b12d037633738a0a6.jpg;w=960",
  },
  {
    url: "https://thenarwhal.ca/canada-youth-climate-change-case/",
    title: "Canadian youth ask courts to hold governments accountable for meaningful climate action",
    source: "The Narwhal",
    published: "2026-10-26T21:33:14Z",
    description: "A landmark trial in Canada is part of a growing global wave of climate litigation testing whether governments can be held legally responsible for failing to protect people from a warming world.",
    image: "https://thenarwhal.ca/wp-content/uploads/2026/10/Natl-FireSmart-Yellowknifeevacuation-PatKane-HayRiver_Summer_005-1400x933.jpg",
  },
  {
    url: "https://theijf.org/brief/finance-minister-discussed-west-coast-pipeline-with-enbridge",
    title: "Finance minister discussed West Coast pipeline with Enbridge",
    source: "IJF",
    published: "2026-10-22T12:00:00Z",
    description: "Briefing note reveals Champagne sought Enbridge CEO’s view before federal government championed pipeline project.",
    image: "https://storage.ghost.io/c/f9/62/f9622874-fed0-4058-bf3d-67605eb66d47/content/images/2026/10/CP177015511.JPG",
  },
  {
    url: "https://spacing.ca/toronto/2026/09/28/exclusive-inside-the-contract-to-rip-out-torontos-bike-lanes/",
    title: "EXCLUSIVE: Inside the contract to rip out Toronto’s bike lanes",
    source: "Spacing Toronto",
    published: "2026-09-28T16:00:00Z",
    description: "Spacing obtained the RFP for the Ford government's bike lane removal, and it looks even worse than thought.",
  },
  {
    url: "https://thenarwhal.ca/trc-residential-school-records-connie-walker-2026/",
    title: "Canada plans to destroy thousands of residential school testimonies",
    source: "The Narwhal",
    published: "2026-09-28T12:00:00Z",
    description: "The 38,000 testimonies are the largest body of evidence about children’s experiences in these institutions. Journalist Connie Walker and lawyer Kimberly Murray say losing it would mean losing history.",
    image: "https://thenarwhal.ca/wp-content/uploads/2026/09/Karlene-Harvey-Truth-and-Reconciliation-2026-illustration-1400x788.jpeg",
  },
  {
    url: "https://spacing.ca/toronto/2026/09/17/election-2026-how-to-read-a-candidates-platform/",
    title: "Election 2026: How to Read a Candidate’s Platform",
    source: "Spacing Toronto",
    published: "2026-09-17T16:00:00Z",
    // About the municipal election, so it stays up to the day after the vote
    until: "2026-10-27T23:59:59-04:00",
    description: "How to look past campaign slogans like “Fix the TTC” to the assumptions behind them, and what they ask voters to accept about the problem.",
  },
  {
    url: "https://www.readthemaple.com/mp-landlords/",
    title: "Find Out If Your MP Is A Landlord Or Invested In Real Estate",
    source: "The Maple",
    published: "2026-09-09T04:30:00Z",
    description: "The Maple examined and analyzed MPs’ disclosure forms and compiled the results.",
    image: "https://storage.ghost.io/c/09/c4/09c4d01a-bbb3-47cd-86e0-7333b3184673/content/images/size/w1200/2026/09/ca-landlords-3.jpg",
  },
];

// "current" (inside its 60 days, or before its own `until` date), "past",
// or null for a pick dated more than a day ahead or without a usable date.
function stage(p, now) {
  const t = Date.parse(p.published);
  if (!Number.isFinite(t) || t > now + 86400000) return null;
  const end = p.until ? Date.parse(p.until) : t + PICKS_DAYS * 86400000;
  return now <= end ? "current" : "past";
}
const newestFirst = (a, b) => Date.parse(b.published) - Date.parse(a.published);

// The picks at the top of Editor's Picks, newest first.
export function currentPicks(now = Date.now()) {
  return PICKS.filter((p) => stage(p, now) === "current").sort(newestFirst);
}

// Every pick that has moved down to Past picks, newest first.
export function pastPicks(now = Date.now()) {
  return PICKS.filter((p) => stage(p, now) === "past").sort(newestFirst);
}

/* The pick shown in the main feed, between the stories: the most recently
   added one (of several added together, the one marked `featured`, or else
   the latest published), for its first FEATURE_DAYS days as a pick. Most
   readers never open Editor's Picks, so this is how they meet one. Null
   when the newest pick is older than that. */
export function featuredPick(now = Date.now(), list = PICKS) {
  const since = (p) => Date.parse(p.added || p.published);
  const newest = list
    .filter((p) => stage(p, now) === "current" && Number.isFinite(since(p)) && since(p) <= now)
    .sort((a, b) => since(b) - since(a) || Boolean(b.featured) - Boolean(a.featured) || newestFirst(a, b))[0];
  return newest && now - since(newest) <= FEATURE_DAYS * 86400000 ? newest : null;
}
