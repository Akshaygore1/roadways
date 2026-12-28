# Desi Roads | Truck simulator plan

Goal: turn the endless drive into an Indian trucking game. Take a load, drive it through traffic, pay for diesel and tolls, deliver it, and grow from one truck to a small fleet.

First release: jobs, traffic, fuel and tolls on the current endless road. Second release: a fixed Mumbai-Pune corridor with depots. More cities come only after that corridor is fun.

## 1. Decisions

| Topic | Decision | Reason |
| --- | --- | --- |
| Platform | Stay in the browser with Three.js | The Indian truck games found in research were mostly mobile apps. Instant play from a link is a real difference. |
| Physics | Extend `CarController`, no physics engine | The truck already follows an analytic road surface. Research found little guidance on Rapier trailers. A hitch-angle formula covers the trailer. |
| Collisions | 2D oriented boxes on the ground plane | Enough for trucks, traffic, barriers and gates. |
| Traffic | Simulate in road coordinates (distance along road, lateral offset) | Avoids a full closest-road search for every vehicle. |
| Map | Hand-authored road graph, compressed about 1:5 | Roughly 95 real km becomes about 19 km, or 20 minutes at 60 km/h. |
| Map data | Author routes by hand, using maps only as visual reference | OpenStreetMap data needs attribution, and shipping derived data can trigger share-alike terms. |
| Saves | Versioned JSON in `localStorage` | No server or accounts needed. |
| Free drive | Keep the endless road as a separate mode | Current players and share links keep working. |
| Branding | Fictional truck makers, companies and fuel brands | Avoids trademark problems. |

## 2. What must change in the current code

| Current state | Problem | Change |
| --- | --- | --- |
| `RoadManager` uses unseeded `createNoise2D()` | Every load produces a different world, so depots and saves cannot refer to a place | Pass in a seeded generator |
| Chunks form one line indexed by integer | No junctions or route choice | Put a `RoadSource` interface behind it: endless source first, graph source later |
| `CONFIG.road.width` is one global 9 m value | No divided highways, toll lanes or city streets | A `RoadProfile` per road: lanes, width, median, shoulder, speed limit |
| `getClosestRoadSample` scans loaded chunks | Ambiguous near junctions, costly for many callers | Return an edge ID and distance along it, and search near the last result first |
| `Autopilot` steers to the road centre at 100 km/h | It would drive into oncoming traffic | Follow the left lane and the speed limit, and brake for vehicles |
| Acceleration is 22 m/s² and braking is 42 m/s² | Cargo weight cannot matter | Force-based driveline (phase 3) |
| `reset()` zeroes trip distance | Using reset would corrupt a job | Track job distance separately and charge for recovery |
| `Game` starts driving immediately | Nowhere for menus or jobs | Add game states: menu, driving, paused, delivery result |

Commit the current uncommitted visual work before starting.

## 3. Phases

Times are my own working estimates, excluding your playtesting and art review.

### Phase 0: Foundations (10-15 min)

- Seeded world, game states, pause, versioned save.
- `RoadSource` and `RoadProfile` interfaces, with the endless road as the first source.
- Lane helpers. India drives on the left. In this code a positive `distanceToCenter` is the left side, so the forward lane centre is about +2.25 m.

**Done when:** the same seed gives the same road after reload, and free drive looks and feels unchanged.

### Phase 1: Job loop (about 15 min)

- Job board with three offers: cargo, weight, distance, deadline and pay.
- Delivery bay at a fixed distance on the seeded road, reusing the levelled-plot logic in `RoadsidePlot`.
- Deliver by stopping inside the bay with the handbrake on.
- HUD shows destination, remaining distance, deadline, money and fuel.
- Result screen lists pay, fuel, tolls, damage and profit.
- Fuel pumps and toll plazas along the road.

**Done when:** a new player can accept, deliver and get paid without instructions, and a reload mid-job resumes it.

### Phase 2: Traffic and collisions (20-25 min)

- Following uses the Intelligent Driver Model. Overtaking uses MOBIL-style lane-change rules.
- Each vehicle type gets its own speed, gap, lateral wander and patience. Published values for Indian traffic vary, so tune by play.
- First set: car, auto-rickshaw, motorcycle, bus, truck. Then tractors and cattle as slow hazards.
- Oncoming vehicles, safe overtaking gaps, horn response and brake lights.
- Pool and instance vehicles. Start with 30 on desktop and 12 on touch.
- Collision damage by impact speed. Damage reduces pay and requires repair.

