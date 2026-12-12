# Defaults chosen for open mechanics (v0.1)

These are implementation choices where the draft was silent or ambiguous. All are easy to change.

## Match flow
- **Bots act first.** At the start of each preparation phase bots make their build purchases (in a seeded random order), then the human gets their free shop roll. The human therefore sees the pools after bot purchases.
- **Pairings** are seeded per round and avoid an immediate rematch when possible. With an odd number of players, the extra player fights a copy of another player's locked board (not their most recent opponent when possible). Only the real player takes damage.
- **Simultaneous eliminations**: placements go by remaining HP. If every remaining player would die in the same round, the one with the most HP survives and wins (seeded pick on a tie).
- **Neutral lineups** are rolled once per round for the whole lobby, placed on the front row centre. If the roster lacks a needed pairing, that slot is skipped.
- **Shortlist**: 25% of eligible opponents rounded up, minimum two, always containing the real opponent (for a copied board, the owner of the copied board, flagged as a copy).

## Movement (replaces "units hold their hex")
- Units walk one hex at a time. Melee units (range 1) take `combat.meleeMoveMsPerHex` per hex (500 ms); ranged units take `combat.moveMsPerHex` (600 ms). Both are in config, and a unit can override its own speed with `moveMsPerHex`.
- Each moment a unit is free (not stunned, casting, mid-strike or mid-step), it does the first of these that applies:
  1. Cast its ability if it is ready and has a valid target.
  2. If any enemy is within basic attack range, stand still and attack (waiting for the attack timer if needed).
  3. Otherwise take one step toward an enemy.
- **Who it walks toward**: the unit that taunted it, otherwise the nearest enemy. Ties go to class priority (Tank, Bruiser, Caster/Slayer, Assassin), then to its current target. Earth Statues count as enemies to walk to.
- **Path**: the shortest walk over empty tiles to any tile from which that enemy is within range. Allies and enemies block tiles, so units go around them. If that enemy can't be reached, the unit walks toward whichever enemy it can reach. If nothing can be reached, it waits and tries again.
- **Reservation**: a unit claims the hex it is stepping into the moment it starts the step, so two units never end up on the same hex.
- **Sticky targets**: once a unit starts attacking an enemy, it keeps attacking that enemy while it is alive and within range. A closer or higher-priority enemy walking up does not pull it away, so Assassins can dive the backline. Only a taunt can force a switch.
- **Grace window**: if the target steps out of range, the unit follows it for up to `combat.retargetGraceMs` (1 s) without attacking anyone else. If the target is still out of reach after that, or it dies, the unit picks a new target with the normal priority (nearest first, then Tank > Bruiser > Caster/Slayer > Assassin).
- **Walking**: a unit with no target in range walks toward the nearest enemy, re-checked after every step.
- Rooted units can't step. Placeholder units and Earth Statues never move. Abilities that move units (teleports, knockbacks) still work and cancel a step in progress.

