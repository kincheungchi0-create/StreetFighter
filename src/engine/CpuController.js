import { Control } from '../constants/controls.js';
import { FighterDirection, FighterState } from '../constants/fighter.js';
import { HEALTH_MAX_HIT_POINTS } from '../constants/battle.js';
import { STAGE_FLOOR, STAGE_PADDING, STAGE_WIDTH } from '../constants/stage.js';
import { gameState } from '../states/gameState.js';
import { setVirtualControls } from './InputHandler.js';

const FORWARD = 'forward';
const BACK = 'back';
const UP = Control.UP;
const DOWN = Control.DOWN;

const PUNCHES = [
	Control.LIGHT_PUNCH,
	Control.MEDIUM_PUNCH,
	Control.HEAVY_PUNCH,
];
const KICKS = [Control.LIGHT_KICK, Control.MEDIUM_KICK, Control.HEAVY_KICK];
const HEAVY_ATTACKS = [Control.HEAVY_PUNCH, Control.HEAVY_KICK];

const HURT_STATES = new Set([
	FighterState.HURT_HEAD_LIGHT,
	FighterState.HURT_HEAD_MEDIUM,
	FighterState.HURT_HEAD_HEAVY,
	FighterState.HURT_BODY_LIGHT,
	FighterState.HURT_BODY_MEDIUM,
	FighterState.HURT_BODY_HEAVY,
]);

const ATTACKING_STATES = new Set([
	FighterState.LIGHT_PUNCH,
	FighterState.MEDIUM_PUNCH,
	FighterState.HEAVY_PUNCH,
	FighterState.LIGHT_KICK,
	FighterState.MEDIUM_KICK,
	FighterState.HEAVY_KICK,
]);

const SPECIAL_STATES = new Set([
	FighterState.SPECIAL_1_LIGHT,
	FighterState.SPECIAL_1_MEDIUM,
	FighterState.SPECIAL_1_HEAVY,
	FighterState.SPECIAL_2_LIGHT,
	FighterState.SPECIAL_2_MEDIUM,
	FighterState.SPECIAL_2_HEAVY,
]);

const CLOSE_RANGE = 76;
const MID_RANGE = 168;

const random = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (probability) => Math.random() < probability;

// Pick an action from [{ weight, action }] skipping zero/negative weights.
const pickWeighted = (candidates) => {
	const valid = candidates.filter((c) => c.weight > 0);
	if (valid.length === 0) return undefined;
	const total = valid.reduce((sum, c) => sum + c.weight, 0);
	let roll = Math.random() * total;
	for (const c of valid) {
		roll -= c.weight;
		if (roll <= 0) return c;
	}
	return valid[valid.length - 1];
};

export class CpuController {
	plan = [];
	stepEndTime = 0;
	currentStep = undefined;
	nextDecisionTime = 0;

	// Per-skill cooldown timestamps & anti-repetition memory
	cooldownUntil = {
		special1: 0,
		special2: 0,
		jump: 0,
		combo: 0,
	};
	lastSkill = '';

	constructor(fighter) {
		this.fighter = fighter;
		this.playerId = fighter.playerId;
		this.ability = fighter.ability ?? 'shoto';
		this.hasSpecial2 = Boolean(fighter.states[FighterState.SPECIAL_2_LIGHT]);
		this.reactionRange =
			this.ability === 'ninja'
				? [65, 165]
				: this.ability === 'juggernaut'
				? [100, 220]
				: [80, 195];
		setVirtualControls(this.playerId, new Set());
	}

	get opponent() {
		return this.fighter.opponent;
	}

	// ------------------------------------------------------------ plan helpers
	hold = (keys, duration) => ({ keys, duration });
	release = (duration) => ({ keys: [], duration });

	press = (attack, holdKeys = []) => [
		this.hold([...holdKeys, attack], 70),
		this.release(55),
	];

	// QCF + Punch: Hadouken / Shuriken Barrage / Lotus Chi / Plasma Cannon / Inferno Wave
	special1 = (button = pick(PUNCHES)) => [
		this.hold([DOWN], 65),
		this.hold([DOWN, FORWARD], 65),
		this.hold([FORWARD], 65),
		this.hold([FORWARD, button], 80),
		this.release(110),
	];

