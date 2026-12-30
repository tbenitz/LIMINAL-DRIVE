# LIMINAL DRIVE — The Empty World

It is still raining when you wake up. A light is on in the house across the lawn. The door stands open.

A single-player driving and exploration game for Chrome with WebGL 2. [Open the game](https://tbenitz.github.io/LIMINAL-DRIVE/) after GitHub Pages is enabled for the root of `main`. The repository contains the browser engine, models, fonts, environment maps and surface textures. No build step, server-side logic or API key is required.

## First drive

Choose a journey and a vehicle. Drive north for a changing landscape, east toward offices and downtown, or wander. **P** hands driving to the game's route follower. Steering, braking and throttle take control back. The map only charts roads you have seen. Click a road to set a destination.

To follow the mystery, stop and press **F**. Look for the open doorway on the right near the starting street. Walk to the desk phone and press **X**. You can also inspect furnishings and operate the switch at the entrance. **G** opens your notes and optional hints. The story can end four ways and you can keep exploring after each.

| Input | Action |
| --- | --- |
| W / S, A / D | Accelerate, brake or reverse, steer. Move on foot. |
| Space | Handbrake or jump |
| F / X / R | Enter or exit, interact, recover vehicle |
| Shift / T | Run or crouch |
| Drag or arrow keys | Look around. Click on foot for mouse look. Escape releases the pointer. |
| L / J / H | Lights or flashlight, high beams, horn |
| Q / E / Z | Left or right indicator, hazards |
| P / M / C | Autopilot, explored roads, cycle cameras |
| B / N | Local music player, next track |
| G / U / V | Field notes, hide HUD, photo mode |
| Escape | Pause, settings and control bindings |

The windshield cameras sit just outside the supplied vehicles. There are no modeled cockpits. A standard gamepad can use the left stick to steer, triggers for pedals, right stick to look and Start for pause.

## Journeys

- **The Empty World** mixes weather, late evenings and the optional exchange mystery.
- **Endless Night** holds the world at night.
- **Atmospheric Drive** silences the anomaly director.
- **Lost in Suburbia** repeats residential patterns and adds more dead ends.
- **Night Shift** asks you to inspect three different workplace phones.
- **Storm Drive** cycles through extreme weather more frequently.
- **Mystery Expedition** varies the seed, districts and telephone code.

## Photos, music and progress

Use **V** to freeze the scene. Drag to aim, move with WASD and change height with Q and E. The replay control appears after driving and loops the recent vehicle path. Freeze the replay to position a shot. **Save 4K** renders overlapping tiles into a 3840 × 2160 PNG. The cinematic preset previews at up to 1080p to limit memory use. The output resolution cannot restore detail missing from the models.

Music files and folders are read locally. The playlist, settings, autosave and exploration data use IndexedDB. Starting another journey replaces the autosave. Clearing site data clears the local library and progress. Browser storage limits apply.

## Technical notes

The game streams seeded blocks with a shared road graph, groups static models into instanced draws and switches to lighter copies at distance. Motion uses a force-based two-axle controller, surface grip, wheel animation, suspension and collision proxies. Autopilot can re-center the vehicle at a dead end or after getting stuck. The map keeps a bounded history of roads and locations. Routes are previews and may differ from the driver's path.

Medium is the initial preset. For a slower device, try Low, shorter draw distance, lower shadow resolution or fewer particles. Simulation and rendering speeds depend on hardware. The renderer uses WebGL 2, HDR panoramas and approximated light scattering and wet reflections. Only selected buildings have walk-in interiors. The underlying streets are generated on a connected grid and building models recur across districts.

See [credits and licenses](CREDITS.md) for the four source libraries, original authors and bundled software.
