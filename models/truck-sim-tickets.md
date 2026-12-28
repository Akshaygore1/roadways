# Desi Roads | Truck simulator tickets

Broken down from [truck-sim-plan.md](truck-sim-plan.md). Size is relative: S, M, L.

Every ticket also requires `npm run build` to pass and free drive to keep working. Browser tests run only when requested.

## Phase 0: Foundations

Status: DR-01, DR-03, DR-04 and DR-05 are implemented. DR-02 now has a start panel that any driving key dismisses. A reload keeps the road, load and settings, version 3 saves carry over, and a corrupt save starts fresh.

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| DR-01 | Seed world generation | S | - | The same seed gives the same road, scenery and stops after reload |
| DR-02 | Add game states and pause | M | - | Menu, free drive, job, paused and result states work; pausing stops driving and engine sound |
| DR-03 | Add versioned save | S | DR-01, DR-02 | Money, seed and settings survive reload; a corrupt save starts fresh without crashing |
| DR-04 | Add `RoadSource` and `RoadProfile` | M | DR-01 | The endless road runs through the interface and `CONFIG.road.width` is no longer read directly |
| DR-05 | Add lane helpers and left-lane autopilot | S | DR-04 | Autopilot stays in the left lane and follows the speed limit |

## Phase 1: Job loop

Status: DR-06 to DR-13 are implemented. Loads were taken, reloaded and delivered in the browser by script.

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| DR-06 | Add cargo data and job generator | S | DR-03 | Three valid offers show cargo, weight, distance, deadline and pay |
| DR-07 | Build job board screen | M | DR-06 | A job can be accepted by mouse, keyboard or touch |
| DR-08 | Track active job | M | DR-06 | Distance and deadline update; reload resumes the job; reset does not clear progress |
| DR-09 | Add delivery bay | M | DR-04, DR-08 | Stopping inside the bay with the handbrake on completes the job |
| DR-10 | Add fuel and pumps | M | DR-04, DR-08 | Fuel drains with distance, refuelling costs money and an empty tank offers paid rescue |
| DR-11 | Add toll plazas | M | DR-04, DR-08 | Each crossing charges once, and reversing does not charge again |
| DR-12 | Add job details to HUD | S | DR-08, DR-10 | Destination, distance, deadline, money and fuel are readable on desktop and phone |
| DR-13 | Add delivery result screen | S | DR-09, DR-10, DR-11 | Pay, costs and profit add up to the change in balance |

## Phase 2: Traffic and collisions

Status: DR-14 to DR-21 are implemented and pass headless simulation. Browser check pending. Cattle were removed on request. DR-22 is open: a real phone and a human playtest remain. On 28 December 2026, two simulated hours of the real game on autopilot had no pile-ups, overlaps or crashes, and memory stayed level. An Apple M4 at 1920 x 1080 ran at 59-60 fps with a 95th percentile frame of 20.4-20.6 ms in golden light (target 20), 19.1 in monsoon and 18.6 at night.

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| DR-14 | Add pooled traffic in both directions | M | DR-05 | Vehicles spawn and despawn out of view, with no steady memory growth |
| DR-15 | Add vehicle-following behaviour | M | DR-14 | Traffic keeps gaps and stops behind a stopped truck |
| DR-16 | Add overtaking | M | DR-15 | Vehicles overtake only when the oncoming gap is safe |
| DR-17 | Model first five vehicles | L | DR-14 | Car, auto-rickshaw, motorcycle, bus and truck have lights and distant versions |
| DR-18 | Add collision detection | M | DR-14 | The truck cannot pass through traffic, barriers or toll booths |
| DR-19 | Add damage and repair | S | DR-13, DR-18 | Impact speed sets damage, which appears in the result and can be repaired |
| DR-20 | Make autopilot react to traffic | S | DR-15 | Autopilot brakes for slower and stopped vehicles |
| DR-21 | Add horn reactions, tractors and cattle | M | DR-16, DR-17 | Some drivers give way to the horn, and slow hazards can be avoided |
| DR-22 | Profile and tune release 1 | M | DR-12, DR-13, DR-16 to DR-21 | A 10-minute drive has no pile-ups and meets frame targets on named devices |

**Release 1 gate:** playtest before starting phase 3. The owner chose to continue and test a phone later.

## Phase 3: Truck simulation

Status: DR-23 to DR-28 are implemented. On Normal, 0-60 km/h takes 11 s empty and 20 s at 37 t, and a 6 percent climb holds 54 km/h at 37 t. A descent in top gear reaches 334 °C, against 66 °C with the engine brake. The trailer follows, reverses and stops at a jackknife. Handling feel still needs a human playtest.

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| DR-23 | Add force-based driveline | L | DR-22 | Cargo weight and slope clearly affect acceleration and climbing |
| DR-24 | Add automatic and manual gears | M | DR-23 | Physics, sound and cockpit show the same gear and engine speed |
| DR-25 | Add air brakes, engine brake and fade | M | DR-23 | A long descent in high gear overheats the brakes; low gear avoids it |
| DR-26 | Add articulated trailer | L | DR-18, DR-23 | The trailer follows, reverses, collides and jackknifes correctly |
| DR-27 | Add parking aids and skip option | M | DR-26 | A trailer can be parked with the reverse camera, or skipped for less pay |
| DR-28 | Add three assist levels | S | DR-24, DR-25 | Easy, normal and realistic can be switched and saved |

