# **Santa VS the IDF: Game Design Document**

*Version 0.4 (2026-12-21: hardcore tactical direction). Status: vertical slice built; moving to a hardcore tactical style (MILESTONES.md, M15–M21). Levels and bosses pending the soundtrack and boss lists.*

## **1\. High Concept**

Santa’s sleigh is shot down by the IDF while delivering presents to the Gaza Strip. The moment he takes off again he will be shot down again, so he cannot deliver anything until the air defenses and the forces behind them are crippled. Santa goes to war on the ground, level by level, to save Christmas, while grieving Rudolph, who died in the crash.

The game is political satire: an absurd, warm, dark-humored story about a cartoon figure of peace and generosity forced into a war because a military is blocking a delivery to civilians. The target is state power, military policy, and the machinery that sustains it.

**Genre:** 3/4 top-down hardcore tactical shooter with boss fights. Santa dies fast, and so does everyone else.  
 **Platforms (proposed):** TypeScript, released as a public GitHub repository.  
 **Players:** Single player campaign, 5 hours at most. No co-op.  
 **Rating target (proposed):** Mature. Lethal but stylized violence, dark satirical tone, no realistic gore.

## **2\. Pillars**

1. **Community-built content.** Raven Vector’s videos, Discord and comment section supply the levels, bosses and jokes. We build the game; the community does the heavy lifting on creative decisions.  
2. **Satire with a point.** Funny and sad at once. The humor punches at power.  
3. **Fair, readable combat.** Dense levels mean no cheap off-screen hits. Every hit the player takes is one they could have seen coming. Hits are deadly, so the warning matters more, not less.  
4. **Grief under the jokes.** Rudolph’s death is the emotional spine. The tone can be silly, but the loss is never played as a pure joke.

## **3\. Story Premise**

**Act 0: The Crash.** Santa’s sleigh is shot down over Gaza. Rudolph does not survive. Santa wakes up in the wreckage with a sack of undelivered presents and a problem: the sky is no longer safe.

**Act 1: Grounded.** Santa learns that taking off now means being shot down again. He must dismantle the air defenses and the forces guarding them. He works with local civilians who have their own humor, skills and agency.

**Act 2: Escalation.** Each level removes a layer of the machine: checkpoints, radar, command posts, the supply chain, the messaging apparatus. Bosses grow more absurd. Santa’s grief surfaces in quiet moments between levels.

**Act 3: Liftoff.** With the skies cleared, Santa delivers the presents. Whether he can finally say goodbye to Rudolph is the emotional payoff.

**Tone reference:** dark comedy with sincerity underneath. Absurd war satire with a children’s-icon protagonist.

## **4\. Core Gameplay**

### **4.1 Perspective and Controls**

* 3/4 top-down camera, fixed angle, slight zoom variance per level.  
* Twin-stick style movement and aim (mouse and keyboard supported).  
* Hold to aim (right mouse / LT): the camera pushes toward the cursor, further with a bigger scope; Santa slows and his spread tightens.  
* Gamepad is a first-class input.

### **4.2 Santa’s Moveset (draft)**

* **Primary weapon:** a rifle, picked up at the crash site and rebuilt at the workshop into whatever Santa wants (§4.7). Bad adults get lead.  
* **Presents (G / LB):** wrapped presents are thrown on a short cooldown and explode on contact. Armored targets shrug off the rifle, so presents are the answer to armor.  
* **Secondary (F / RB):** candy-cane hook (grapple and pull, breaks shields).  
* **Dash:** sleigh-bell dash, a burst of speed: the way out of a bomb’s circle. No invulnerability: jolliness doesn’t stop a bullet.  
* **Special:** Christmas Spirit meter fills from combat and from collecting Rudolph’s memory items; spends on a screen-clearing “Silent Night” move that stuns enemies.  
* **First aid (H / d-pad down):** field dressings stop bleeding and ease limb wounds.  
* **Utility:** cookies and milk restore blood.

### **4.3 Lethal Santa**

Santa is blinded by rage over Rudolph’s death and goes fully lethal. His motto, credited to the fictional St. Nicholas Claus: “Bad kids get coal, but bad adults get LEAD.” The tone is absurd and silly on the surface, but the game is clear that a lot of people are dying. Santa’s descent is part of the commentary; Rudolph’s memory scenes are where the cost shows.

