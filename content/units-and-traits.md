# Autochess v0.1 — Units and traits

## Shared rules

- All unit tables list level 1 stats. Attack Speed is measured in attacks per second, range in hexes, and cooldowns in seconds.
- Unit Levels run from 1 to 10. The multiplier `(Unit Level + 3) / 4` applies to level 1 Health, Attack Power, and flat ability damage. Ability ratios use current stats. Effects based on current Max Health scale through that stat.
- Units start with 0 base Magic Power. Basic attacks deal physical damage by default.
- Fielded units contribute to their class and element. Class and Arcane points are **1 / 2 / 3 / 4** at Unit Levels **1–3 / 4–6 / 7–9 / 10**. The highest qualifying tier applies, with Nature and Dark accumulating their unlocked effects. Magma uses its exact fielded counts.
- General Damage Amp applies to physical and magic damage. True Damage uses modifiers explicitly specified for it. The Earth Slayer's Attack Speed conversion and Magma Rain's partial Magma Amp are examples.
- Thunder resolves before regular casts due at the same time. If the Electric Monk's regular zap is due then, resolve one upgraded zap and start its regular cooldown.

## Traits

### Classes

| Trait | Thresholds | Effect |
| --- | --- | --- |
| Assassin | 1 / 3 / 6 / 9 points | Assassins gain 20% / 25% / 35% / 40% direct Damage Amp against enemies below 35% / 45% / 60% / 70% Health. Check Health before each hit. Direct attacks and abilities qualify. Ignite ticks have their own damage. |
| Bruiser | 2 / 4 / 7 / 10 points | Bruisers gain 15% / 25% / 35% / 45% Max Health and 5% / 8% / 12% / 15% Lifesteal. Other allies gain 0% / 0% / 4% / 8% Lifesteal. At 10 points, Bruisers have 50% more Lifesteal while below half Health. |
| Caster | 2 / 4 / 7 / 10 points | Casters gain 15% / 25% / 30% / 35% repeat Cooldown Reduction. Their Start Cooldowns are shortened by 0% / 15% / 25% / 40%. |
| Slayer | 1 / 3 / 6 / 9 points | Each distinct basic attack or ability hit by a Slayer deals bonus True Damage equal to 2% / 3% / 4% / 5% of the target's Max Health. Ricochets, secondary targets, separate projectiles, and attacks from Slayer-created summons all apply the full bonus. At 9 points, the bonus rises to 7% against shielded enemies. Multiple damage types in one hit share a single application. Ongoing status damage such as Ignite uses its listed tick damage. |
| Tank | 1 / 3 / 6 / 10 points | Tanks gain 15% / 25% / 35% / 40% physical and magic Damage Reduction. Adjacent non-Tank allies gain 0% / 8% / 14% / 20%. Overlapping Tank protection uses the highest bonus. Apply the reduction multiplicatively after Armor or Magic Resist. |

### Elements

