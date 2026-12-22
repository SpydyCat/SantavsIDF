# Art Needed

Art the game wants but that could not be found under an acceptable license (CC0 or CC-BY), or that only has a stand-in for now. Anything added must be CC0 or CC-BY; CC-BY attributions go in `Credits.txt`.

**Format notes for anything new:** `.glb` (binary glTF) with embedded textures or flat colors, low-poly and chunky to match the Kenney / Quaternius / J-Toastie look. The game applies its own toon shading and outlines. Characters should face +Z and stand on the origin; the loader rescales them. Sounds in `.ogg` or `.mp3`.

## Characters

| Need | Where it's used | Current stand-in | What would be ideal |
| ----- | ----- | ----- | ----- |
| **Santa model** | Santa, the whole game | Quaternius' "King" (CC0), repainted as Santa in code, with a hat, beard and belly built from simple shapes (`src/render/views/santaCostume.ts`). Its gun clips (idle, aim, shoot, run-and-gun) and death clip are used. A thrown present has no gesture yet: it leaves from the rifle. Getting hit is a red flash. | A purpose-made Santa with classic proportions, a sack on his back, a one-handed throw that keeps the rifle in the other hand, and hit-react and death clips. |
| **Rudolph** | Act 0 crash, Rudolph memory scenes, endings | Not in the game yet. Kenney Holiday Kit has a toy-style static reindeer (CC0) that could stand in. | A reindeer with a red nose, ideally with idle/walk clips, in a style that matches Santa. |
| **More soldier variety** | Every IDF grunt (Design Doc §8: comic grunts with varied designs) | All Tech Soldiers share Quaternius' "Character Soldier" (CC0); Shield Operators use Quaternius' "SWAT" (CC0), tinted navy. | Several distinct comic-grunt designs per role, with idle/run/aim/death clips. |

## Props

| Need | Where it's used | Current stand-in | What would be ideal |
| ----- | ----- | ----- | ----- |
| **Gun parts** | Santa's gun in every build, and the gunsmith (Design Doc §4.7) | Drawn in code from boxes and cylinders in three flat colors (`src/render/gun/gunModel.ts`): receivers sized per caliber, barrels and handguards stretched to length, box and drum magazines, four stocks, iron sights, a red dot, three scopes, four muzzle devices, two foregrips and a bipod. It replaced Quaternius' "Assault Rifle" so that any build fits together. | A modular low-poly kit with the same parts, made to snap together: a receiver per caliber with marked attachment points (barrel, magazine well in each position, stock, optic rail, foregrip rail), barrels and handguards that stretch cleanly, and magazines in four sizes. |
| **Present sack** | Santa's back; where thrown presents come from | None. Presents appear at the rifle's muzzle. | A bulging sack, worn on the back, that a present can be pulled from. |
| **Candy-cane grappling hook** | Santa's secondary weapon | A striped line drawn in code with Kenney's candy cane (CC0) at the tip. | A cane hook with a rope or ribbon. |
| **Santa's sleigh**, intact and wrecked | Act 0 crash site, hub, ending liftoff | None. Only small toboggan sleds exist under CC0. | A full-size sleigh with a wrecked variant. |
| **Riot shield without real-world markings** | Shield Operator enemy | CreativeTrio's riot shield (CC0), with its "POLICE" texture replaced by a flat see-through tint. | A plain riot or energy shield. |
| **Drone bomb** | Small Drone's dropped bomb | A plain dark sphere drawn in code. | A small finned bomb or grenade. |
| **Kamikaze (FPV) drone** | The kamikaze drone (EMP defend waves, the drone range sandbox) | Drawn in code: an X frame, four rotors, a camera nose and a red LED. | A small low-poly racing quad with a charge strapped under it. |
| **Server racks** | EMP level interiors | Kenney and Quaternius computers (CC0). | Low-poly server racks with blinking lights and no brand logos. |
| **Radar mast** | The EMP level's objective (and THE IRON DOME's surroundings) | Quaternius' "Roof Radar" (CC0) scaled up to 5 m. | A tall radar tower with a rotating dish and a base Santa can plant a device on. |
| **Compound buildings** | EMP level walls, the comms building and the press office | Plain concrete boxes drawn in code. | Modular low-poly military buildings: walls with doors and windows, rooftop clutter, PA speakers. |
| **Parked vehicles** | EMP level: the approach road and the motor pool | J-Toastie's "M939 Truck" (CC-BY), the same model as the boss's radar truck. | A few different military vehicles (a jeep, an APC, a fuel truck) so the motor pool isn't one truck repeated. |
| **Rudolph memory item** | The 3 memory collectibles per level | Quaternius' "Bell" (CC0) with a small glowing red sphere for the nose. | A sleigh bell on a strip of Rudolph's harness, or another keepsake that reads as his. |
| **EMP devices** | EMP canister, jammer pylon, relay node (EMP level) | Quaternius' "Battery" with its cap recolored cyan, Quaternius' "Roof Antenna", Kenney's "Wireless Machine" (all CC0). Status lights and telegraph rings are drawn in code. | A matching set: a chunky glowing EMP canister, a jammer mast with dishes, a relay cabinet with antennas. |