## Combat
- Time advances in 10 ms ticks; the timeout is 30 s. Teams alternate acting first every tick so neither side gets an edge. Simultaneous wipes are draws.
- A unit's first basic attack can happen as soon as an enemy is in range; after that it waits `1 / attackSpeed` seconds.
- **Taunt**: a taunted unit attacks its taunter if it is within basic attack range; otherwise it uses normal targeting. Earth Statues rank like Tanks for target priority.
- **Amplification** (Champion, Magma, Light, Assassin, items) is additive, applied before Armor/Magic Resist, and only to physical and magic damage (final list). True Damage only takes amp that is named for it: the Earth Slayer's converted Attack Speed and Magma Rain's half Magma amp. **Ignite, Bleed and Poison ticks, Thunder and Statue explosions are not amplified.**
- **Damage order**: amp → Chill's physical reduction → vulnerability (Nature Caster poison, all damage types) → Armor/MR → Tank Damage Reduction → Nature Tank Damage Reduction → Metal Tank cage → shields (soonest-expiring first) → Health → Lifesteal → shield break reactions (Light Tank) → Dark mark → Dark execute → death effects.
- **Slayer bonus** (final list): once per distinct basic attack or ability hit, so ricochets, the Water Slayer thrust, Arcane missiles, Light beams and thorn plant attacks each get it. Bonus damage riders that are part of the same hit (Metal Slayer weapons, Dark Slayer dart, Water rain bonus) share that one application.
- **Ignite**: each stack keeps the unit that applied it; each tick's damage per stack is credited to that unit (for Lifesteal). Ticks start 1 s after the first stack and keep their cadence on refresh. Ignite strength uses the applying team's current Fire tier. On spread (Fire 8/10), the newest stacks pass first and keep their original sources.
- **Metal**: when one hit crosses several 10% thresholds, each threshold is processed in turn (point, then tier update, then cooldown refund at the new tier). Metal's bonus Magic Resist counts toward prevented damage.
- **Dark execute vs. survive**: the Dark 6 survive effect only stops lethal *damage*. An execution is not damage, so it kills a unit even if its survive effect is unused.
- **Dark** first-kill points update the tier immediately (so a kill can unlock the next bonus mid-fight).
- **Nature**: Nature units get +50% of the Max Health, Attack/Magic Power and Armor/Magic Resist bonuses; regeneration and healing received are the same for everyone.
- **Light**: tier = number of distinct Light units that have been healed or shielded this fight (min 1 while one is fielded). The Damage Amp uses the current tier.
- **Ice**: Crowd Control from an Ice unit's ability (stun, root, taunt, knockback) applies Chill. Chill strength uses the Ice team's current tier.
- **Water**: the repeat cast re-targets if the first target died. Status durations naturally keep the longer one; shields from the same cast pair keep the larger. Scripted Water kits cast twice too: each cast picks its own target (Water Bruiser prefers a different enemy, Water Caster prefers allies outside the first zone), and each counts toward "every fourth cast".
- **Wind** cooldown reduction is applied when a cooldown starts; Wind and Caster factors multiply (6 s → 2.34 s at 40% and 35%). Start Cooldown is only reduced by Caster.
- **Cast interruption**: abilities default to *pause* while stunned; content can choose cancel or continue.
- **Placeholder units** (only used if a roster leaves a pairing out) take no actions in combat.
- **Summons** (thorn plants, skeletons) are units of their owner's team: they can be attacked and hit by areas, but they don't count for the win, for traits or as corpses. On equal distance, units prefer real units over summons. Summons have their owner's base Armor and Magic Resist (the file gives none).
- **Polymorph** works like a stun on the target (no moving, attacking or casting). The other team ignores it for basic attacks, walking targets and targeted abilities while any other enemy is available; area damage still hits it.
- **Silence** only blocks starting an ability; attacks and moving continue.
- **Bleed / Poison**: one per source per target. Reapplying extends the end time and keeps the tick times. Ticks are not amplified.

## Bots
- Each purchase opportunity walks the build's priorities (then fallbacks) from the top and buys one copy of the first valid step. Gold for the round's planned XP purchase is reserved first; XP is bought after unit purchases.
- Bots field the highest-level units first (plan order breaks ties), using the build's formation tiles, then a class-based default (Tanks/Bruisers front, Casters back). Bots don't sell in v0.1.

## Fire units (content/roster.json)
How the Fire unit descriptions were read where the wording left room:
- **Assassin**: "lowest current Health" means the lowest absolute Health, anywhere on the board; Earth Statues are ignored. "Open hex nearest to the enemy" is the empty tile closest to that enemy (ties: closest to the Assassin). The 5 strikes land at 0, 0.25, 0.5, 0.75 and 1.0 s after the cast; the Assassin doesn't basic attack during them, a stun pauses them, and they stop if the target dies. Its 5 s cooldown starts at the cast.
- **Bruiser**: splash hits every enemy adjacent to the main target (statues included). Each enemy hit takes the bonus magic damage and one Ignite stack.
- **Caster**: Wild Fire can be centred on any hex within 4 of the Caster; it picks the one whose 1-hex area covers the most enemy units (ties: closer to the Caster). The zone keeps burning if the Caster dies. The 25% healing reduction applies to heals, Lifesteal and regeneration, not shields.
- **Slayer**: Infused gives (33 + 2 × Unit Level)% Attack Speed (35% at level 1, 37% at level 2), from the next attack. The 3 s cooldown starts when Infused ends, so it casts at 4, 12, 20 and 28 s.
- **Tank**: the shield % uses current Armor and Magic Resist (including trait bonuses). Any damage taken while the shield is up can trigger a wave, including Ignite ticks and true damage, but not a hit that kills the Tank. The 8 s cooldown starts when the shield breaks or expires.