| Trait | Thresholds | Effect |
| --- | --- | --- |
| Fire | 1 / 2 / 4 / 6 / 8 / 10 points | Each fielded Fire unit gives 1 point, plus 1 more at Unit Level 5. Designated Fire hits apply Ignite for 4 seconds. Ignite deals 8 / 8 / 8 / 9 / 9 / 9 magic damage per second per stack, up to 5 / 6 / 8 / 9 / 10 / 12 stacks per enemy. Reapplying adds a stack up to the cap and refreshes the shared duration. Damage ticks keep their own cadence. At Fire 8 / 10, a dying enemy passes up to 3 / 5 Ignite stacks to the nearest living enemy within 2 spaces. |
| Electric | 2 / 3 / 4 / 5 / 6 / 7 points | Each fielded Electric unit gives 1 point. Each disjoint adjacent pair gives 1 extra point. Calculate pairs from the locked formation and count each unit in at most one pair. Thunder strikes once at 8 / 7 / 6 / 5 / 4 / 4 seconds. It deals 5% of each enemy's Max Health as True Damage and Stuns all enemies for 0,75 seconds, or 1,25 seconds at 7 points. Allied Electric units then unlock their kit-specific enhanced ability effects for the rest of combat. |
| Wind | 1 / 2 / 3 / 4 / 5 units | Each stack grants Wind units 6% / 8% / 10% / 10% / 10% Attack Speed and 2% / 3% / 4% / 4% / 4% Cooldown Reduction. Other allies gain one quarter of those values. Caps are 5 / 7 / 8 / 9 / 10 stacks. Earn a stack every 2 / 2 / 2 / 1,8 / 1,6 seconds, starting after the first interval. |
| Ice | 1 / 2 / 3 / 4 / 5 points | Ice 1 is active with any Ice unit fielded. Higher tiers require at least that many Ice units in the starting lineup and that many living enemies Chilled at once. Ice ability Crowd Control applies Chill for 3 seconds at Ice 1 or 4 seconds at higher tiers. Chill reduces Attack Speed by 15% / 20% / 25% / 30% / 35% and physical damage dealt by 10% / 12% / 15% / 20% / 25%. At Ice 5, Ice ability damage also applies Chill. Chill is a single status. Reapplying it keeps the longer of the remaining duration and the new duration. |
| Water | 3 / 4 / 5 units | Water units cast twice in the same action at 70% / 80% / 90% effectiveness per cast. Resolve the first cast and update the game state before resolving the second. Both share one cooldown and count separately toward cast counters. Effectiveness scales damage, healing, shield size, and timed-effect duration unless the ability specifies otherwise. Identical timed effects on the same target keep the longer remaining duration. Shields from the pair keep the larger remaining shield. Explicitly stacking effects follow their ability rules. Each activation produces at most two casts. |
| Nature | 1 / 3 / 4 / 5 / 7 / 9 points | Each fielded Nature unit gives 1 point. Each distinct non-Nature element gives 1 additional point, up to the number of fielded Nature units. Cumulative team buffs are 12% Max Health / regeneration of 1,2% Max Health per second / double Nature regeneration below half Health / 15% more healing received / 20 Attack Power and Magic Power / 20 Armor and Magic Resist. Nature units receive 50% more of the numerical stat bonuses. The below-half-Health rule doubles Nature regeneration for its recipient. |
| Earth | 2 / 3 / 4 / 5 units | Place 1 / 2 / 2 / 3 Earth Statues on empty spaces. Statues occupy those spaces and use no unit slots. Each has 500 / 600 / 700 / 700 Health. Each statue taunts enemies within 1 space for 2 seconds the first time an enemy enters its taunt range, including enemies already in range at combat start. At Earth 5, taunt range increases to 2 spaces. When destroyed, each statue deals 80 / 100 / 125 / 125 physical damage to adjacent enemies. |
| Magma | Exactly 1 / 3 units | With exactly 1, it gains **(24 + 6 * Unit Level)% Damage Amp**. With exactly 3, each gains **(16 + 2 * Unit Level)% Damage Amp** based on its own level. Other counts have no Magma bonus. |
| Metal | 3 or more units to activate, then 0 / 2 / 4 / 6 / 8 combat points | All allies gain 30 / 35 / 40 / 45 / 50 Magic Resist at the current combat tier. Track magic damage each Metal unit prevents through its own Magic Resist. Every cumulative amount equal to 10% of that unit's Max Health adds 1 team point and reduces that unit's remaining repeat cooldown by 1 / 1 / 1,25 / 1,5 / 2 seconds. Carry unused prevention progress across hits. |
| Arcane | 2 / 4 / 6 / 8 / 10 / 12 / 13 / 14 points | Use the shared class and Arcane level-point rule. For each point an Arcane unit personally contributes, it gains 12 / 14 / 16 / 18 / 20 / 22 / 24 / 26 Magic Power and a starting shield equal to 3% / 4% / 4% / 5% / 5% / 6% / 6% / 7% of Max Health. The shield lasts 6 seconds. |
| Light | 1 / 2 / 3 / 4 / 5 points | Light 1 is active with one fielded Light unit. Higher tiers count distinct Light units that recovered Health or received a shield during the fight. Light units receive 15% / 22% / 30% / 38% / 40% more healing and shielding. Recovering Health or receiving a shield grants 10% / 15% / 20% / 28% / 30% Damage Amp for 4 seconds. Reapplying refreshes the effect, up to one stack. Lifesteal counts when it restores Health. |
| Dark | 1 / 2 / 3 / 4 / 5 / 6 / 8 / 9 points | Each fielded Dark unit gives 1 point and earns 1 more on its first kill that fight. Bonuses accumulate for Dark units: (1) 10% Lifesteal, (2) direct hits mark enemies below half Health for 4 seconds and Dark units prioritize marked enemies in range, (3) +5 percentage points of Lifesteal against marked enemies, (4) direct hits execute enemies left below 8% Health, (5) kills reduce repeat cooldown remaining by 25%, (6) each Dark unit survives its first lethal hit at 25% Max Health, (8) raise the execute threshold to 10%, (9) raise the cooldown refund to 50%. Executions count as kills. |

### Champion

One unit per element is rolled as its Champion at match setup, shared by all players for the match. At combat start, your highest-level fielded Champion gains `(6 + 2 * Unit Level)%` Max Health and `((3 * Unit Level + 7) / 2)%` Damage Amp. If your highest-level Champions tie, one is chosen at random for that fight. Each team has at most one active Champion.

## Units

### Fire

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Fire dagger wielder with a burning cloak | 700 | 15 | 15 | 80 | 0 | 1,00 | 1 | 3 | 5 |
| Bruiser | Fire dancer who attacks with fiery waves | 1050 | 25 | 20 | 65 | 0 | 0,90 | 2 | 0 | 0 |
| Caster | Fire mage with a burning orb | 650 | 15 | 20 | 45 | 0 | 0,75 | 4 | 4 | 6 |
| Slayer | Fire archer with a short fire bow | 850 | 15 | 15 | 75 | 0 | 1,00 | 5 | 4 | 3 |
| Tank | Fire knight who fights and shields himself with fiery hands | 1250 | 45 | 35 | 45 | 0 | 0,80 | 1 | 2 | 8 |

#### Assassin

Teleport to the open hex nearest to the enemy with the lowest current Health. Strike that enemy 5 times over 1 second. Each hit deals `(12 * (Unit Level + 3) / 4 + 30% * Attack Power)` physical damage and applies Ignite.

#### Bruiser

Passive. Basic attacks deal 100% of Attack Power as physical damage to the target and 50% to each enemy adjacent to it. Every enemy hit also takes `(16 * (Unit Level + 3) / 4 + 30% * Magic Power)` bonus magic damage and receives Ignite.

#### Caster