## Story and menus

| Need | Where it's used | Current stand-in | What would be ideal |
| ----- | ----- | ----- | ----- |
| **Act 0 illustrations** | The crash cards before the EMP level | Text only, on black. | Three or four stills in the game's cel-shaded look: the sleigh over Gaza at night, the interceptor, the wreckage, Santa sitting with Rudolph. |
| **Title logo** | Title screen | The game's name in heavy type, drawn in CSS. | A logo: the title lettering with a present, a candy cane or a sleigh bell worked in. |

## THE IRON DOME boss

| Need | Where it's used | Current stand-in | What would be ideal |
| ----- | ----- | ----- | ----- |
| **Interceptor launcher battery** | Phase 1 | "Missile Turret" by Zsky (CC-BY). Coverage rings, magazine pips and the salvo warning are drawn in code. | A truck-mounted launcher with a box of tubes that visibly empty and reload. |
| **Interceptor and strike missiles** | Phases 1 and 2 | Drawn in code (a cylinder, a cone nose and fins). | A small low-poly missile with a separate exhaust flame. |
| **Mobile radar vehicle** | Phase 2 | "M939 Truck" by J-Toastie (CC-BY) carrying Quaternius' "Roof Radar" (CC0). The sweep cone is drawn in code. | A radar truck with a raised, rotating panel. |
| **The dome itself** | Phase 3 | Quaternius' "Geodesic Dome" (CC0) as the core, with the shell, the opening and the crack shards drawn in code. | A stylized dome generator with a core that can glow and break apart. |

A purpose-built, stylized boss set would be better than these stand-ins.

## Sound

Every sound effect is currently synthesized in code (`src/audio/sounds.ts`), one recipe per sound. A recording can replace any recipe on its own; nothing else in the game needs to change.

| Need | Where it's used | Notes |
| ----- | ----- | ----- |
| **Sleigh bells / jingle bells** | Sleigh-bell dash, Rudolph motif, UI | Nothing found under CC0 or CC-BY. Synthesized FM bells stand in for now; a real recording of a single sleigh bell would most improve the Rudolph motif. |
| **Santa's rifle** (shot, magazine out and in, jam) | Santa's rifle | Synthesized for now. Recorded rifle shots and magazine clicks would sound far better. Not yet searched. |
| **Drone motors and radio** | The kamikaze drone's rising whine; a squad radioing for a drone | Synthesized (`fpvWhine`, `radioCall`). A recorded racing-drone motor winding up and a radio squelch would sell them. Not yet searched. |
| **Santa voice lines** ("Ho ho ho", hurt, death) | Santa | Only generic male grunts exist (qubodup, CC0). The synthesized hurt and down sounds have no voice. |
| **Kenney "Impact Sounds"** | Hits and impacts | CC0, but kenney.nl refused scripted downloads. Download by hand: https://kenney.nl/assets/impact-sounds |
| **Kenney "Space Kit"** (newer GLB version) | Radar, antennas, sci-fi props | CC0, same download problem. Download by hand: https://kenney.nl/assets/space-kit |