## Phase 4: Mumbai-Pune corridor

Status: DR-29 to DR-38 are implemented. Junctions are two roads parting and rejoining, so every depot can be reached in either direction. All depot pairs route correctly with each possible closure. Autopilot drove 75 simulated minutes both ways with one light touch and no hold-ups. Traffic alone still brushes another vehicle about once an hour near junctions. An Apple M4 at 1920 x 1080 ran at 60 fps with a 95th percentile frame of 17.4-20.2 ms (target 20). A real phone check remains.

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| DR-29 | Prototype one junction | L | DR-04 | Three roads join with no gaps in road, terrain or lane tracking |
| DR-30 | Build road graph and streaming | L | DR-29 | The truck can take either branch and return without missing road |
| DR-31 | Add divided highway profile | M | DR-04 | Median, multiple lanes and traffic work in both directions |
| DR-32 | Author corridor route | L | DR-30, DR-31 | The compressed route runs end to end using the old ghat alignment |
| DR-33 | Build ghat and tunnel | L | DR-32 | Slopes test the brakes, and tunnel lighting and sound change correctly |
| DR-34 | Build depot and city-edge kit | L | DR-32 | Navi Mumbai, Talegaon, Chakan and Pune depots look distinct and are usable |
| DR-35 | Run traffic on the road graph | M | DR-22, DR-30 | Traffic chooses branches and yields without blocking junctions |
| DR-36 | Add route planning, GPS and map | M | DR-30, DR-32 | Every depot can reach every other, and missed turns reroute |
| DR-37 | Move jobs to real depots | M | DR-34, DR-36 | Offers use named depots and correct route distances |
| DR-38 | Profile corridor | M | DR-33, DR-35, DR-37 | A full crossing meets frame, memory and loading targets |

## Phase 5: Economy and progression

Status: DR-39 to DR-45 are implemented. The two extra trucks share the National 5763 body with their own paint, power, brakes, tank and capacity. In a simulated career a first upgrade takes about 5 loads and a second truck about 15 (target 20). Real players may differ.

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| DR-39 | Add truck dealer and upgrades | M | DR-23, DR-37 | Bought trucks and upgrades change performance and persist |
| DR-40 | Add loans | S | DR-37 | Instalments are charged correctly, and missed payments allow recovery |
| DR-41 | Add speeding and overload fines | M | DR-23, DR-37 | Each offence is explained and charged once |
| DR-42 | Add driver levels and special cargo | M | DR-37 | Levels unlock fragile, refrigerated, hazardous and oversize loads |
| DR-43 | Add fatigue and dhaba rest | M | DR-37 | Tiredness gives clear warnings, and resting advances time |
| DR-44 | Add hired drivers | M | DR-39 | Drivers earn simulated income without live off-screen driving |
| DR-45 | Balance economy | M | DR-39 to DR-44 | First upgrade takes about 5 jobs, second truck about 20 |

## Phase 6: Indian content

Status: DR-46 and DR-48 to DR-52 are implemented. The interface, but not the handbook drawer or place boards on the road, switches language. DR-47 has a full Marathi draft that a speaker must still review. DR-52 is scoped in [truck-sim-plan.md](truck-sim-plan.md#9-next-corridor).

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| DR-46 | Move text to language files, add Hindi | M | DR-22 | The whole interface switches language without broken layouts |
| DR-47 | Add Marathi | S | DR-46 | All interface text is translated and reviewed by a speaker |
| DR-48 | Add truck art customisation | L | DR-39 | Slogans, colours, garlands and horns can be bought and saved |
| DR-49 | Add FASTag, weighbridge and RTO checks | M | DR-41 | Each checkpoint has a clear outcome and cannot trap the player |
| DR-50 | Add diversions and railway crossings | M | DR-35, DR-36 | Traffic and GPS handle closures and stops |
| DR-51 | Add seasons and events | M | DR-38 | Fog, monsoon, harvest and Diwali change scenery or available loads |
| DR-52 | Choose and scope next corridor | S | DR-38, DR-45 | One route is selected with depots, new assets and tickets listed |

## Start order

1. DR-01, DR-02, DR-04, DR-03, DR-05
2. DR-06 to DR-13
3. DR-14 to DR-22, then playtest

DR-29 is the riskiest ticket. It depends only on DR-04, so it can be prototyped early.