Cast Wild Fire on the hex within 4 hexes that covers the most enemies in a 1-hex radius. Wild Fire lasts 3 seconds and hits on cast and again after 1 and 2 seconds. Each hit deals `(64 * (Unit Level + 3) / 4 + 75% * Magic Power)` magic damage, applies Ignite, and reduces healing received by 25% for 3 seconds. Each hit refreshes the healing reduction.

#### Slayer

Become Infused for 5 seconds. While Infused, gain `(33 + 2 * Unit Level)%` bonus Attack Speed and apply Ignite with each basic attack. Cooldown starts when Infused ends.

#### Tank

Gain a shield for up to 4 seconds equal to `(12 + (Armor + Magic Resist) / 5)%` of Max Health. Taking damage while shielded emits a wave that hits enemies within 2 hexes, including on the hit that breaks the shield. Each wave deals `(24 * (Unit Level + 3) / 4 + 40% * Magic Power)` magic damage and applies Ignite. Waves can trigger once every 0,75 seconds. Cooldown starts when the shield breaks or expires.

### Electric

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Electric fighter with a sword | 710 | 15 | 20 | 75 | 0 | 1,05 | 1 | 2,5 | 5,5 |
| Bruiser | Electric monk who channels lightning | 1050 | 25 | 25 | 60 | 0 | 0,90 | 1 | 1 | 2,5 |
| Caster | Electric wizard with a large staff | 675 | 15 | 25 | 40 | 0 | 0,75 | 4 | 4 | 6 |
| Slayer | Electric fighter who shoots lightning bolts from his hands | 800 | 15 | 20 | 72 | 0 | 1,10 | 4 | 0 | 0 |
| Tank | Electric knight with a large hammer | 1200 | 40 | 40 | 45 | 0 | 0,75 | 1 | 3 | 9 |

#### Assassin

Dash through the nearest enemy within 4 hexes, dealing `(80 * (Unit Level + 3) / 4 + 75% * Attack Power)` magic damage. Land on an open hex adjacent to the target on its far side. If no such hex is open, deal damage and hold position. After Thunder, follow with a second dash through the other enemy with the lowest current Health within 3 hexes of your landing position, dealing 75% of the first dash's damage before mitigation.

#### Bruiser

Zap all enemies within 1 hex for `(32 * (Unit Level + 3) / 4 + 35% * Magic Power)` magic damage. After Thunder, the radius increases to 2 hexes. When Thunder strikes, immediately cast the upgraded zap and keep the regular cooldown running. If the regular zap is due at the same time, resolve one upgraded zap and start the next regular cooldown.

#### Caster