	// QCF + Kick: Shadow Blink / Jade Cyclone Kick / Rocket Bulldozer / Tiger Knee Rush
	special2 = (button = pick(KICKS)) => [
		this.hold([DOWN], 65),
		this.hold([DOWN, FORWARD], 65),
		this.hold([FORWARD], 65),
		this.hold([FORWARD, button], 80),
		this.release(110),
	];

	// Normal hit -> Special cancel combo!
	comboIntoSpecial = (normalBtn, useSpecial2, specialBtn) => [
		this.hold([normalBtn], 65),
		...(useSpecial2 ? this.special2(specialBtn) : this.special1(specialBtn)),
	];

	walk = (direction, duration) => [this.hold([direction], duration)];

	jump = (direction, forceDouble = false) => {
		if (this.ability === 'acrobat' && (forceDouble || chance(0.65))) {
			return [
				this.hold(direction ? [UP, direction] : [UP], 110),
				this.release(150),
				this.hold(direction ? [UP, direction] : [UP], 110),
				this.release(400),
			];
		}
		return [
			this.hold(direction ? [UP, direction] : [UP], 120),
			this.release(random(440, 600)),
		];
	};

	// -------------------------------------------------------------- perception
	findIncomingProjectile = () => {
		const list = this.fighter.entityList?.entitiesList ?? [];
		let nearest = undefined;
		let bestDist = Infinity;

		for (const entity of list) {
			if (!entity.fighter || entity.fighter === this.fighter) continue;
			if (entity.collided || entity.currentState === 'collided') continue;
			const dx = entity.position.x - this.fighter.position.x;
			// Heading toward us if projectile direction opposes relative vector
			const movingTowardUs = Math.sign(dx) !== Math.sign(entity.direction);
			const absDx = Math.abs(dx);
			if (movingTowardUs && absDx < 175 && absDx < bestDist) {
				bestDist = absDx;
				nearest = {
					distance: absDx,
					style: entity.style ?? 'fireball',
				};
			}
		}
		return nearest;
	};

	perceive = (now) => {
		const distance = Math.abs(
			this.fighter.position.x - this.opponent.position.x
		);
		const oppState = this.opponent.currentState;
		const oppAirborne = this.opponent.position.y < STAGE_FLOOR - 12;
		const oppAttacking = ATTACKING_STATES.has(oppState);
		const oppSpecial = SPECIAL_STATES.has(oppState);
		const oppRecovering =
			(oppSpecial ||
				oppState === FighterState.HEAVY_PUNCH ||
				oppState === FighterState.HEAVY_KICK) &&
			this.opponent.animationFrame >= 2;
		const oppCrouching =
			oppState === FighterState.CROUCH ||
			oppState === FighterState.CROUCH_DOWN;

		const selfHp =
			(gameState.fighters[this.playerId]?.hitPoints ?? HEALTH_MAX_HIT_POINTS) /
			HEALTH_MAX_HIT_POINTS;
		const cornered =
			this.fighter.position.x < STAGE_PADDING + 95 ||
			this.fighter.position.x > STAGE_PADDING + STAGE_WIDTH - 95;

		return {
			now,
			distance,
			oppState,
			oppAirborne,
			oppAttacking,
			oppSpecial,
			oppRecovering,
			oppCrouching,
			selfHp,
			cornered,
			incoming: this.findIncomingProjectile(),
		};
	};

	isReady = (skill, now) => now >= (this.cooldownUntil[skill] ?? 0);

	// Marks cooldown & records last skill so the CPU mixes its entire kit cleanly.
	commit = (skillName, plan, now, cooldownMs = 0) => {
		if (cooldownMs > 0) {
			this.cooldownUntil[skillName] = now + cooldownMs;
		}
		this.lastSkill = skillName;
		return plan;
	};

	// --------------------------------------------------------------- decisions
	isBusy = () =>
		HURT_STATES.has(this.fighter.currentState) ||
		SPECIAL_STATES.has(this.fighter.currentState) ||
		this.fighter.position.y < STAGE_FLOOR - 4 ||
		this.fighter.currentState === FighterState.KO ||
		this.fighter.currentState === FighterState.VICTORY;