### **4.4 Level Density Rule**

The player must never be hit by an off-screen enemy. Concretely:

* Hostile fire only originates from enemies currently on screen, or from telegraphed off-screen sources with a visible indicator.  
* Levels are built dense: tight streets, cover, rooftops and interiors, so threats are close and visible.  
* No long empty runs between encounters.  
* Ranged enemies have visible windups. Snipers show laser sights.  
* Camera framing is tuned per level so that anything with line of sight is also inside the frame.

### **4.5 Progression**

* Hub: the crash site, expanding as Santa gains allies.  
* The workshop bench, between missions: the gunsmith (§4.7) and armor for each body part (§4.6). Everything is paid for in Aid: the US military aid that bought the gear Santa takes off the IDF.  
* Rudolph memory items: optional collectibles that unlock short story scenes.

### **4.6 Wounds and Armor**

Everyone made of flesh, Santa included, follows the same rules.

* **Shots are not laser-straight.** Spread and recoil send rounds high or low, over a target or into the dirt. With the mouse, the crosshair picks the height to aim at; the gamepad aims at center mass.  
* **Body zones:**  
  * Head: a round that gets through always kills.  
  * Chest: usually kills.  
  * Stomach: never kills the first time. Two or three can ruin Christmas.  
  * Arms: bleeding, a shaky aim and slow reloads.  
  * Legs: bleeding, a limp and a shorter dash.  
* **Bleeding** drains blood until a field dressing stops it.  
* **Explosions** kill near their center; further out, shrapnel wounds the leg facing the blast, and the stomach too when it is close. A dash on sound legs still clears every telegraphed blast.  
* **Armor** is worn per body part. It stops a round whose penetration is below its rating, and a stopped round still bruises. Santa buys his at the workshop; IDF soldiers wear helmets and plates.  
* **Cover stops bullets.** Only drones fly over it, so hiding never works for long. Soldiers who lose sight of Santa for a few seconds radio for a bomb drone, and Santa hears the call. The kamikaze drone locks on with a red line and a rising whine before it dives: one round downs it during the lock, and a sideways dash makes the dive miss.  
* **Machines** (drones, launchers, vehicles, the Dome) have no body zones: health and armor only.  
* **Wounds are shown, not gory:** hit puffs, a limp, a shaking aim and a body diagram on the HUD.

### **4.7 The Gunsmith**

After the tutorial, Santa can build his gun into whatever he wants. Every part changes the numbers, so balance is built in without stopping creativity. A fully automatic .50 with a top-loaded magazine and a 2.5-inch barrel is possible; it just doesn’t work very well.

* **Slots:** caliber, action (semi, burst, full auto), barrel length (anything from 2.5 to 30 inches), magazine position (front, grip, top, bullpup), magazine size, stock, optic, muzzle device and foregrip.  
* **One hard rule:** a gun without a stock cannot be bullpup.  
* **What the parts change:** muzzle velocity, penetration, recoil, spread, aim-in time, walking speed, fire rate, capacity, reload time and noise (gunfire alerts enemies).  
* **Look:** every part is drawn in code from simple shapes, so any combination fits together.

## **5\. Level and Boss Pipeline (Community-Driven)**

### **5.1 Sources**

All levels and boss fights come from one of three places:

1. Titles of Raven Vector’s videos.  
2. Ideas in Raven’s Discord server.  
3. Ideas in the comment section (often phrased as pretend reviews).

### **5.2 Curation Process**

1. **Collect:** gather candidate ideas with source and credit.  
2. **Triage:** accept, tweak or reject. Reject ideas that are unfun, unbuildable, or that cross into Holocaust denial/mockery, classic conspiracy tropes, or ethnic caricature.  
3. **Adapt:** turn the idea into a one-page level or boss brief.  
4. **Match music:** pair each level with a track from the soundtrack.  
5. **Credit:** credit contributors in-game.

### **5.3 Level Brief Template**

* Title and source (video, Discord or comment, with credit)  
* Soundtrack track  
* Setting and visual identity  
* Objective (what capability does this cripple?)  
* Core mechanic or twist  
* Enemy roster  
* Boss (if any)  
* Emotional beat (where does Rudolph’s grief show up?)  
* Estimated length