## Electric, Wind and Ice units (content/roster.json)
These kits are scripted in the engine (`ability.kit`); their numbers live in `ability.params`. Shared readings:
- Where a unit says "Chill for N seconds" it uses that duration; the Ice Assassin's 3 s / 4 s follows the Ice tier.
- Abilities that need an enemy near them (Electric Bruiser, Electric Tank, Ice Tank, Wind Bruiser, Ice Bruiser) wait with a ready cooldown until one is in reach, rather than casting at nothing. The Wind Tank always casts, so its rotation also advances on a damage cast that hits nobody.
- Dashing Assassins switch their attack target to the enemy they dove onto. "Enemy" picks for dashes and ricochets ignore Earth Statues; area damage still hits them.
- Ability names on the units (e.g. "Lightning Dash") are placeholders where the file doesn't name them.

Electric:
- **Assassin**: dashes through the nearest enemy within 4 and lands on the open hex next to it that is farthest from where the dash started (it must be farther than the target, i.e. on its far side). If none is open, it deals the damage from where it stands. The second dash after Thunder picks the lowest current Health enemy within 3 of the landing hex (not the first target) and lands the same way.
- **Bruiser**: zaps every enemy within 1 (2 after Thunder). When Thunder strikes it zaps at once with radius 2, unless stunned. If its regular zap was due on that tick, that zap is replaced and the next cooldown starts; otherwise its cooldown keeps running.
- **Caster**: Minor Thunder targets like Wild Fire (best hex within 4, 1-hex area). Shred is −15 Magic Resist (and −15 Armor after Thunder) for 4 s; recasting refreshes it instead of stacking, and a stat can't go below 0. The Max Health part uses the target's Max Health.
- **Slayer**: the ricochet goes to the nearest other enemy within 2 of the main target. After Thunder, every second basic attack (counted from Thunder) bounces once more to the nearest enemy within 2 of the second target that hasn't been hit by this attack. Every enemy hit gets the Slayer trait bonus once.
- **Tank**: the shield is 75% of the damage this cast actually dealt (after Armor/MR and Damage Reduction, including damage into shields), capped at 20% Max Health. "Keep the larger shield": when a new Tank shield arrives while the old one is still up, the bigger of the two stays and the other is dropped. "While shielded" means any shield on the Tank.

Wind:
- **Assassin**: "behind" is the hex one step past the farthest enemy on the straight line from the Assassin. Fallback: the open hex next to the target farthest from the Assassin's start. The push moves the target up to 2 hexes away from the Assassin's new position.
- **Bruiser**: Hit stacks come from basic attacks only; the 15% Armor ignore applies to basic attacks only, not to the cast. The cast waits until an enemy is within 1.
- **Caster**: the storm ticks at 0, 1, 2 and 3 s after it starts (4 ticks over 4 s). A recast while it is active pushes the end to 4 s from the recast and keeps the same tick times; later ticks use the new stack count. The storm keeps going if the Caster dies. Slowed enemies take 1.25 × as long per hex (20% less speed).
- **Slayer**: casts on cooldown whenever an enemy exists. It retreats only if the nearest enemy unit is within 2; each step goes to the open neighbour that is farthest from that enemy, must increase the distance, and must keep its current target in attack range. The second step happens 0.15 s after the first. The enhanced attack adds the bonus to the next basic attack's damage (one hit).

Ice:
- **Assassin**: picks among enemies within 4 that have an open neighbouring hex (or are already next to it), Chilled ones first, then lowest current Health. It blinks to the open neighbouring hex nearest to itself (no blink if it is already adjacent).
- **Bruiser**: starts its 0.75 s wind-up only when an enemy is within 2. At the end it hits whichever enemy is nearest within 2 at that moment; if none is, the strike does nothing and the cooldown still starts. A stun pauses the wind-up.
- **Caster**: targets the ally (not itself) with the lowest Health % within 4 who is next to an enemy. The 1 s freeze heal lands in 10 equal parts every 0.1 s. The ally's own casts pause like any stun.
- **Slayer**: every second basic attack adds the spear as a separate magic hit after the basic attack.
- **Tank**: the death explosion uses the Tank's Magic Power at death and also happens if it dies to Thunder or Ignite.