	isFightOver = () =>
		this.fighter.victory ||
		this.opponent.victory ||
		this.fighter.currentState === FighterState.KO ||
		this.opponent.currentState === FighterState.KO;

	decide = (now) => {
		const s = this.perceive(now);
		const sp1Ready = this.isReady('special1', now);
		const sp2Ready = this.hasSpecial2 && this.isReady('special2', now);
		const jumpReady = this.isReady('jump', now);
		const comboReady = this.isReady('combo', now);
		const repeatPenalty = (name) => (this.lastSkill === name ? 0.2 : 1);

		// 1) TACTICAL REACTION: Incoming enemy projectile!
		if (s.incoming) {
			if (this.ability === 'juggernaut' && sp1Ready && s.incoming.distance > 65) {
				// TITAN counters enemy projectiles with piercing Plasma Cannon!
				return this.commit(
					'special1',
					this.special1(Control.HEAVY_PUNCH),
					now,
					random(1600, 2400)
				);
			}
			if (this.ability === 'ninja' && sp2Ready && s.incoming.distance > 55) {
				// KAZE teleports BEHIND the projectile shooter!
				return this.commit(
					'special2',
					this.special2(Control.MEDIUM_KICK),
					now,
					random(2000, 2900)
				);
			}
			if (
				this.ability === 'wrath' &&
				sp2Ready &&
				s.incoming.style === 'flame' &&
				s.distance < 175
			) {
				// ASHURA leaps over ground flames with Tiger Knee!
				return this.commit(
					'special2',
					this.special2(Control.HEAVY_KICK),
					now,
					random(1900, 2700)
				);
			}
			if (jumpReady) {
				// Mei double-jumps over projectiles; others leap forward
				return this.commit(
					'jump',
					this.jump(FORWARD, this.ability === 'acrobat'),
					now,
					random(1100, 1700)
				);
			}
		}

		// 2) TACTICAL REACTION: Anti-Air when opponent jumps in!
		if (s.oppAirborne && s.distance < 135) {
			if (this.ability === 'ninja' && sp1Ready) {
				// KAZE uses 3-Shuriken Heavy Fan (upward star hits jumpers!)
				return this.commit(
					'special1',
					this.special1(Control.HEAVY_PUNCH),
					now,
					random(1500, 2200)
				);
			}
			if (this.ability === 'juggernaut') {
				// TITAN swats jumpers with Super Armor Heavy Punch!
				return this.commit('heavy', this.press(Control.HEAVY_PUNCH), now, 500);
			}
			if (this.ability === 'wrath' && sp2Ready && s.distance > 60) {
				// ASHURA meets air approaches with Tiger Knee!
				return this.commit(
					'special2',
					this.special2(Control.MEDIUM_KICK),
					now,
					random(1900, 2700)
				);
			}
			if (this.ability === 'shoto' && sp2Ready && s.distance < 115) {
				// RYU & KEN classic Anti-Air SHORYUKEN (升龍拳)!
				return this.commit(
					'special2',
					this.special2(Control.HEAVY_KICK),
					now,
					random(1800, 2600)
				);
			}
			return this.commit('antiair', this.press(Control.HEAVY_KICK), now, 450);
		}

		// 3) TACTICAL REACTION: Whiff Punish opponent's heavy/special recovery!
		if (s.oppRecovering) {
			if (s.distance <= CLOSE_RANGE && comboReady) {
				const useSp2 = sp2Ready && chance(0.5);
				if (useSp2 || sp1Ready) {
					return this.commit(
						useSp2 ? 'special2' : 'special1',
						this.comboIntoSpecial(
							Control.LIGHT_PUNCH,
							useSp2,
							useSp2 ? Control.HEAVY_KICK : Control.MEDIUM_PUNCH
						),
						now,
						random(1800, 2600)
					);
				}
			}
			if (s.distance > CLOSE_RANGE && s.distance <= MID_RANGE && sp2Ready) {
				return this.commit(
					'special2',
					this.special2(Control.HEAVY_KICK),
					now,
					random(1900, 2700)
				);
			}
		}

		// 4) CLOSE RANGE (<= 76px): Combos, Armored Trades, Pokes, Corner Escape
		if (s.distance <= CLOSE_RANGE) {
			// Titan deliberately uses Super Armor when opponent swings at him!
			if (this.ability === 'juggernaut' && s.oppAttacking && chance(0.6)) {
				return this.commit(
					'armor-trade',
					this.press(pick(HEAVY_ATTACKS)),
					now,
					400
				);
			}

			// Corner escape: Kaze blinks out, Mei double-jumps out
			if (s.cornered && this.ability === 'ninja' && sp2Ready && chance(0.45)) {
				return this.commit(
					'special2',
					this.special2(Control.LIGHT_KICK),
					now,
					random(2000, 2800)
				);
			}

			const choice = pickWeighted([
				{
					name: 'combo',
					weight: (comboReady ? 34 : 0) * repeatPenalty('combo'),
					make: () =>
						this.commit(
							'combo',
							[
								...this.press(Control.LIGHT_PUNCH),
								...this.press(pick([Control.MEDIUM_KICK, Control.MEDIUM_PUNCH])),
							],
							now,
							random(800, 1400)
						),
				},
				{
					name: 'special1',
					weight: (sp1Ready ? 22 : 0) * repeatPenalty('special1'),
					make: () =>
						this.commit(
							'special1',
							this.comboIntoSpecial(
								Control.LIGHT_PUNCH,
								false,
								this.ability === 'ninja'
									? Control.MEDIUM_PUNCH
									: Control.LIGHT_PUNCH
							),
							now,
							random(1700, 2500)
						),
				},
				{
					name: 'special2',
					weight:
						(sp2Ready ? (this.ability === 'acrobat' ? 28 : 20) : 0) *
						repeatPenalty('special2'),
					make: () =>
						this.commit(
							'special2',
							this.special2(Control.LIGHT_KICK),
							now,
							random(2000, 2900)
						),
				},
				{
					name: 'heavy',
					weight:
						(this.ability === 'juggernaut' ? 32 : 20) * repeatPenalty('heavy'),
					make: () =>
						this.commit('heavy', this.press(pick(HEAVY_ATTACKS)), now, 0),
				},
				{
					name: 'poke',
					weight: 22 * repeatPenalty('poke'),
					make: () =>
						this.commit(
							'poke',
							this.press(pick([Control.LIGHT_KICK, Control.MEDIUM_PUNCH])),
							now,
							0
						),
				},
				{
					name: 'evade',
					weight: (s.oppAttacking ? 26 : 12) * repeatPenalty('evade'),
					make: () =>
						this.commit(
							'evade',
							chance(0.55)
								? this.walk(BACK, random(160, 290))
								: [this.hold([DOWN], random(180, 320))],
							now,
							0
						),
				},
			]);
			return choice.make();
		}

		// 5) MID RANGE (76..168px): Character-Specific Footsies & Mixups
		if (s.distance <= MID_RANGE) {
			const wrathBonus = this.fighter.isWrathActive?.() ? 14 : 0;
			const sp1Weight = sp1Ready
				? (this.ability === 'wrath' && s.oppCrouching ? 40 : 28) *
				  repeatPenalty('special1')
				: 0;
			const sp2Weight = sp2Ready
				? (this.ability === 'acrobat' || this.ability === 'ninja' ? 30 : 26) *
				  repeatPenalty('special2')
				: 0;

			const choice = pickWeighted([
				{
					name: 'special1',
					weight: sp1Weight,
					make: () => {
						// Choose strength purposefully: Heavy 3-fan for Kaze, Medium/Heavy for zoners
						const btn =
							this.ability === 'ninja'
								? pick([Control.MEDIUM_PUNCH, Control.HEAVY_PUNCH])
								: pick([Control.LIGHT_PUNCH, Control.MEDIUM_PUNCH, Control.HEAVY_PUNCH]);
						return this.commit(
							'special1',
							this.special1(btn),
							now,
							random(1500, 2300)
						);
					},
				},
				{
					name: 'special2',
					weight: sp2Weight + (sp2Ready ? wrathBonus : 0),
					make: () =>
						this.commit(
							'special2',
							this.special2(pick([Control.MEDIUM_KICK, Control.HEAVY_KICK])),
							now,
							random(1900, 2800)
						),
				},
				{
					name: 'advance',
					weight: (28 + wrathBonus) * repeatPenalty('advance'),
					make: () =>
						this.commit(
							'advance',
							this.walk(FORWARD, random(160, 320)),
							now,
							0
						),
				},
				{
					name: 'jump',
					weight:
						(jumpReady
							? this.ability === 'acrobat'
								? 28
								: this.ability === 'juggernaut'
								? 8
								: 18
							: 0) * repeatPenalty('jump'),
					make: () =>
						this.commit(
							'jump',
							this.jump(FORWARD),
							now,
							random(1200, 2000)
						),
				},
				{
					name: 'spacing',
					weight: 12 * repeatPenalty('spacing'),
					make: () =>
						this.commit('spacing', this.walk(BACK, random(140, 240)), now, 0),
				},
			]);
			return choice.make();
		}

		// 6) LONG RANGE (> 168px): Zoning, Teleport Ambush, or Smart Approach
		const choice = pickWeighted([
			{
				name: 'special1',
				weight: (sp1Ready ? 38 : 0) * repeatPenalty('special1'),
				make: () =>
					this.commit(
						'special1',
						this.special1(
							// Fast heavy projectile from long range (or light slow one to follow behind)
							chance(0.65) ? Control.HEAVY_PUNCH : Control.LIGHT_PUNCH
						),
						now,
						random(1400, 2200)
					),
			},
			{
				name: 'special2',
				weight:
					(sp2Ready
						? this.ability === 'ninja'
							? 36
							: this.ability === 'juggernaut' || this.ability === 'acrobat'
							? 22
							: 16
						: 0) * repeatPenalty('special2'),
				make: () =>
					this.commit(
						'special2',
						this.special2(Control.HEAVY_KICK),
						now,
						random(2100, 3000)
					),
			},
			{
				name: 'advance',
				weight: 30 * repeatPenalty('advance'),
				make: () =>
					this.commit(
						'advance',
						this.walk(FORWARD, random(240, 460)),
						now,
						0
					),
			},
			{
				name: 'jump',
				weight: (jumpReady ? 14 : 0) * repeatPenalty('jump'),
				make: () =>
					this.commit('jump', this.jump(FORWARD), now, random(1200, 1900)),
			},
		]);
		return choice.make();
	};