### **5.4 Boss Brief Template**

* Name and source credit  
* Archetype  
* Phases (usually three)  
* Attack patterns and telegraphs  
* The “review quote” it should earn  
* Narrative role and satire target

*Pending: level list with soundtracks and boss list.*

## **6\. Art Direction**

* **Style:** cel-shaded 3D with slightly muted colors. Thick outlines and flat shading bands.  
* **Camera:** 3/4 top-down.  
* **Palette:** desaturated base so Santa’s red and gift colors pop.  
* **Santa readability:** Santa and player projectiles are always the most readable objects on screen.  
* **Enemy readability:** color-coded by role with consistent silhouettes.  
* **Civilians and allies:** distinct designs, not a faceless crowd.

## **7\. Audio**

* **Music:** Raven Vector’s open-source songs (MIT). Adaptive layering where the track structure allows.  
* **SFX:** cartoon-readable. Present impacts are comic; enemy weapons sound mechanical and menacing but not realistic.  
* **Rudolph motif:** short recurring bell-and-silence motif for grief scenes.  
* **Licensing:** MIT for the game and for Raven’s music. Keep license text and credits in the repository.

## **8\. Characters and Factions**

**Santa:** cheerful by default, cracking under grief. Comic but human.

**Rudolph:** dead before gameplay begins. Appears in memories, dreams and collectibles.

**Local allies:** civilians, repair workers, kids, a radio host and others, written with specificity and humor. They know the terrain and help reach objectives.

**The IDF (enemy faction):** depicted as a military institution — uniforms, vehicles, drones, checkpoints, command structures. Individual soldier enemies are comic-grunts with varied designs, not ethnic caricatures.

**Bosses:** institutional, systemic, or absurd. Political and military figures appear as satirical versions of real public figures and the offices/behaviors they embody (see separate character list).

## **9\. Content Guardrails (Kept)**

* No Holocaust denial, Holocaust mockery, or Holocaust inversion as comedy.  
* No classic antisemitic conspiracy tropes (world control, banking cabals, blood libel, etc.).  
* No caricatured physical features or ethnic stereotypes of Jewish people (or any other group).  
* The Star of David appears where it appears in reality (flag, official insignia). It is not used as a generic “bad guy” marker on civilians or non-military objects.  
* Community ideas that cross the above lines are rejected. Everything else is fair game for satire of power, policy, and institutions.

## **10\. Community Integration**

* Credits wall with level/boss attribution.  
* Review-quote Easter eggs on loading screens and achievements.  
* Public roadmap of accepted/rejected ideas with short reasons.  
* Optional Discord voting on shortlisted ideas; team keeps veto on feasibility and the hard lines above.

## **11\. Technical and Production Notes**

* **Engine:** TypeScript. Public GitHub repository under MIT. Solo build with a winter-break deadline.  
* **Cel shading:** custom toon shader, outline pass, limited-palette grading.  
* **Camera tests:** early prototype to verify the no-off-screen-hits rule.  
* **Scope:** vertical slice of one level \+ one boss first, then scale with community levels.  
* **Length:** 5 hours at most initially; can grow later.

## **12\. Open Questions**

1. Good ending and Rudolph: goodbye scene, memorial, or something else?  
2. How the final choice is presented (button, QTE, dialogue).  
3. Level and boss lists (send when ready).

## **13\. Decisions Log and Endings**

| Topic | Decision |
| ----- | ----- |
| Violence | Santa goes fully lethal after Rudolph’s death |
| Style | Hardcore tactical shooter (2026-12-21): Santa dies fast; body zones, bleeding and armor for everyone |
| Weapons | A gunsmith after the tutorial: any build, balanced by its numbers; no bullpup without a stock |
| Humor | Absurd and silly on the surface; the body count is not hidden |
| Leaders | Satirical versions of real public figures and the offices they hold |
| Mode | Single player, no co-op |
| Length | 5 hours at most, may grow |
| License | MIT |
| Team and tech | Solo, TypeScript, public GitHub, winter-break deadline |

### **13.1 The Final Boss Choice**