## Water, Nature, Earth, Magma, Metal, Arcane, Light and Dark units (content/roster.json)
All 60 units are now real (from Autochess_v0_1_Units_and_Traits.md). Ability names are placeholders except Judgement, Magma Rain, Magma Bolt and Polymorph. Readings where the wording left room:

Water:
- **Assassin**: lands on the open hex next to the target that is farthest from its start (far side); "every fourth cast" counts each Water cast separately.
- **Bruiser**: the pull moves the target 1 hex to the open neighbour closest to the Bruiser, if that is closer than where it stood.
- **Caster**: the zone centre is any hex within 4 (the Caster counts as an ally inside). The first heal lands on cast. Bonus damage is a separate magic hit on each basic attack of an ally standing in the rain.
- **Slayer**: the 2-hex line is one of the 6 straight hex directions; the cast waits until a line holds an enemy.
- **Tank**: marks are picked one by one: most enemies not yet covered, then most enemies overall, then closest. Bombs use the Tank's Magic Power when placed, hit whoever stands in a blast when they go off, and still go off if the Tank dies.

Nature:
- **Assassin**: casts once, at its 4 s start cooldown. "Dealt the most damage" includes all damage so far (ties: nearest). The bonus is added to each basic attack after transforming.
- **Bruiser**: "bonus Max Health" means every percentage and flat Max Health bonus (traits, Champion, items).
- **Caster**: damage at 0, 1, 2 and 3 s. Reapplying restarts the 4 hits and the 4 s vulnerability.
- **Slayer**: a plant snapshots the Slayer's Max Health and Attack Power when it sprouts and never moves.
- **Tank**: the taunt never makes enemies walk to the bear; it only redirects attacks of enemies that already have it in range.

Earth:
- **Assassin**: the charge path is up to 5 steps over open hexes; it teleports along it instantly.
- **Bruiser**: one shield that keeps growing (no expiry); if it breaks, the next second starts a new one.
- **Slayer**: Attack Speed slows still reduce its attack rate; bonus Attack Speed never raises it.
- **Tank**: allies counted for the shield include Earth Statues, not summons. Recasting replaces the old shield and resets the two-attacker count.

Magma:
- **Bruiser**: "level-scaled base Attack Power" is the unit's Attack Power from its level, before other bonuses.
- **Slayer**: the 40% cap is crit chance from this passive. Basic attack crits multiply the attack's main hit.
- **Tank**: the cast is used on cooldown even at full Health.

Metal:
- **Bruiser**: Bleed total = (4 + Level/2)% of the target's Max Health, split over 4 one-second ticks.
- **Caster**: the cone is the 3-hex-deep wedge within 30 degrees of one of the 6 hex directions (1 + 3 + 3 hexes).
- **Tank**: the zone is centred on the Tank with radius 2. Damage to statues inside also feeds it. The collapse uses the full capacity and hits enemies inside the zone at that moment.

Arcane:
- **Assassin**: isolated = no other unit of the target's team within 1 hex. If its start hex is taken, it stays beside the target.
- **Caster**: "last living enemy" counts units only (not statues or summons).
- **Slayer**: missiles pick targets at fire time, so a missile goes on to the next enemy if one dies.
- **Tank**: "safe" = outside every living enemy unit's current attack range. Ties: nearest to the ally, then top row first.

Light:
- **Assassin**: "the one attacking the lowest-Health ally" uses each enemy's current attack target.
- **Bruiser**: the heal goes to itself and to one other wounded ally (lowest Health %) within 2.
- **Caster**: the Caster can heal itself. Jumps only go to wounded allies not healed yet by this orb.
- **Slayer**: heals and shields from itself don't give charges; Lifesteal and regeneration don't count.
- **Tank**: "breaks from damage" includes the hit that kills the holder; then only the smite happens.

Dark:
- **Bruiser**: the consumed Poison damage is not amplified (like its ticks).
- **Caster**: corpses come from enemy units that died anywhere on the board; each corpse raises one skeleton. Skeletons attack and walk like units and vanish after 8 s without counting as a death.
- **Slayer**: the dart is part of the third attack (same Slayer bonus) and counts as a cast for stats.
- **Tank**: chains only bind enemy units (not statues) and last 3 s; a chain also ends if the Tank dies.