	// ------------------------------------------------------------------- input
	resolveKeys = (keys) => {
		const resolved = new Set();
		const facingRight = this.fighter.direction === FighterDirection.RIGHT;
		for (const key of keys) {
			if (key === FORWARD)
				resolved.add(facingRight ? Control.RIGHT : Control.LEFT);
			else if (key === BACK)
				resolved.add(facingRight ? Control.LEFT : Control.RIGHT);
			else resolved.add(key);
		}
		return resolved;
	};

	startNextStep = (now) => {
		this.currentStep = this.plan.shift();
		this.stepEndTime = now + this.currentStep.duration;
		if (this.plan.length === 0) {
			this.nextDecisionTime =
				this.stepEndTime + random(...this.reactionRange);
		}
	};

	update = (time) => {
		const now = time.previous;

		if (this.isFightOver()) {
			this.plan = [];
			this.currentStep = undefined;
			setVirtualControls(this.playerId, new Set());
			return;
		}

		if (HURT_STATES.has(this.fighter.currentState)) {
			this.plan = [];
			this.currentStep = undefined;
			this.nextDecisionTime = now + random(...this.reactionRange);
			setVirtualControls(this.playerId, new Set());
			return;
		}

		if (this.currentStep && now >= this.stepEndTime) {
			this.currentStep = undefined;
		}

		if (!this.currentStep && this.plan.length > 0) this.startNextStep(now);

		if (!this.currentStep && !this.isBusy() && now >= this.nextDecisionTime) {
			this.plan = this.decide(now);
			this.startNextStep(now);
		}

		setVirtualControls(
			this.playerId,
			this.currentStep ? this.resolveKeys(this.currentStep.keys) : new Set()
		);
	};
}