**Done when:** a 10-minute autopilot run has no traffic pile-ups or overlapping vehicles, and frame rate stays within the targets in [performance-plan.md](performance-plan.md).

**Release 1 stops here.** Continue only if players finish several jobs in a row.

### Phase 3: Truck simulation (30-45 min)

- Engine torque curve, gears, rolling and air resistance, slope force and gross weight.
- Automatic gearbox by default, manual as an option. The physics gear drives `Audio` and `Cockpit`, which currently work it out separately from speed.
- Air pressure, engine brake and brake fade. Ghat descents become the main skill test.
- Tractor-trailer: `trailerYawRate = speed / trailerLength * sin(tractorYaw - trailerYaw)`, with a jackknife limit.
- Reverse camera, parking guides and a skip-parking option with lower pay.
- Assist levels: easy, normal, realistic.

**Done when:** a loaded truck climbs clearly slower than an empty one, a long descent in high gear overheats the brakes, and a trailer can be reversed into a bay.

### Phase 4: Mumbai-Pune corridor (1.5-2.5 h, highest risk)

- Road graph: nodes are junctions and edges are splines with a `RoadProfile`.
- Stream chunks by distance along nearby edges and the planned route.
- Build order: divided highway, one hand-built junction, toll plaza, ghat, tunnel, then city edges.
- Stops: Navi Mumbai port depot, Panvel, Khalapur toll, Khandala ghat, Lonavala, Talegaon warehouse, Chakan factory, Pune market yard.
- Route planning with A*, a GPS panel and a full map.
- City edges only: depots, flyovers and building fronts, not full street grids.
- Goods vehicles were barred from the new Missing Link from 1 November 2026, so trucks take the old ghat route. This keeps the best driving section in the game.

Prototype the junction first. Terrain, shoulders, drains and guardrails all assume one continuous road, so joining three roads is the hardest engineering task here.

**Done when:** every depot can reach every other depot, junctions have no gaps, and a full crossing holds the frame-time targets.

### Phase 5: Economy and progression (30-45 min)

- Buy, repair and upgrade trucks. Loans with daily instalments.
- Speeding and overloading fines, plus permits for special loads.
- Driver level unlocks fragile, refrigerated, hazardous and oversize cargo.
- Fatigue, with rest at dhabas.
- Hired drivers earn simulated income, with no live driving off-screen.

**Done when:** an average player affords a first upgrade in about 5 jobs and a second truck in about 20, and one bad trip does not end the game.

### Phase 6: Indian content (1-2 h, then ongoing)

- Truck art: slogans, garlands, colours, horns and cabin ornaments as unlocks.
- FASTag lanes, weighbridges, RTO checks, diversions and railway crossings.
- Seasons and events: monsoon, winter fog, Diwali, harvest loads.
- Hindi first, then Marathi. Move interface text into language files before this phase grows it.
- Next corridors: Pune-Bengaluru, Delhi-Jaipur, Mumbai-Ahmedabad.

Total: roughly 4-8 hours of my working time across many sessions. Playtesting, tuning and 3D art review will set the real pace.

## 4. Starting economy

Pay, fuel and tolls use displayed real-world distance. Driving uses the compressed distance.

| Item | Starting value | Status |
| --- | --- | --- |
| Diesel | ₹98 per litre | Mumbai price was ₹97.83 in December 2026 |
| Loaded mileage | 3.5 km per litre | My assumption |
| Freight | ₹3 per tonne-km | My assumption |
| Multi-axle expressway toll | ₹1,750 | One guide; other sources disagree |
| Truck speed limit | 80 km/h, 40 km/h on the ghat | One guide |
| Maximum gross weight | 49 t rigid, 55 t trailer | Government advisory, as summarised in search; check the axle table |
| Overload toll | 2x at 10-40% over, 4x above 40% | Rules from 15 April 2026 |

Example: 30 t over 95 km pays ₹8,550. Diesel costs about ₹2,660 and tolls ₹1,750, leaving about ₹4,140 before damage and fines.

## 5. New files

```text
src/game/      GameState.ts, Jobs.ts, Economy.ts, SaveGame.ts
src/traffic/   TrafficManager.ts, DriverModel.ts, TrafficModels.ts
src/world/     RoadSource.ts, RoadGraph.ts, RoadProfile.ts, Junction.ts
src/vehicle/   Driveline.ts, Trailer.ts, Collision.ts
src/ui/        JobBoard.ts, TripResult.ts, RouteMap.ts
src/data/      cargo.ts, vehicles.ts, corridor-mumbai-pune.ts
```