The final political boss fights from a giant mech. When beaten, the player chooses whether to spare or kill. Both options are always available; nothing marks one as correct.

* **Spare:** Santa escapes, takes off, delivers the presents. Holly and Jolly ending.  
* **Kill:** bad ending. Santa ends up in VR prison (existing track). Tone of regret because christmas is ruined

The choice is the game’s final comment on the cycle of revenge that Rudolph’s death started.

### **Political characters**

| Name | What it satirizes / role | Boss fight sketch |
| ----- | ----- | ----- |
| **\[PREMIER\_NAME\]** | Long-serving head of government who stays in power by framing every crisis as existential and permanent | Final mech boss. Spare-or-kill choice. |
| **\[MECHA\_PREMIER\]** | The same figure inside the giant mech form | The actual fight body for the final boss. |
| **\[GENERAL\_NAME\]** | Chief of staff / senior military figure known for “proportionate” and “surgical” language while the numbers say otherwise | Slideshow boss: each PowerPoint slide is an attack pattern; Santa has to smash the projector. |
| **\[SPOKESPERSON\_NAME\]** | Official voice that denies what is visibly happening in real time | Attacks are press statements. Player must shatter a “fact-check” shield with evidence pickups. |
| **\[PROCUREMENT\_NAME\]** | Defense procurement / revolving-door figure between ministry and arms industry | Walking weapons-expo booth that sells upgrades to the enemy mid-fight. |
| **\[CHECKPOINT\_CZAR\]** | Figure associated with crossings, dual-use rules, and aid restrictions so absurd a teddy bear can be blocked | The checkpoint that eats presents. Every gift needs a stamp. |
| **\[HARDLINER\_NAME\]** | Coalition partner / junior minister who pulls the government further right and treats any pause as betrayal | Escalates the fight every time the player hesitates or tries to de-escalate. |
| **\[OPPOSITION\_NAME\]** | Opposition leader who criticizes the government then offers basically the same military approach | Starts as a temporary ally, turns in phase two. |
| **\[FOREIGN\_PATRON\]** | Major foreign state that supplies weapons and provides diplomatic cover | Giant munitions vending machine that keeps restocking the enemy until its supply line is cut. |
| **\[SETTLER\_MINISTER\]** | Minister strongly associated with settlement expansion and maximalist territorial claims | Territory-claiming boss that expands the arena and shrinks the player’s safe space over time. |

Please use the above names as given in all code and notes, do not say “Checkpoint Czar”, say “**\[CHECKPOINT\_CZAR\]**”

### **Level & Boss Drafts**

#### **1\. Level: “The List”**  **Track:** THE LIST  **Setting:** A sprawling, half-ruined administrative complex full of filing cabinets, drone-fed databases, and glowing target lists that scroll endlessly.  **Objective:** Destroy the central targeting database that keeps updating the air-defense kill list (including Santa’s sleigh).  **Core mechanic:** Lists keep regenerating. Santa has to keep shredding/burning physical and digital copies while enemies spawn from “newly approved” entries.  **Enemy roster:** Clipboard officers, drone operators, low-level grunts.  **Emotional beat:** A brief memory flash of Rudolph’s name appearing on an earlier list.  **Length:** \~25–30 min.

#### **2\. Level: “EMP”**  **Track:** EMP  **Setting:** A radar and electronic-warfare complex on the edge of the Strip.  **Objective:** Plant and detonate an EMP device that blinds a sector of the air-defense network.  **Core mechanic:** Periodic EMP pulses (player-triggered and enemy-triggered) scramble both Santa’s and the enemies’ electronics — presents misfire, drones drop, targeting lasers go wild.  **Enemy roster:** Tech soldiers, shielded operators, small drones.  **Boss lead-in:** Clears the way for the Iron Dome fight.  **Length:** \~20–25 min.

#### **3\. Boss: THE IRON DOME**  **Track:** THE IRON DOME  **Archetype:** The air-defense system itself given a monstrous, multi-phase form.  **Phases:**

1. #### Battery of launchers and interceptors.

2. #### Mobile radar \+ interceptor drones.

3. #### Core “Dome” shield that has to be overloaded with present explosions from inside.    **Satire target:** The system that makes the sky lethal for anything that isn’t authorized.    **Review quote goal:** “I actually started cheering when the dome cracked.”