Cast Minor Thunder on the hex within 4 hexes that covers the most enemies in a 1-hex radius. Reduce each enemy hit's Magic Resist by 15 for 4 seconds, to a minimum of 0, then deal `(32 * (Unit Level + 3) / 4 + 55% * Magic Power + 4% of the target's Max Health)` magic damage. After Thunder, also reduce Armor by 15 for 4 seconds, to a minimum of 0, and increase the Max Health damage from 4% to 6%.

#### Slayer

Passive. Each basic attack ricochets to the nearest other enemy within 2 hexes of the primary target, dealing 40% of current Attack Power as physical damage. After Thunder, the first ricochet deals 70% of current Attack Power. On every second basic attack after Thunder, it can bounce again to the nearest unhit enemy within 2 hexes of the second target for 40% of current Attack Power as physical damage. The primary hit and each ricochet apply the full Slayer bonus.

#### Tank

Stun all enemies within 2 hexes for 0,5 seconds and deal `(64 * (Unit Level + 3) / 4 + 40% * Magic Power)` magic damage to them. Gain a shield for 4 seconds equal to 75% of the damage dealt by this cast after mitigation, capped at 20% of Max Health. When Thunder strikes, gain a shield equal to 18% of Max Health for 4 seconds. If both shields overlap, keep the larger remaining shield. While shielded, gain 20 Armor and 20 Magic Resist.

### Wind

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Wind assassin who attacks with shurikens | 690 | 15 | 15 | 75 | 0 | 1,10 | 1 | 3,5 | 6 |
| Bruiser | Wind sword wielder | 1000 | 25 | 20 | 68 | 0 | 1,00 | 1 | 3 | 4,5 |
| Caster | Wind mage with a spiral staff | 650 | 15 | 20 | 42 | 0 | 0,75 | 4 | 4,5 | 6 |
| Slayer | Wind skirmisher with a crossbow | 820 | 15 | 20 | 70 | 0 | 1,05 | 3 | 2 | 3,5 |
| Tank | Wind guardian with a circular shield | 1200 | 40 | 35 | 45 | 0 | 0,85 | 1 | 2 | 4,5 |

#### Assassin

Teleport to an open hex behind the farthest enemy. If that space is blocked, use the open hex adjacent to the target that is farthest from your starting position. If all adjacent hexes are occupied, throw from your current position. The shuriken deals `(72 * (Unit Level + 3) / 4 + 65% * Attack Power)` physical damage and pushes the target up to 2 hexes away from you. The push stops before an occupied hex or the board edge.

#### Bruiser

Passive. Basic attacks ignore 15% of the target's Armor and build 1 Hit stack, up to 6. On cast, consume all Hit stacks to strike the nearest enemy within 1 hex for `((40 + 12 * Hit Stacks) * (Unit Level + 3) / 4 + (25% + 10% * Hit Stacks) * Attack Power)` physical damage.

#### Caster

Each cast adds 1 Storm stack for the rest of combat and starts or refreshes a 4-second board-wide Windstorm. Storm stacks have no cap. The storm hits all enemies when it starts and every second thereafter, dealing `((12 + 4 * Storm Stacks) * (Unit Level + 3) / 4 + 15% * Magic Power)` magic damage per tick. Enemies have 20% reduced Movement Speed while the storm is active. Refreshing an active storm increases the damage of future ticks and keeps the existing tick schedule.

#### Slayer

If the nearest enemy is within 2 hexes, retreat up to 2 hexes, one step at a time. Each step must lead to an open adjacent hex, increase distance from that enemy, and keep your current target within basic attack range. Each step takes 0,15 seconds. If no step qualifies, hold position. Your next basic attack deals `(24 * (Unit Level + 3) / 4 + 30% * Attack Power)` bonus physical damage. Only one enhanced attack can be held.

#### Tank

Rotate through three effects in order: gain a shield equal to 22% of Max Health for 3 seconds, restore 14% of Max Health, then deal `(96 * (Unit Level + 3) / 4 + 60% * Magic Power)` magic damage to all enemies within 2 hexes. Each cast advances the rotation, including a damage cast that hits no enemies.

### Ice

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Ice assassin with frost daggers | 700 | 15 | 20 | 76 | 0 | 1,05 | 1 | 3,5 | 6 |
| Bruiser | Ice bruiser with frost gauntlets | 1100 | 30 | 25 | 65 | 0 | 0,85 | 1 | 4 | 8 |
| Caster | Ice mage with a crystal staff | 675 | 15 | 25 | 40 | 0 | 0,75 | 4 | 4 | 8,5 |
| Slayer | Ice spear wielder | 850 | 15 | 20 | 68 | 0 | 1,00 | 4 | 0 | 0 |
| Tank | Ice guardian in frozen armor | 1250 | 40 | 45 | 42 | 0 | 0,75 | 1 | 2,5 | 6,5 |

#### Assassin

Choose the lowest-current-Health enemy within 4 hexes that has an open adjacent hex, prioritizing Chilled enemies. Blink to the nearest open hex beside it. Deal `(80 * (Unit Level + 3) / 4 + 65% * Attack Power)` magic damage, increased by 35% if the target was already Chilled before the hit. Then Stun it for 0,6 seconds and apply Chill for 3 seconds at Ice 1 or 4 seconds at higher Ice tiers.

#### Bruiser

Wind up for 0,75 seconds, then strike the nearest enemy within 2 hexes for `(156 * (Unit Level + 3) / 4 + 100% * Attack Power)` physical damage and apply Chill for 7 seconds.

#### Caster

Freeze the other ally with the lowest Health percentage within 4 hexes who is adjacent to at least one enemy. For 1 second, that ally is Stunned, remains targetable, and is immune to damage. Restore `(10% of the ally's Max Health + 50% * Magic Power)` Health over that second. When the freeze starts, deal `(56 * (Unit Level + 3) / 4 + 55% * Magic Power)` magic damage to enemies adjacent to the ally and apply Chill for 4 seconds.

#### Slayer

Passive. Every second basic attack throws an ice spear at its target. The attack deals its usual damage plus `(12 * (Unit Level + 3) / 4 + 3% of the target's Max Health)` bonus magic damage and applies Chill for 3 seconds.

#### Tank

Emit an ice burst that deals `(56 * (Unit Level + 3) / 4 + 45% * Magic Power)` magic damage to all enemies within 2 hexes and applies Chill for 3 seconds. On death, explode once and apply Chill to all enemies for 4 seconds. The explosion deals `(104 * (Unit Level + 3) / 4 + 60% * Magic Power)` magic damage to enemies within 2 hexes and 50% of that damage to enemies farther away.

### Water

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Water spear wielder | 720 | 15 | 20 | 76 | 0 | 1,00 | 1 | 2,5 | 4,5 |
| Bruiser | Water brawler with tidal gauntlets | 1120 | 30 | 25 | 64 | 0 | 0,90 | 1 | 2 | 5 |
| Caster | Water mage with a rain staff | 700 | 15 | 25 | 38 | 0 | 0,75 | 4 | 3,5 | 8 |
| Slayer | Water swordsman with a flowing blade | 950 | 20 | 20 | 68 | 0 | 1,00 | 1 | 2 | 3 |
| Tank | Water guardian who plants water bombs | 1250 | 40 | 40 | 45 | 0 | 0,80 | 1 | 3 | 6 |

#### Assassin

Thrust through the nearest enemy within 3 hexes, dealing `(50 * (Unit Level + 3) / 4 + 55% * Attack Power)` physical damage and `(32 * (Unit Level + 3) / 4 + 35% * Magic Power)` magic damage. Land on an open hex adjacent to the target on its far side. If no landing hex is open, deal damage and hold position. Every fourth cast targets the farthest enemy on the board and deals 75% more damage of both types.

#### Bruiser

Strike the nearest enemy within 3 hexes for `(64 * (Unit Level + 3) / 4 + 65% * Attack Power)` physical damage and pull it 1 hex toward you if an open hex is available. For the second cast, prioritize a different enemy within range so you can pull two enemies into melee.

#### Caster

Create a 1-hex-radius rain zone centered within 4 hexes, choosing the hex that covers the most allies. The zone lasts 4 seconds and heals allies inside for `(28 * (Unit Level + 3) / 4 + 30% * Magic Power)` on cast and again after 1, 2, and 3 seconds. Their basic attacks deal `(12 * (Unit Level + 3) / 4 + 20% * Magic Power)` bonus magic damage while inside. A second cast creates a separate zone, prioritizing allies outside the first. Overlapping zones both heal, and basic attacks use the stronger rain bonus. Water scales healing and bonus damage, and both zones last 4 seconds.

#### Slayer

Thrust along the 2-hex line from your position that hits the most enemies. Each enemy in the line takes `(20 * (Unit Level + 3) / 4 + 3% of the target's Max Health)` True Damage. The thrust counts as an ability hit.

#### Tank

Passive. Regenerate 0,75% of Max Health per second. Mark 2 hexes within 5 hexes, choosing spots whose 1-hex blast radii cover the most distinct enemies. Every fourth cast marks 4 hexes. After 0,75 seconds, the bombs explode, dealing `(48 * (Unit Level + 3) / 4 + 40% * Magic Power)` magic damage and Stunning enemies for 0,5 seconds. Each enemy can be hit once per cast, even if several blasts overlap.

### Nature

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Nature scout who transforms into a cougar | 710 | 15 | 20 | 75 | 0 | 1,05 | 1 | 4 | 0 |
| Bruiser | Nature fighter who transforms into a boar | 1100 | 25 | 20 | 58 | 0 | 0,85 | 1 | 3,5 | 6,5 |
| Caster | Nature witch who takes the form of a serpent | 670 | 15 | 25 | 40 | 0 | 0,75 | 4 | 3,5 | 6 |
| Slayer | Nature hunter who summons thorn plants | 820 | 15 | 20 | 68 | 0 | 1,00 | 4 | 1,5 | 3 |
| Tank | Nature guardian who transforms into a bear | 1250 | 45 | 35 | 42 | 0 | 0,75 | 1 | 3 | 5,5 |

#### Assassin

Once per combat, transform into a cougar and teleport behind the living enemy that has dealt the most damage so far. If the hex behind it is blocked, use the nearest open hex adjacent to it. Prioritize that enemy for basic attacks while it is in range. After transforming, each basic attack deals bonus physical damage equal to `(8 * (Unit Level + 3) / 4 + 20% * Attack Power)` multiplied by the fraction of Health the target is missing.

#### Bruiser

Passive. Gain 25% more bonus Max Health from traits and other effects, and receive 20% more healing. Basic attacks deal bonus physical damage equal to `(1,9 + 0,1 * Unit Level)%` of your Max Health. On cast, restore `(11,5 + 0,5 * Unit Level)%` of your Max Health.

#### Caster

Poison the enemy with the highest current Health within 4 hexes for 4 seconds. The target takes 15% more damage from all sources while Poisoned, including the poison itself. The poison deals `(24 * (Unit Level + 3) / 4 + 35% * Magic Power)` magic damage on cast and again after 1, 2, and 3 seconds. Reapplying refreshes the poison and its damage vulnerability.

#### Slayer

Summon a thorn plant on an open hex within 2 hexes, prioritizing a hex with an enemy in the plant's attack range. Each plant has 12% of your Max Health, Range 3, and 0,65 Attack Speed. Its basic attacks deal `(12 * (Unit Level + 3) / 4 + 20% * Attack Power)` physical damage and apply the full Slayer bonus. At 5 living plants, each cast instead grants all living plants 15% bonus Attack Speed for the rest of combat. This bonus stacks. If a plant dies, the next cast summons a replacement.

#### Tank

Taunt all enemies for 1,25 seconds. During the taunt, enemies that can reach the bear with a basic attack switch their target to it. Each cast grants `(4 + Unit Level / 4)` percentage points of physical and magic Damage Reduction for the rest of combat, up to 25% from this ability. This reduction multiplies with the Tank trait.

### Earth

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Earth quarry runner with wrapped fists and a single stone knuckle guard | 750 | 20 | 15 | 76 | 0 | 1,00 | 1 | 3,5 | 6,5 |
| Bruiser | Earth mine breaker in a layered slate apron carrying a square-faced maul | 1150 | 30 | 20 | 82 | 0 | 0,85 | 1 | 0 | 0 |
| Caster | Earth surveyor who triggers earthquakes with a folding tripod and stone pendulum | 750 | 25 | 20 | 42 | 0 | 0,75 | 3 | 4 | 9 |
| Slayer | Earth swordsman with a broad blade and a sliding counterweight | 960 | 25 | 20 | 105 | 0 | 0,65 | 1 | 3 | 6 |
| Tank | Earth gatekeeper carrying two slabs that close into a shield | 1300 | 45 | 35 | 46 | 0 | 0,75 | 1 | 2 | 8 |

#### Assassin

Passive. Every second basic attack deals `(20 * (Unit Level + 3) / 4 + 25% * Attack Power)` bonus physical damage. On cast, target the enemy within 5 hexes who has dealt the most damage this fight and has a reachable adjacent hex. Charge to that hex along an open path of up to 5 steps. Deal `(68 * (Unit Level + 3) / 4 + 65% * Attack Power)` physical damage to the target and Stun it for 0,75 seconds.

#### Bruiser

Passive. Every second, add `(16 * (Unit Level + 3) / 4 + 2% of Max Health)` to your shield, up to 18% of Max Health from this ability. The first shield is gained 1 second into combat.

#### Caster

Create an earthquake centered on yourself. All enemies within 3 hexes take `(88 * (Unit Level + 3) / 4 + 65% * Magic Power)` magic damage and are Stunned for 1,25 seconds.

#### Slayer

Passive. Convert each percentage point of positive bonus Attack Speed into 1% basic attack Damage Amp. This amplifies both the attack's physical damage and the Slayer trait's bonus True Damage. This unit deals 150% of the usual Slayer bonus True Damage per hit before applying the converted Damage Amp. Attack Speed slows still reduce its attack rate. On cast, gain `(20 + 2 * Unit Level)%` bonus Attack Speed for 4 seconds, converted by the passive.

#### Tank

Gain a shield for up to 4 seconds equal to `(60 * (Unit Level + 3) / 4 + 16% of Max Health + 3% of Max Health per adjacent ally)`. Count up to 3 adjacent allied units or Earth Statues at cast time. Once two different enemies have damaged you during the same shield, gain 20 Armor and 15 Magic Resist until it breaks or expires. Damage absorbed by the shield counts.

### Magma

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Magma masked skirmisher who throws a red-hot ring | 700 | 15 | 20 | 76 | 0 | 1,00 | 2 | 3,5 | 6,5 |
| Bruiser | Magma foundry brawler wielding oversized blacksmith's tongs | 1050 | 30 | 20 | 65 | 0 | 0,90 | 2 | 0 | 0 |
| Caster | Magma rainmaker who swings a molten crucible on a chain | 660 | 15 | 20 | 42 | 0 | 0,75 | 4 | 4,5 | 7 |
| Slayer | Magma marksman with a smoked-glass visor and a revolving hand cannon | 800 | 15 | 20 | 70 | 0 | 1,00 | 4 | 2,5 | 4,5 |
| Tank | Magma guardian whose basalt shell liquefies during combat | 1250 | 40 | 35 | 45 | 0 | 0,80 | 1 | 3 | 9 |

#### Assassin

Hurl a molten ring at the enemy with the lowest percentage of current Health within 5 hexes. Deal `(48 * (Unit Level + 3) / 4 + 40% * Attack Power + 12% of the target's Max Health)` physical damage.

#### Bruiser

Passive. Gain 1 Heat stack every 2 seconds, up to 12 stacks. Each stack grants `(2,8 + 0,2 * Unit Level)%` of level-scaled base Attack Power as bonus Attack Power and 2% bonus Attack Speed for the rest of combat.

#### Caster

Cast Magma Rain on the hex within 4 hexes that covers the most enemies in a 1-hex radius. The rain hits on cast and after 1 and 2 seconds. The first two hits have a 1-hex radius, and the final hit expands to 2 hexes. Each hit deals `(36 * (Unit Level + 3) / 4 + 45% * Magic Power)` True Damage and benefits from 50% of the Magma trait's Damage Amp.

#### Slayer

Passive. Every second, gain `(1,8 + 0,2 * Unit Level)` percentage points of Critical Hit Chance for basic attacks and Magma Bolt, up to 40%. These critical hits deal 150% of their normal damage. On cast, fire Magma Bolt at the nearest enemy within 4 hexes for `(80 * (Unit Level + 3) / 4 + 55% * Magic Power)` magic damage. If the bolt crits, subtract 1,5 seconds from its cooldown after the cooldown starts.

#### Tank

Enter molten form for 1,5 seconds. While molten, remain targetable, continue basic attacks, and become immune to damage. Restore (11 + Unit Level)% of Max Health over the duration in three equal ticks, at 0,5, 1, and 1,5 seconds.

### Metal

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Metal infiltrator with a reel of razor wire | 710 | 15 | 25 | 74 | 0 | 1,05 | 1 | 3 | 6 |
| Bruiser | Metal infantryman with a long billhook | 1050 | 30 | 30 | 65 | 0 | 0,95 | 2 | 3 | 7 |
| Caster | Metal bellfounder with a tuning hammer | 720 | 20 | 25 | 45 | 0 | 0,70 | 3 | 4,5 | 8 |
| Slayer | Metal weapon thrower with a chisel, spike, and crescent blade | 825 | 15 | 25 | 68 | 0 | 0,90 | 4 | 0 | 0 |
| Tank | Metal warden with a folding cage shield | 1250 | 40 | 45 | 44 | 0 | 0,75 | 1 | 2 | 9 |

#### Assassin

Among enemies within 5 hexes with an open adjacent hex, target the one that has dealt the most magic damage this fight. Teleport to the nearest open hex beside it, deal `(84 * (Unit Level + 3) / 4 + 65% * Attack Power)` physical damage, and Silence it for 1,5 seconds. Silenced units can still basic attack and must wait for Silence to end before starting an ability.

#### Bruiser

Passive. Basic attacks apply Bleed, dealing `(4 + Unit Level / 2)%` of the target's Max Health as physical damage over 4 seconds. Bleed ticks every second. Reapplying refreshes its duration and preserves the tick schedule, up to one stack. On cast, gain 1 basic attack Range for 4 seconds. During this time, attacks also hit the enemy directly behind the target if it is within attack range, dealing 60% of Attack Power as physical damage and applying Bleed.

#### Caster

Swing your hammer to send a shockwave in a 3-hex cone from your position, choosing the direction that hits the most enemies. Reduce each enemy hit's Magic Resist by 20 for 4 seconds, to a minimum of 0, then deal `(124 * (Unit Level + 3) / 4 + 65% * Magic Power)` magic damage. Reapplying refreshes the resistance reduction.

#### Slayer

Passive. Each basic attack deals its usual damage and launches one weapon. Chisel: If the target has at least 30 Armor or Magic Resist and is unaffected by your Chisel, reduce both stats by 12 for 4 seconds before the hit, to a minimum of 0. Spike: Otherwise, if the target has at least 125% of your Max Health, deal `(12 * (Unit Level + 3) / 4 + 3% of the target's Max Health)` bonus magic damage. Blade: Otherwise, deal `(24 * (Unit Level + 3) / 4 + 25% * Attack Power)` bonus physical damage. Each attack counts once for Slayer.

#### Tank

Create a zone within 2 hexes of your position for up to 4 seconds. The zone absorbs 30% of damage after mitigation for you and allies inside, up to a shared capacity of `(70 * (Unit Level + 3) / 4 + 12% of your Max Health)`. When the capacity is filled, the zone collapses and deals 60% of the absorbed damage as magic damage to each enemy inside.

### Arcane

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Arcane card thrower with an engraved deck | 690 | 15 | 25 | 72 | 0 | 1,00 | 3 | 3,5 | 6 |
| Bruiser | Arcane runesmith with an engraved chain flail | 1080 | 25 | 25 | 62 | 0 | 0,90 | 1 | 2 | 6 |
| Caster | Arcane illusionist who folds enchanted paper animals | 665 | 15 | 25 | 38 | 0 | 0,75 | 4 | 4 | 7,5 |
| Slayer | Arcane marksman with a rotating prism bow | 820 | 15 | 20 | 70 | 0 | 1,00 | 4 | 2,5 | 4,5 |
| Tank | Arcane guardian carrying a hinged portal frame | 1250 | 40 | 40 | 42 | 0 | 0,80 | 1 | 2,5 | 8 |

#### Assassin

Choose an enemy within 5 hexes with an open adjacent hex, prioritizing the nearest isolated enemy. An enemy is isolated if it has no other enemies of yours within 1 hex of it. Blink next to the target and deal `(68 * (Unit Level + 3) / 4 + 65% * Magic Power)` magic damage to it and enemies adjacent to it. Deal 65% more damage to the primary target if it was isolated. Immediately return to your starting hex.

#### Bruiser

Passive. While shielded, gain 1 basic attack Range and deal `(24 * (Unit Level + 3) / 4 + 35% * Magic Power)` bonus magic damage with each basic attack. This works with any shield, including the Arcane starting shield. On cast, gain a shield for 3 seconds equal to `(56 * (Unit Level + 3) / 4 + 7% of Max Health + 60% * Magic Power)`.

#### Caster

Polymorph an enemy within 5 hexes for 2 seconds. Prioritize enemies this Caster has never Polymorphed this fight, then the enemy who has dealt the most damage. Polymorphed enemies are unable to move, basic attack, or cast. Your team switches away from them for basic attacks and targeted abilities. Area damage can still hit them. If the target was previously Polymorphed by this Caster or is the last living enemy, the cast also deals `(176 * (Unit Level + 3) / 4 + 110% * Magic Power)` magic damage.

#### Slayer

Fire 2 arcane missiles on your first cast. Each later cast fires 1 additional missile, with no cap during the fight. Each missile deals `(28 * (Unit Level + 3) / 4 + 25% * Magic Power)` magic damage. Cycle through enemies within 5 hexes from nearest to farthest before repeating targets. If only one enemy is in range, all missiles can hit it. Each missile applies the full Slayer bonus.

#### Tank

Target the ally with the lowest Health percentage within 3 hexes who is below 60% Health and in an enemy's basic attack range. Teleport that ally to the nearest open hex within 3 hexes of its current position that is outside every enemy's basic attack range. The Tank holds position. Both units gain a shield for 4 seconds equal to `(64 * (Unit Level + 3) / 4 + 8% of the Tank's Max Health + 60% * Magic Power)`. If no safe hex is available, shield both units in place. If no ally qualifies, shield only the Tank.

### Light

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Light duelist in white plate with a mirrored blade fan | 710 | 15 | 20 | 74 | 0 | 1,05 | 1 | 3 | 6,5 |
| Bruiser | Light crusader carrying a long flanged mace | 1100 | 25 | 25 | 65 | 0 | 0,90 | 2 | 2,5 | 6 |
| Caster | Light battle cleric with a steel censer | 675 | 15 | 25 | 38 | 0 | 0,75 | 4 | 3,5 | 7,5 |
| Slayer | Light knight with a lance fitted with a sun lens | 820 | 15 | 20 | 70 | 0 | 1,00 | 4 | 3 | 6 |
| Tank | Light sentinel with a stained-glass pavise and a short hammer | 1240 | 40 | 35 | 45 | 0 | 0,80 | 1 | 3 | 9 |

#### Assassin

Judgement. Among enemies within 4 hexes with an open adjacent hex, prioritize the one attacking the ally with the lowest Health percentage. If none qualify for priority, choose the nearest eligible enemy. Shield yourself for 2 seconds for `(40 * (Unit Level + 3) / 4 + 7% of Max Health)`, then blink beside the target and strike for `(100 * (Unit Level + 3) / 4 + 60% * Attack Power)` physical damage. The shield applies before the strike.

#### Bruiser

Smite the nearest enemy within 2 hexes for `(80 * (Unit Level + 3) / 4 + 65% * Attack Power)` physical damage. The impact releases a healing flash that restores `(36 * (Unit Level + 3) / 4 + 20% of the damage dealt after mitigation)` Health to you and to the wounded ally with the lowest Health percentage within 2 hexes.

#### Caster

Launch a holy orb at the wounded ally with the lowest Health percentage within 5 hexes, healing for `(92 * (Unit Level + 3) / 4 + 85% * Magic Power)`. It can jump to two other wounded allies, each within 2 hexes of the previous recipient, healing for 70% and 49% of the initial heal amount. The orb bursts on its final hex, dealing `(72 * (Unit Level + 3) / 4 + 55% * Magic Power)` magic damage to enemies within 1 hex. If no wounded ally is in range, launch the orb at the nearest enemy within 5 hexes.

#### Slayer

Passive. When another ally heals or shields you, gain 1 charge, up to 2. A charged basic attack spends 1 charge to fire a light beam, dealing `(28 * (Unit Level + 3) / 4 + 35% * Attack Power)` bonus magic damage to the target and 50% of that damage to one enemy directly behind it. Both hits apply the full Slayer bonus. On cast, gain 1 charge and a shield for 3 seconds worth `(44 * (Unit Level + 3) / 4 + 30% * Magic Power)`.

#### Tank

Shield yourself and up to 3 allies within 2 hexes for 4 seconds, prioritizing the lowest Health percentages. Each shield is worth `(56 * (Unit Level + 3) / 4 + 6% of the Tank's Max Health + 55% * Magic Power)`. When the first of these shields breaks from damage, smite the attacker for `(56 * (Unit Level + 3) / 4 + 40% * Magic Power)` magic damage. If the protected unit survives the hit, heal it for `(45 * (Unit Level + 3) / 4 + 35% * Magic Power)`. This triggers once per cast.

### Dark

| Class | Design | Health | Armor | Magic Resist | Attack Power | Magic Power | Attack Speed | Range | Start CD | CD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Assassin | Dark executioner with a crescent cleaver | 720 | 15 | 20 | 76 | 0 | 1,00 | 1 | 3,5 | 6,5 |
| Bruiser | Dark gaoler with venom-coated chain weights | 1100 | 25 | 20 | 63 | 0 | 0,90 | 2 | 3,5 | 6 |
| Caster | Dark necromancer carrying a lantern of bone keys | 665 | 15 | 25 | 39 | 0 | 0,75 | 4 | 3,5 | 6,5 |
| Slayer | Dark sharpshooter with a long bone blowgun | 810 | 15 | 20 | 70 | 0 | 1,00 | 4 | 0 | 0 |
| Tank | Dark crypt guardian carrying a chained coffin lid | 1250 | 40 | 40 | 44 | 0 | 0,75 | 1 | 2,5 | 6,5 |

#### Assassin

Blink to an open hex beside the enemy with the lowest Health percentage within 4 hexes. Deal `(72 * (Unit Level + 3) / 4 + 70% * Attack Power)` physical damage, then execute the target if its Health is below `(8 + Unit Level / 2)%`. If the Dark trait also grants an execute, use the higher threshold.

#### Bruiser

Passive. Basic attacks Poison the target for 4 seconds, dealing `(10 * (Unit Level + 3) / 4 + 1% of the target's Max Health)` magic damage per second. Reapplying refreshes the duration and preserves the tick schedule, up to one stack. On cast, strike the nearest enemy within 2 hexes for `(44 * (Unit Level + 3) / 4 + 40% * Attack Power)` physical damage. If the target has your Poison, consume it and deal its remaining scheduled damage immediately as magic damage.

#### Caster

Raise a skeleton on an open hex beside the nearest unused enemy corpse within 5 hexes. Up to 2 skeletons can be alive at once, and each lasts 8 seconds. A skeleton has `(120 * (Unit Level + 3) / 4 + 55% * Magic Power)` Health, Range 1, and 0,90 Attack Speed. Its basic attacks deal `(22 * (Unit Level + 3) / 4 + 25% * Magic Power)` physical damage. Credit skeleton kills to the necromancer for Dark rewards. If no skeleton can be raised, fire a Grave Bolt at the nearest enemy within 5 hexes for `(68 * (Unit Level + 3) / 4 + 60% * Magic Power)` magic damage.

#### Slayer

Passive. Every third consecutive basic attack against the same enemy fires a cursed dart, dealing `(24 * (Unit Level + 3) / 4 + 25% * Attack Power)` bonus magic damage and Silencing it for 1 second. The count resets when the target changes. Silenced enemies can still basic attack and must wait before starting an ability.

#### Tank

Gain a shield for 4 seconds equal to `(104 * (Unit Level + 3) / 4 + 16% of Max Health)`. Chain up to 2 nearby enemies within 2 hexes for 3 seconds, choosing the nearest first. Each chain deals `(16 * (Unit Level + 3) / 4 + 30% * Magic Power)` magic damage once per second and heals you for 50% of the damage it deals. A chain breaks if its target dies or moves beyond 2 hexes.
