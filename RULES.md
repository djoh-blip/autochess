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
- **Amplification** (Champion, Magma, Light, Assassin, items) is additive, applied before Armor/Magic Resist. **Ignite ticks, Thunder, Slayer bonus damage and Statue explosions are not amplified.**
- **Damage order**: amp → Chill's physical reduction → Armor/MR → Tank Damage Reduction → shields (soonest-expiring first) → Health → Lifesteal → Dark mark → Dark execute → death effects.
- **Ignite**: each stack keeps the unit that applied it; each tick's damage per stack is credited to that unit (for Lifesteal). Ticks start 1 s after the first stack and keep their cadence on refresh. Ignite strength uses the applying team's current Fire tier. On spread (Fire 8/10), the newest stacks pass first and keep their original sources.
- **Metal**: when one hit crosses several 10% thresholds, each threshold is processed in turn (point, then tier update, then cooldown refund at the new tier). Metal's bonus Magic Resist counts toward prevented damage.
- **Dark execute vs. survive**: the Dark 6 survive effect only stops lethal *damage*. An execution is not damage, so it kills a unit even if its survive effect is unused.
- **Dark** first-kill points update the tier immediately (so a kill can unlock the next bonus mid-fight).
- **Nature**: Nature units get +50% of the Max Health, Attack/Magic Power and Armor/Magic Resist bonuses; regeneration and healing received are the same for everyone.
- **Light**: tier = number of distinct Light units that have been healed or shielded this fight (min 1 while one is fielded). The Damage Amp uses the current tier.
- **Ice**: Crowd Control from an Ice unit's ability (stun, root, taunt, knockback) applies Chill. Chill strength uses the Ice team's current tier.
- **Water**: the repeat cast re-targets if the first target died. Status durations naturally keep the longer one; shields from the same cast pair keep the larger.
- **Wind** cooldown reduction is applied when a cooldown starts; Wind and Caster factors multiply (6 s → 2.34 s at 40% and 35%). Start Cooldown is only reduced by Caster.
- **Cast interruption**: abilities default to *pause* while stunned; content can choose cancel or continue.
- **Placeholder units** (used until the roster exists) take no actions in combat.

## Bots
- Each purchase opportunity walks the build's priorities (then fallbacks) from the top and buys one copy of the first valid step. Gold for the round's planned XP purchase is reserved first; XP is bought after unit purchases.
- Bots field the highest-level units first (plan order breaks ties), using the build's formation tiles, then a class-based default (Tanks/Bruisers front, Casters back). Bots don't sell in v0.1.

## Fire units (content/roster.json)
How the Fire unit descriptions were read where the wording left room:
- **Assassin**: "lowest current Health" means the lowest absolute Health, anywhere on the board; Earth Statues are ignored. "Open hex nearest to the enemy" is the empty tile closest to that enemy (ties: closest to the Assassin). The 5 strikes land at 0, 0.25, 0.5, 0.75 and 1.0 s after the cast; the Assassin doesn't basic attack during them, a stun pauses them, and they stop if the target dies. Its 5 s cooldown starts at the cast.
- **Bruiser**: splash hits every enemy adjacent to the main target (statues included). Each enemy hit takes the bonus magic damage and one Ignite stack.
- **Caster**: Wild Fire can be centred on any hex within 4 of the Caster; it picks the one whose 1-hex area covers the most enemy units (ties: closer to the Caster). The zone keeps burning if the Caster dies. The 25% healing reduction applies to heals, Lifesteal and regeneration, not shields.
- **Slayer**: the +35% Attack Speed applies from the next attack. The 3 s cooldown starts when Infused ends, so it casts at 4, 12, 20 and 28 s.
- **Tank**: the shield % uses current Armor and Magic Resist (including trait bonuses). Any damage taken while the shield is up can trigger a wave, including Ignite ticks and true damage, but not a hit that kills the Tank. The 8 s cooldown starts when the shield breaks or expires.
- Units not in the roster file are filled in with do-nothing placeholders (`completeRoster`).