#### **4\. Level: “The IDF made Santa deaf”**  **Track:** The IDF made santa deaf  **Setting:** A dense urban combat zone under constant sonic / sonic-weapon harassment and overlapping PA announcements.  **Objective:** Reach and silence the main broadcast / sonic emitter towers.  **Core mechanic:** Audio is deliberately unreliable — directional cues are muffled or inverted, some enemies only telegraph visually, Santa’s own sleigh-bell dash has a delayed audio feedback.  **Tone:** Absurdist frustration comedy that still reads as combat.  **Length:** \~20 min.

#### **5\. Level / Set-piece: “The IDF turned Santa BLACK\!”**  **Track:** The IDF turned Santa BLACK\!  **Setting:** A propaganda / media facility that is literally recoloring and rebranding everything that enters it.  **Objective:** Escape the facility before the rebranding process finishes, or reverse it.  **Core mechanic:** Environmental “recolor” zones that temporarily change Santa’s palette and some of his move properties (purely cosmetic \+ minor gameplay twists).  **Tone:** Peak absurdist Raven energy. Keep it short and memorable.  **Length:** \~12–15 min.

#### **6\. Boss: IDF Space Laser**  **Track:** IDF Space Laser Bossfight  **Archetype:** Orbital / high-altitude energy weapon given a ridiculous boss body.  **Phases:**

1. #### Ground targeting lasers and spotters.

2. #### Direct orbital beam that forces constant movement and cover use.

3. #### Overload the targeting array by feeding it too many present signatures.    **Satire target:** High-tech, high-cost, high-drama weapons systems sold as precision solutions.

#### **7\. Level: “Third Party”**  **Track:** Third Party  **Setting:** A chaotic “humanitarian corridor” / NGO / intermediary zone full of competing flags, aid trucks, and people trying to look neutral while everything is still lethal.  **Objective:** Move a convoy of presents through the zone while every faction tries to use, tax, or block it.  **Core mechanic:** Temporary alliances and betrayals; some NPCs help, some demand “inspection,” some open fire the moment you’re useful.  **Emotional beat:** Civilians trying to stay alive while larger forces treat them as props.  **Length:** \~25 min.

#### **8\. Boss / Encounter: NEGA-Santa (ATNAS)**  **Track:** NEGA-Santa (ATNAS)  **Archetype:** Mirror-Santa — the version of Santa that the system would prefer: compliant, weaponized, or inverted.  **Phases:** Uses corrupted versions of Santa’s own moveset (coal instead of presents, inverted dash, etc.).  **Narrative role:** Forces Santa to confront what the war is turning him into.  **Emotional weight:** Heaviest Rudolph callbacks happen here or right after.

#### **9\. Level / Approach: “The Great Ally”**  **Track:** The Great Ally  **Setting:** A lavish, heavily defended supply and diplomatic compound that keeps the war machine fed.  **Objective:** Cut the resupply line and the political cover it represents.  **Core mechanic:** Enemies keep receiving better gear mid-fight until the supply nodes are destroyed.  **Boss lead-in:** Leads directly into the Foreign Patron fight.  **Length:** \~20–25 min.

#### **10\. Boss: \[FOREIGN\_PATRON\] (Donald Trump)**  **Track:** The Great Ally (continues or intensifies)  **Archetype:** The foreign power that supplies the weapons and the diplomatic shield, personified.  **Fight sketch:** A giant, gaudy munitions vending-machine / deal-making boss that keeps restocking the battlefield and changing the “terms” of the fight until its supply and communication lines are severed.

#### **11\. Boss: CLAUS**  **Track:** CLAUS  **Possible uses (pick one later):**

* #### Final emotional beat / Rudolph memory climax before the Premier fight, or

* #### A corrupted “Santa has gone too far” internal boss, or

* #### The spare-or-kill aftermath theme.

#### **12\. Ending Track**  **Track:** INSANE/BAD ENDING (Israelly VR-Prison)  **Use:** Bad ending sequence after the player chooses to kill \[MECHA\_PREMIER\]. Santa locked in a looping, glitching VR prison that keeps replaying the war and Rudolph’s death.

#### 