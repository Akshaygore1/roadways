# Desi Roads SEO tickets

**Provisional draft · 12 December 2026 · Worldwide · Google Search**

Help more people discover Desi Roads, start a drive and return. Measure non-brand search clicks and the share of organic visits that start a drive. Track branded searches separately as a signal of recognition.

**Zero budget.** Use free tools only. Skip subscriptions, trials, paid APIs, paid placements and purchases. Both worldwide timelines and the country comparison are analyzed. Related queries and actual site performance remain open.

## Research refresh, 28 December 2026

**The gap has closed.** Indian truck simulators already run in the browser, so do not claim to be the first or only one.

| Competitor | What it shows |
| --- | --- |
| [Indian Truck Simulator 3D on Y8](https://www.y8.com/games/indian_truck_simulator_3d) | 5.7M plays since May 2019. Y8 says it is desktop only. Copies sit on many portals. |
| [Truck Simulator Real on CrazyGames](https://www.crazygames.com/game/truck-simulator-real-qio) | Indian trucks, 44,107 votes since November 2025. Desktop and mobile. |
| [Horn OK Bharat](https://hornokbharat.com/) | Closest rival. Domain registered 13 November 2026. NH48 and Manali-Leh routes, jobs, tolls, buses and seven guide pages. |
| [Bharat Truck Simulator](https://bharattrucksimulator.com/) | Domain registered 3 October 2026. Endless highway, multiplayer, phone and wheel steering. Rated 18+. |
| [Safar Game](https://safargame.wiki/) | Tribute site to another developer's Indian road-trip game, with guide pages. |
| [Indian Truck Simulator by IronFort](https://www.indiantrucksimulator.com/) | Steam release planned for 2027. Owns the exact-match domain. |

**Demand.** Google autocomplete (India, English interface) shows wording, not volume. Search counts and Google rankings remain unknown.

| Intent | Suggestions seen | Decision |
| --- | --- | --- |
| Play online | indian truck simulator online free, indian truck game online play free, indian truck driving game online, indian lorry game online, real indian truck game online | Main homepage target. |
| Play on PC | indian truck simulator pc online play, indian truck game for pc | Homepage. Say it runs on a PC without a download. |
| Hindi and Hinglish | truck wala game, truck wala game indian, ट्रक वाला गेम, ट्रक गेम इंडियन | Best candidate for ticket 12. Many suggestions want a download. |
| Brands | tata truck game online, ashok leyland truck game | Skip. These are trademarks and the game has no licence. |
| Bus | indian bus simulator online play, indian sleeper bus simulator online | Skip unless the game adds a bus. |
| Routes | No suggestions for "manali leh truck game" or "mumbai pune ghat game" | Use routes to make the game distinct, not as keyword targets. |
| Desi Roads | Suggestions are mostly restaurants and other businesses | Always pair the name with "Indian Truck Simulator". |

**Live site problems**

- [ ] `https://www.desiroads.space/` returns error 522. See [infra ticket 02](./infra-changes-needed/02-redirect-www.md).
- [ ] Unknown URLs return the homepage with status 200. A 404 page is in the local build. See [infra ticket 01](./infra-changes-needed/01-deploy-and-check-404.md).
- [ ] The live homepage does not mention deliveries or the Mumbai to Pune route. The new description, FAQs and `/mumbai-pune-truck-route/` guide are in the local build.

**Positioning.** Lead with "Indian Truck Simulator Online", then deliveries and the Mumbai to Pune ghat once they are live. Mobile play is an advantage over Y8, but not over CrazyGames or Horn OK Bharat.

**Recommended order**

1. Fix the two URL problems and release the local build after testing.
2. Set up Search Console (02) and analytics (07).
3. Submit to CrazyGames. [Its limits](https://docs.crazygames.com/requirements/technical/) are a 50 MB initial download, 20 MB for the mobile homepage, and 250 MB in total (50 MB without its SDK). `public/` holds about 92 MB of assets, so measure the initial download first. Resolve radio rights (05) before submitting.
4. Publish short gameplay clips and contact Indian truck-game creators (13).
5. Build one Hindi page (12) if Search Console shows Hindi or Hinglish impressions.

## Worldwide interest over time

Google Trends, all categories, supplied `multiTimeline.csv`. The 52 complete weeks run from 7 December 2025 through 5 December 2026. The week starting 6 December was still in progress at export and is excluded. Values are mean weekly interest scores from the same comparison, on a 0-100 scale.

| Search term | 52 weeks | 16 Aug - 10 Oct | 11 Oct - 5 Dec | Decision |
| --- | ---: | ---: | ---: | --- |
| truck games | 67.48 | 63.13 | 38.00 | Broadest interest every week. Check whether searchers want a collection before targeting this phrase. |
| truck simulator online | 7.25 | 5.13 | 5.38 | Keep the browser-play promise prominent. |
| truck driving game | 5.85 | 5.38 | 3.88 | Secondary wording for the game description. |
| indian truck simulator | 4.54 | 3.13 | 5.63 | Lead with the game's distinctive setting. Interest rebounded in November. |
| relaxing driving game | <1 | 0 | <1 | Keep relaxation in the pitch as a feature. |

The last two columns of scores compare consecutive eight-week periods. The Indian simulator term peaked at 10 in the week of 8 November and held at 6 for the next three weeks. The second download, `multiTimeline (1).csv`, is identical to the original and counted once.

### Focused homepage comparison

`multiTimeline (2).csv` covers the same 52 complete weeks with a different set of terms. Compare scores only within each table. The three sparse terms are summarized by the number of weeks Google reported zero. Low interest can fall below the reporting threshold.

| Search term | 52-week mean | 16 Aug - 10 Oct | 11 Oct - 5 Dec | Weeks scored zero |
| --- | ---: | ---: | ---: | ---: |
| truck simulator online | 48.94 | 36.13 | 35.38 | 0 |
| indian truck simulator | 31.44 | 21.75 | 38.50 | 0 |
| indian truck game online | <1 | 0 | <1 | 45 |
| indian truck simulator online | 0.15 | 0 | 0.13 | 49 |
| relaxing driving game | 0.08 | 0 | 0.13 | 50 |

**Homepage decision.** Lead with “Indian Truck Simulator” and use “Play Free Online” to describe the benefit. In the focused comparison, interest in the first term rose 77% across the two eight-week periods. Excluding the week of 8 November from both series puts the recent averages at 34.29 for “indian truck simulator” and 34.71 for “truck simulator online”. The recent lead depends on that peak. Keep both intents on one page and check clicks and drive starts after release. Neither export measures country rankings, monthly search counts or site traffic.

## Country comparison

Google Trends, all categories, 7 December 2025 to 12 December 2026. The supplied `geoMap.csv` lists 250 countries and territories. All 17 with reported values appear below. The other 233 rows are blank. Each percentage is a term's share of the five compared searches **within that country**. A dash means no value was reported. Displayed shares are rounded.

| Country | Indian truck simulator | Truck simulator online | Truck games | Truck driving game | Relaxing driving game |
| --- | ---: | ---: | ---: | ---: | ---: |
| India | 30% | 9% | 49% | 12% | <1% |
| Nepal | 26% | 9% | 48% | 17% | - |
| Bangladesh | 11% | 12% | 69% | 8% | - |
| Pakistan | 9% | 11% | 68% | 12% | - |
| Japan | 4% | 10% | 78% | 8% | - |
| South Korea | 4% | 9% | 81% | 6% | - |
| Poland | 2% | 23% | 70% | 5% | - |
| France | 2% | 13% | 79% | 6% | - |
| Germany | 1% | 16% | 76% | 7% | - |
| South Africa | 1% | 12% | 81% | 6% | - |
| Philippines | 1% | 10% | 83% | 6% | - |
| Canada | 1% | 5% | 87% | 7% | - |
| Australia | 1% | 4% | 90% | 5% | - |
| Brazil | <1% | 35% | 61% | 4% | - |
| United States | <1% | 3% | 92% | 5% | <1% |
| Bulgaria | - | 14% | 86% | - | - |
| Vietnam | - | 22% | 69% | 9% | - |

**What to test.** Keep one worldwide homepage. India and Nepal were the only two countries where “indian truck simulator” exceeded “truck simulator online”. Lead with the Indian setting in those markets. In Brazil, Poland and Vietnam, test the free browser-play message first. “Truck games” led in all 17 countries, but this broad term can also describe a collection of games.

These are English queries. Market size, language preference, ad revenue and the geographic distribution of Desi Roads players remain unknown. Use actual search clicks and drive starts to decide where localization is worth doing.

## Working keyword map

| Search intent | Queries to validate worldwide | Destination and decision |
| --- | --- | --- |
| Play immediately | indian truck simulator, truck simulator online, truck driving game | Keep one playable homepage at `/`. Mention free play without installation. |
| Discover the brand | desi roads, desi roads game, desi roads truck simulator | Use the same homepage and consistent branding. |
| Explore related games | truck wala game online, truck wali game, ट्रक वाला गेम ऑनलाइन | Test Hindi demand and language preference before building a localized experience. |
| Learn the controls | desi roads controls, how to reverse in desi roads, desi roads autopilot | Answer in a linked handbook at `/how-to-play/`. |
| Relax and drive | indian highway driving game, relaxing driving game online, night truck driving game, monsoon driving game | Test playable presets on `/` first. |
| Explore the artwork | indian truck art, horn ok please truck art | Consider an illustrated story only if visitors want this and the game has original material to show. |
| Download or install | indian truck simulator apk, truck simulator mod apk, truck simulator pc download | Exclude. Desi Roads runs in a browser. |

**Evidence behind the map** · [Highbrow](https://www.highbrowinteractive.com/games/indian-truck-simulator) and [IronFort](https://www.indiantrucksimulator.com/) use the broad game name for Android and PC products. [Gameforge](https://gameforge.com/en-US/littlegames/indian-cargo-truck-simulator/) competes on free browser play. [Desi Cargo Run](https://mindblown.ai/games/truck-game-desi-cargo-run) uses both Hinglish variants, while [PLIX](https://plix.gg/hi/games/real-indian-truck-cargo-truck-transport) offers Hindi content. These examples establish competing formats. These examples do not establish rankings in any country.

## Work order

P0 establishes the baseline and fixes existing discovery issues. P1 improves play, sharing and conversion. P2 covers experiments and monetization. Start any ticket whose blockers are complete. IDs link to the full ticket. All tickets are drafts. Account changes, deployments, outreach and publishing require separate authorization.

| ID | Priority | Deliverable | Blocked by |
| --- | --- | --- | --- |
| [01](#01-research-worldwide-demand-for-free) | P0 | Worldwide demand and country comparisons | None |
| [02](#02-establish-the-google-search-baseline) | P0 | Index status and search baseline | None |
| [03](#03-clarify-the-playable-homepage) | P0 | Visible game introduction and accurate search previews | None |
| [04](#04-consolidate-duplicate-trip-urls) | P0 | Clean URLs and sitemap | None |
| [05](#05-resolve-radio-permissions) | P0 | Confirmed rights or a safe audio fallback | None |
| [06](#06-give-players-a-trustworthy-contact-and-privacy-page) | P1 | Developer, contact and privacy information | None |
| [07](#07-measure-organic-visits-that-become-drives) | P1 | Gameplay conversion and return metrics | 06 |
| [08](#08-publish-the-drivers-handbook) | P1 | Searchable controls and troubleshooting | None |
| [09](#09-improve-the-first-drive-on-mobile) | P1 | Faster first drive and WebGL recovery | None |
| [10](#10-make-night-and-monsoon-trips-shareable) | P1 | Campaign-ready trips and attribution | 07 |
| [11](#11-review-results-and-select-one-expansion) | P1 | Evidence-based page and keyword decisions | 01, 02, 03, 07 |
| [12](#12-pilot-one-search-landing-page) | P2 | One distinct localized or editorial experience | 11 |
| [13](#13-earn-referrals-with-a-gameplay-campaign) | P2 | Measurable creator campaign and brand assets | 10 |
| [14](#14-prepare-an-ad-and-sponsorship-pilot) | P2 | Ad readiness and sponsor proposal | 05, 06, 07 |

## 01 Research worldwide demand for free

**Blocked by** None.

**Deliverable** A dated keyword map that explains which terms deserve a page, which share a page and which to skip.

- [x] Analyze the first five-term worldwide timeline and compare recent interest with the preceding eight weeks.
- [x] Analyze all 250 rows in the country comparison. Preserve every reported percentage and distinguish missing values from low shares.
- [ ] Review rising related queries from [the original worldwide comparison](https://trends.google.com/trends/explore?date=2025-12-07%202026-12-12&q=indian%20truck%20simulator,truck%20simulator%20online,truck%20games,truck%20driving%20game,relaxing%20driving%20game). Compare browser-play terms with local wording in [Brazil](https://trends.google.com/trends/explore?geo=BR&date=today%2012-m&q=truck%20simulator%20online,simulador%20de%20caminh%C3%A3o%20online,jogos%20de%20caminh%C3%A3o), [Poland](https://trends.google.com/trends/explore?geo=PL&date=today%2012-m&q=truck%20simulator%20online,symulator%20ci%C4%99%C5%BCar%C3%B3wki,gry%20ci%C4%99%C5%BCar%C3%B3wki) and [Vietnam](https://trends.google.com/trends/explore?geo=VN&date=today%2012-m&q=truck%20simulator%20online,game%20l%C3%A1i%20xe%20t%E1%BA%A3i).
- [x] Run a [focused homepage comparison](https://trends.google.com/trends/explore?date=2025-12-07%202026-12-12&q=indian%20truck%20simulator,indian%20truck%20simulator%20online,indian%20truck%20game%20online,truck%20simulator%20online,relaxing%20driving%20game) and refine the title in 03.
- [ ] Repeat for promising terms from the [99 keyword ideas](./desi-roads-ahrefs-global.txt), comparing similar-sized terms together.
- [ ] Keep the search term, source, dates, comparison group and geography with each export. [Trends scores](https://support.google.com/trends/answer/4365533) measure relative interest. A zero can indicate insufficient data. Do not sum scores across countries or compare scores from separately scaled charts.
- [ ] For promising countries, enter one seed at a time in [Ahrefs Free Keyword Generator](https://ahrefs.com/keyword-generator). Record the selected country and save the visible suggestions and any estimates shown. Skip upgrade prompts. Mark unavailable numbers unknown. Keep selected-country checks separate from worldwide coverage.
- [ ] Compare public results for browser games, app stores and videos. Record search language, observable location and relevant game URLs. Check local phrasing before publishing translations.
- [ ] Use [Ahrefs clustering guidance](https://ahrefs.com/blog/keyword-clustering/) and actual result overlap to confirm one primary target per page. Update the map and explain any changes to the provisional priorities.

## 02 Establish the Google Search baseline

**Blocked by** None. Needs the site's Search Console property or an owner export.

**Deliverable** A dated baseline against which the next release can be evaluated.

- [ ] Use [URL Inspection](https://support.google.com/webmasters/answer/9012289/) on the homepage. Record indexing status, Google's selected primary URL, last crawl and whether rendered content includes the handbook. Check sitemap processing and report specific errors.
- [ ] Export the last 28 complete days and preceding 28 days for Web Search without a country filter. Export the Countries report alongside the global totals. Separate mobile and desktop, brand and non-brand, pages and queries. Record clicks, impressions, click-through rate and average position.
- [ ] Record the time window and release dates. If history is sparse, report the available dates and gaps. Capture the pre-change period before comparing any release.

## 03 Clarify the playable homepage

The title and game heading are in the local build. Narrow-screen layout and gameplay still need browser verification. The original metadata smoke assertions expect older copy and relative preview URLs.

**Blocked by** None. Refine the proposed copy using free research and Search Console data.

**Deliverable** A visitor immediately understands the game and can drive without an extra start screen.

- [x] Try the title **Indian Truck Simulator - Play Free Online | Desi Roads** and a visible main heading **Desi Roads - Indian Truck Simulator**. Describe the road as inspired by NH 44. Mention free mobile and desktop browser play, touch controls and no installation.
- [x] Put the introduction and access to the existing handbook in ordinary HTML outside the initially closed drawer. Preserve an unobstructed road and controls on narrow screens. Avoid a blocking overlay.
- [x] Align page description, social previews, app manifest and game data with real features. Use the brand name consistently in [site name data](https://developers.google.com/search/docs/appearance/site-names). Verify the preview image and absolute URL. Remove unsupported language, affiliation and ad-free claims. Keep useful visible FAQs.
- [x] Inspect built HTML without running the game. Record that the existing smoke assertions expect older title, description and relative preview URLs. Reconcile those expectations only when test edits are authorized.

## 04 Consolidate duplicate trip URLs

Local development and preview servers returned 200 for both sitemap pages and 404 for an unknown path. A night trip retained the homepage canonical. Live hosting rules and in-game state restoration remain unverified.

**Blocked by** None.

**Deliverable** Shared trips restore player settings while search engines receive a consistent preferred URL.

- [ ] Verify the preferred HTTPS homepage, redirects for supported alternate hosts, and an actual 404 for unknown routes. Record any hosting fixes separately if access is unavailable.
- [ ] Confirm that theme, camera, autopilot, radio and campaign parameters retain supported behavior. Equivalent home URLs should all declare `https://desiroads.space/` as their [canonical URL](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls). Do not redirect away trip settings.
- [x] Include only indexable primary URLs in the sitemap. Use accurate modification dates or omit them. Check robots permissions, sitemap discovery and direct loading of each listed URL. Later page tickets must maintain these rules.

## 05 Resolve radio permissions

On hold at owner request. Keep the current radio unchanged.

**Blocked by** None. Owner input may be needed on existing permissions.

**Deliverable** A game and campaign soundtrack with documented permission for each intended use.

- [ ] Check written approval for game integration against [Spotify Widget Terms](https://developer.spotify.com/documentation/embeds/terms). Record the decision without committing private agreements.
- [ ] Without approval, use engine and road audio or music licensed for the intended use. Keep driving, mute controls and old shared trips functional when radio is unavailable.
- [ ] Update radio controls, handbook, previews and privacy disclosures together. Verify separate rights for any audio used in promotional clips.

## 06 Give players a trustworthy contact and privacy page

Built locally at `/about/` and `/privacy/`. Recheck hosting and analytics disclosures before launch.

**Blocked by** None.

**Deliverable** Players and prospective partners can identify the creator, get help and understand data use.

- [x] Add a linked About and Contact page with the original game story, support guidance and an owner-approved public contact for sponsorships.
- [x] Publish an accessible privacy page based on actual storage, embedded services and data flows. Review [Google publisher disclosures](https://support.google.com/publisherpolicies/answer/10437794) before adding ads. Update the page when analytics, audio or ads change.
- [x] Verify both pages open directly without WebGL, link back to play and follow the URL rules in 04.

## 07 Measure organic visits that become drives

**Blocked by** 06 Give players a trustworthy contact and privacy page.

**Deliverable** A report separating search visits from people who actually play.

- [ ] Define a manual drive start as first movement following player input. Count automatic starts separately, including shared autopilot links. Count each start type at most once per session.
- [ ] Report eligible organic landing sessions, manual starts, active driving time, first kilometre, completed share actions and returning players where measurable. A copied link is distinct from a referred visit. Exclude background time and avoid counting a reset as a new visitor.
- [ ] Group by source, device and landing page without collecting raw URLs, personal identifiers or Spotify data. Respect applicable consent choices. Check sample counts and document gaps before using figures with sponsors.

## 08 Publish the driver's handbook

Complete in the local build. Deployment is pending.

**Blocked by** None.

**Deliverable** A player can find help through search or the game and return to the road.

- [x] Publish `/how-to-play/` as standalone HTML with keyboard and touch controls, reversing, leaving autopilot, resetting, changing cameras, headlights, lighting, sharing and basic WebGL troubleshooting.
- [x] Keep quick controls in the game. Link to the full handbook through a normal link, and provide a clear return to play without losing a running trip unnecessarily.
- [x] Verify unique title, heading, description, preferred URL, sitemap entry and direct navigation from the production build. The guide must remain readable without WebGL.

## 09 Improve the first drive on mobile

The local build requests only the selected sky on startup and provides a retry dialog for rendering failures. Default trips defer 144,746 bytes of sky files. Device timing and recovery behavior still need verification.

Local performance comparison on 12 December 2026 used three fresh Chromium contexts per production build, 390 × 844 CSS pixels, device pixel ratio 3, touch emulation, autopilot and external requests blocked. The headless software-rendering benchmark sampled 20 frame intervals after five warmup intervals. Median frame rate rose from 1.40 to 1.67 FPS. Median time to the first sampled animation callback fell from 8.53 to 8.11 seconds, with overlapping ranges. Resource transfers stayed near 3.03 MB. These measurements do not establish physical phone performance or input latency.

On 28 December 2026 the seat fabric scans were converted from 4K JPEG to 2K WebP. That cuts the first desktop visit from about 71 MB to about 22 MB, and phones save about 2.4 MB.

Touch rendering now caps pixel ratio at 1.5 and uses 1024-pixel shadows. All screens have a 3.69 megapixel drawing buffer cap. Check sharpness, steering response and frame pacing on hardware before lowering quality further.

**Blocked by** None.

**Deliverable** A visitor on a slower phone can start driving sooner or see useful recovery instructions.

- [ ] Record cold-load transfer size, first playable frame and time to first input response on a documented mobile profile. Repeat three times and compare medians under the same conditions.
- [ ] Address the largest measured delay first. Check initial sky and texture work, audio loading and optional third-party requests. Demonstrate improvement without degrading steering or trip restoration.
- [ ] Present readable help and a retry path when WebGL fails. Track [Core Web Vitals](https://web.dev/articles/vitals) separately when field data exists. Target 75th-percentile LCP at most 2.5 s, INP at most 200 ms and CLS at most 0.1.

## 10 Make night and monsoon trips shareable

Local implementation includes two preset links, native sharing, copying and a trip source tag. Browser verification and event reporting remain open.

**Blocked by** 07 Measure organic visits that become drives.

**Deliverable** A player can open a featured night or monsoon drive and send that setup to a friend.

- [x] Surface the existing presets through explicit actions. Preserve keyboard copying and offer native sharing where available, with a working copy fallback.
- [ ] Verify theme, camera and autopilot round trips, including default values. Explain that a link restores settings rather than the exact road position.
- [ ] Distinguish a share attempt, successful share or copy, and a visit from a tagged link. Keep all presets on the homepage canonical and out of the sitemap.

## 11 Review results and select one expansion

**Blocked by** 01 Research worldwide demand for free, 02 Establish the Google Search baseline, 03 Clarify the playable homepage, 07 Measure organic visits that become drives.

**Deliverable** A decision to improve the homepage, pilot one new page or collect more evidence.

- [ ] Compare 28 complete post-release days with the baseline worldwide and by country, query group and device. Record any missing analytics history. Compare organic play rate only across periods with matching measurement.
- [ ] For impressions with weak click-through at comparable positions, review search previews. For clicks with few starts, inspect mobile loading and intent. Flag overlapping pages that answer the same need.
- [ ] Choose a new page only with distinct search intent, evidence of demand and useful original content. Otherwise document why the existing page suffices and leave 12 parked. Record the decision and the next review date.

## 12 Pilot one search landing page

**Blocked by** 11 Review results and select one expansion, with a positive decision.

**Deliverable** One useful page for a distinct audience. Pick just one option.

- [ ] For localization, use the language supported by the results and provide reviewed local copy, controls and help with a visible language switch and [reciprocal language links](https://developers.google.com/search/docs/specialty/international/localized-versions). For truck art, show annotated original in-game details and link to the truck. For a driving mode, offer a distinct playable experience and mode-specific guidance.
- [ ] Include original visuals, unique page metadata, direct-load support, a self-referencing canonical, internal links and a sitemap entry. Avoid [near-identical doorway pages](https://developers.google.com/search/docs/essentials/spam-policies).
- [ ] Review incremental relevant queries and drives after 28 complete days. Document whether to keep, improve or consolidate the pilot before adding another.

## 13 Earn referrals with a gameplay campaign

**Blocked by** 10 Make night and monsoon trips shareable.

**Deliverable** A small, measurable launch kit for creators and game directories.

- [ ] Prepare original clips for midnight, monsoon and golden hour, each with a matching tagged link and cleared audio. Include gameplay screenshots, a concise description and an approved contact.
- [ ] Try two captions on the same clip and destination, “Drive an Indian truck on NH 44” and “Play a truck simulator in your browser for free”. Compare drive starts per referred visit within the same country and channel where both captions get traffic.
- [ ] Draft an update to the [existing Peerlist listing](https://peerlist.io/akshaygore1/project/desi-roads--indian-highway-truck-simulator). Check claims about custom playlists against the actual game. Shortlist relevant creators and directories with a reason for each.
- [ ] Keep outreach as drafts until approved. After publication, compare engaged visits and drive starts by source. Record relevant editorial links earned.

## 14 Prepare an ad and sponsorship pilot

**Blocked by** 05 Resolve radio permissions, 06 Give players a trustworthy contact and privacy page, 07 Measure organic visits that become drives.

**Deliverable** A monetization proposal grounded in real audience data and a placement that preserves driving.

- [ ] Prepare a one-page sponsor brief with dated audience geography, active play time, repeat visits and one clearly labeled fictional roadside sponsor mockup. Use only verifiable metrics and approved assets.
- [ ] Review [H5 Games Ads eligibility](https://support.google.com/adsense/answer/1705831) and [gameplay ad placement guidance](https://support.google.com/adsense/answer/2768340?hl=en). Record account status and outstanding requirements. Avoid standard display ads beside steering and pedals.
- [ ] Propose one optional reward or a genuine trip-end break with a clear return to the game. Define the retention and performance checks that would stop the pilot. Keep applications, partner messages and live ads outside this draft.