Keep `src/game/` free of Three.js so its rules can be tested without a browser. Add files only in the phase that needs them.

## 6. Risks

| Risk | Response |
| --- | --- |
| Junction geometry takes far longer than planned | Prototype one before building the map. Fallback: hide joins under flyovers and toll plazas. |
| Traffic breaks the frame budget | The 1080p desktop profile already misses the 20 ms p95 goal in most windows. Profile before adding models, and scale vehicle count by device. |
| Slow first load | `public/surfaces` is 65 MB on disk. Measure what is actually downloaded, then compress textures. |
| Realistic trucks feel dull | Keep an easy handling mode and tune with real players. |
| Art volume | Use one modular kit for depots, tolls and city edges. |
| Scope growth | No multiplayer, walking or full cities until the corridor is finished. |

## 7. Verification

- Run `npm run build` after each phase.
- Run Playwright or browser checks only when requested.
- Playtest each phase in chase and cockpit view, by day, by night and in monsoon, on desktop and one phone.

## 8. Sources and gaps

- [Truck Masters: India](https://apps.apple.com/in/app/id6475969303) and a [review](https://sportsdigest.in/truck-masters-india-simulator-review-game/134315/amp/) noting restarts and penalties after collisions
- [Euro Truck Simulator 2 overview](https://en.wikipedia.org/wiki/Euro_Truck_Simulator_2)
- [Missing Link goods vehicle ban](https://www.punekarnews.in/mumbai-pune-expressway-missing-link-ban-for-goods-vehicles-speed-capped-at-100-kmph-for-cars/)
- [Expressway speed limits](https://orbitmiles.in/blogs/mumbai-pune-expressway-speed-limit-rules/)
- [Expressway tolls](https://cabspune.in/blog/pune-mumbai-expressway-toll-charges-2026/) and [Maharashtra toll guide](https://tollguru.com/maharashtra-toll-roads)
- [Axle load advisory](https://morth.gov.in/sites/default/files/circulars_document/Advisory_regarding_revision_of_safe_axle_1.pdf) and [overload toll rules](https://www.angelone.in/news/economy/govt-notifies-new-highway-rules-overloaded-vehicles-to-pay-up-to-4x-toll)
- [Mumbai diesel price](https://www.goodreturns.in/diesel-price-in-mumbai.html)
- [Intelligent Driver Model review](https://arxiv.org/pdf/2506.05909) and [IDM with MOBIL for Indian traffic](https://informs-sim.org/wsc20papers/009.pdf)
- [Rapier vehicle controller](https://rapier.rs/javascript3d/classes/DynamicRayCastVehicleController.html)
- [OpenStreetMap licence FAQ](https://osmfoundation.org/wiki/Licence_and_Legal_FAQ)

These come from search summaries; I did not read the full pages. Tolls, freight rates and mileage need checking before being presented as realistic. The competitor search covered store pages, not hands-on play, and does not rule out existing PC games.

## 9. Next corridor

**Chosen: Pune to Bengaluru on NH 48.** It starts where the first corridor ends, so trucks, saves and the Pune depot carry over. It also reuses the divided highway, ghat, toll and checkpoint kits. Delhi-Jaipur and Mumbai-Ahmedabad need new flat-country scenery and share no depot.

- **Length:** roughly 840 real km. At the current 1:5 it would be far too long to drive in one go, so use about 1:20 and split it at Kolhapur and Hubballi. That gives three legs of about 14 km.
- **Depots:** Pune Market Yard (existing), Satara dairy, Kolhapur jaggery market, Belagavi foundry, Hubballi cotton yard, Tumakuru food park, Bengaluru Peenya industrial area.
- **New assets:** sugar cane and black-soil fields, wind turbines, granite boulder hills, Kannada signs, a state border check post, a long river bridge.
- **Loads:** jaggery, sugar, castings, cotton, coffee, machine tools.

| Proposed ticket | Size | Done when |
| --- | --- | --- |
| Join two corridors at a shared depot | M | A truck leaves Pune on either route without a reload |
| Give each corridor its own scale and landscape palette | M | Fields, soil and rocks change between legs |
| Author the three legs | L | Each leg drives end to end in both directions |
| Build the river bridge | L | Road, rails and shadows cross open water with no gaps |
| Add the state border check post | S | Permit check has a clear outcome and cannot trap the player |
| Build six depots and local loads | L | Each depot looks distinct and offers its own cargo |
| Add Kannada signs and interface text | M | Text is reviewed by a speaker |

Check distances and stops against a map before drawing the route. The figures above are from general knowledge.
