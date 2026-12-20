import * as control from '../../engine/InputHandler.js';
import { SpecialMovesControls } from '../../constants/controls.js';
import {
	FighterAttackStrength,
	FighterAttackType,
	FighterId,
	FighterState,
	FighterStruckDelay,
	FrameDelay,
	HurtBox,
	PushBox,
} from '../../constants/fighter.js';
import { HEALTH_MAX_HIT_POINTS } from '../../constants/battle.js';
import { soundHadoukenId } from '../../constants/sounds.js';
import {
	SCENE_WIDTH,
	STAGE_FLOOR,
	STAGE_PADDING,
	STAGE_WIDTH,
} from '../../constants/stage.js';
import { playSound, playVoice } from '../../engine/SoundHandler.js';
import { gameState } from '../../states/gameState.js';
import { Fighter } from './Fighter.js';
import { CustomProjectile, VisualEffect } from './special/CustomProjectile.js';

const SUPER_ARMOR_STATES = new Set([
	FighterState.HEAVY_PUNCH,
	FighterState.HEAVY_KICK,
	FighterState.SPECIAL_2_LIGHT,
	FighterState.SPECIAL_2_MEDIUM,
	FighterState.SPECIAL_2_HEAVY,
]);

// Builds a completely unique Fighter subclass from a Nano Banana 12-pose
// sprite sheet plus bespoke stats, passive ability, and two signature specials.
export const createCustomFighterClass = ({
	voiceKey,
	imageId,
	sprites,
	ability, // 'ninja' | 'acrobat' | 'juggernaut' | 'wrath'
	stats = {},
}) => {
	const {
		walkForward = 180,
		walkBackward = -120,
		jumpForward = 168,
		jumpBackward = -180,
		jump = -420,
		gravity = 1000,
	} = stats;

	const makeFrame = (name, pushBox, hurtBox, hitBox) => {
		const [rect, origin] = sprites[name];
		return hitBox
			? [[rect, origin], pushBox, hurtBox, hitBox]
			: [[rect, origin], pushBox, hurtBox];
	};

	const reach = (name) => {
		const [[, , w], [ox]] = sprites[name];
		return Math.max(42, w - ox);
	};

	const punchHit = [10, -82, Math.min(62, Math.floor(reach('punch') * 0.95)), 22];
	const kickHit = [10, -74, Math.min(66, Math.floor(reach('kick') * 0.95)), 26];
	const heavyHit = [8, -80, Math.min(72, Math.floor(reach('heavy') * 0.96)), 34];
	const rushHit = [6, -78, Math.min(68, Math.floor(reach('heavy') * 0.95)), 46];

	return class CustomFighter extends Fighter {
		image = document.getElementById(imageId);
		soundHadouken = document.getElementById(soundHadoukenId[FighterId.RYU]);
		ability = ability;
		specialFired = 0;
		blinkDone = false;
		airJumpUsed = false;
		jumpReleasedInAir = false;
		trailTimer = 0;
		lastCamera = undefined;

		frames = new Map([
			['idle', makeFrame('idle', PushBox.IDLE, HurtBox.IDLE)],
			['walk1', makeFrame('walk1', PushBox.IDLE, HurtBox.FORWARD)],
			['walk2', makeFrame('walk2', PushBox.IDLE, HurtBox.FORWARD)],
			['crouch', makeFrame('crouch', PushBox.CROUCH, HurtBox.CROUCH)],
			['jump', makeFrame('jump', PushBox.JUMP, HurtBox.JUMP)],
			['punch-windup', makeFrame('idle', PushBox.IDLE, HurtBox.IDLE)],
			['punch-active', makeFrame('punch', PushBox.IDLE, HurtBox.PUNCH, punchHit)],
			['punch-recover', makeFrame('punch', PushBox.IDLE, HurtBox.IDLE)],
			['kick-active', makeFrame('kick', PushBox.IDLE, HurtBox.FORWARD, kickHit)],
			['kick-recover', makeFrame('kick', PushBox.IDLE, HurtBox.IDLE)],
			['heavy-active', makeFrame('heavy', PushBox.IDLE, HurtBox.PUNCH, heavyHit)],
			['heavy-recover', makeFrame('heavy', PushBox.IDLE, HurtBox.IDLE)],
			['special-charge', makeFrame('crouch', PushBox.IDLE, HurtBox.IDLE)],
			['special-release', makeFrame('special', PushBox.IDLE, HurtBox.PUNCH)],
			['rush-windup', makeFrame('crouch', PushBox.IDLE, HurtBox.IDLE)],
			['rush-active', makeFrame('heavy', PushBox.IDLE, HurtBox.FORWARD, rushHit)],
			['rush-kick', makeFrame('kick', PushBox.IDLE, HurtBox.FORWARD, rushHit)],
			['rush-recover', makeFrame('idle', PushBox.IDLE, HurtBox.IDLE)],
			['hurt', makeFrame('hurt', PushBox.IDLE, HurtBox.BACKWARD)],
			['ko', makeFrame('ko', PushBox.CROUCH, HurtBox.INVINCLIBLE)],
			['victory', makeFrame('victory', PushBox.IDLE, HurtBox.INVINCLIBLE)],
		]);

		animations = {
			[FighterState.IDLE]: [
				['idle', 12],
				['idle', 12],
			],
			[FighterState.WALK_FORWARD]: [
				['walk1', 7],
				['idle', 5],
				['walk2', 7],
				['idle', 5],
			],
			[FighterState.WALK_BACKWARD]: [
				['walk2', 8],
				['idle', 5],
				['walk1', 8],
				['idle', 5],
			],
			[FighterState.JUMP_START]: [
				['crouch', 3],
				['crouch', FrameDelay.TRANSITION],
			],
			[FighterState.JUMP_UP]: [['jump', FrameDelay.FREEZE]],
			[FighterState.JUMP_FORWARD]: [['jump', FrameDelay.FREEZE]],
			[FighterState.JUMP_BACKWARD]: [['jump', FrameDelay.FREEZE]],
			[FighterState.JUMP_LAND]: [
				['crouch', 3],
				['crouch', 4],
				['crouch', FrameDelay.TRANSITION],
			],
			[FighterState.CROUCH_DOWN]: [
				['crouch', 2],
				['crouch', 2],
				['crouch', FrameDelay.TRANSITION],
			],
			[FighterState.CROUCH]: [['crouch', FrameDelay.FREEZE]],
			[FighterState.CROUCH_UP]: [
				['crouch', 2],
				['crouch', 2],
				['crouch', FrameDelay.TRANSITION],
			],
			[FighterState.IDLE_TURN]: [
				['idle', 3],
				['idle', FrameDelay.TRANSITION],
			],
			[FighterState.CROUCH_TURN]: [
				['crouch', 3],
				['crouch', FrameDelay.TRANSITION],
			],
			[FighterState.LIGHT_PUNCH]: [
				['punch-windup', 3],
				['punch-active', 5],
				['punch-recover', 4],
				['punch-recover', FrameDelay.TRANSITION],
			],
			[FighterState.MEDIUM_PUNCH]: [
				['punch-windup', 4],
				['punch-active', 7],
				['punch-recover', 6],
				['punch-recover', FrameDelay.TRANSITION],
			],
			[FighterState.HEAVY_PUNCH]: [
				['punch-windup', 5],
				['heavy-active', 9],
				['heavy-recover', 9],
				['heavy-recover', FrameDelay.TRANSITION],
			],
			[FighterState.LIGHT_KICK]: [
				['punch-windup', 3],
				['kick-active', 5],
				['kick-recover', 5],
				['kick-recover', FrameDelay.TRANSITION],
			],
			[FighterState.MEDIUM_KICK]: [
				['punch-windup', 4],
				['kick-active', 8],
				['kick-recover', 7],
				['kick-recover', FrameDelay.TRANSITION],
			],
			[FighterState.HEAVY_KICK]: [
				['punch-windup', 6],
				['heavy-active', 10],
				['heavy-recover', 10],
				['heavy-recover', FrameDelay.TRANSITION],
			],
			[FighterState.HURT_HEAD_LIGHT]: [
				['hurt', FighterStruckDelay],
				['hurt', 9],
				['hurt', FrameDelay.TRANSITION],
			],
			[FighterState.HURT_HEAD_MEDIUM]: [
				['hurt', FighterStruckDelay],
				['hurt', 13],
				['hurt', FrameDelay.TRANSITION],
			],
			[FighterState.HURT_HEAD_HEAVY]: [
				['hurt', FighterStruckDelay],
				['hurt', 18],
				['hurt', FrameDelay.TRANSITION],
			],
			[FighterState.HURT_BODY_LIGHT]: [
				['hurt', FighterStruckDelay],
				['hurt', 9],
				['hurt', FrameDelay.TRANSITION],
			],
			[FighterState.HURT_BODY_MEDIUM]: [
				['hurt', FighterStruckDelay],
				['hurt', 13],
				['hurt', FrameDelay.TRANSITION],
			],
			[FighterState.HURT_BODY_HEAVY]: [
				['hurt', FighterStruckDelay],
				['hurt', 18],
				['hurt', FrameDelay.TRANSITION],
			],
			// SPECIAL 1: Signature Projectile / Energy Attack (QCF + Punch)
			[FighterState.SPECIAL_1_LIGHT]: [
				['special-charge', 3],
				['special-charge', 5],
				['special-release', 6],
				['special-release', 24],
				['special-release', FrameDelay.TRANSITION],
			],
			[FighterState.SPECIAL_1_MEDIUM]: [
				['special-charge', 4],
				['special-charge', 6],
				['special-release', 7],
				['special-release', 28],
				['special-release', FrameDelay.TRANSITION],
			],
			[FighterState.SPECIAL_1_HEAVY]: [
				['special-charge', 5],
				['special-charge', 7],
				['special-release', 8],
				['special-release', 34],
				['special-release', FrameDelay.TRANSITION],
			],
			// SPECIAL 2: Signature Movement / Rush / Teleport Special (QCF + Kick)
			[FighterState.SPECIAL_2_LIGHT]: [
				['rush-windup', 5],
				['rush-active', 6],
				['rush-kick', 6],
				['rush-active', 6],
				['rush-recover', 8],
				['rush-recover', FrameDelay.TRANSITION],
			],
			[FighterState.SPECIAL_2_MEDIUM]: [
				['rush-windup', 5],
				['rush-active', 7],
				['rush-kick', 7],
				['rush-active', 7],
				['rush-recover', 9],
				['rush-recover', FrameDelay.TRANSITION],
			],
			[FighterState.SPECIAL_2_HEAVY]: [
				['rush-windup', 6],
				['rush-active', 8],
				['rush-kick', 8],
				['rush-active', 8],
				['rush-recover', 10],
				['rush-recover', FrameDelay.TRANSITION],
			],
			[FighterState.VICTORY]: [
				['idle', 30],
				['victory', FrameDelay.FREEZE],
			],
			[FighterState.KO]: [
				['hurt', 9],
				['hurt', 12],
				['ko', FrameDelay.FREEZE],
				['ko', 12],
				['ko', 15],
				['ko', FrameDelay.FREEZE],
			],
		};

		initialVelocity = {
			x: {
				[FighterState.WALK_FORWARD]: walkForward,
				[FighterState.WALK_BACKWARD]: walkBackward,
				[FighterState.JUMP_FORWARD]: jumpForward,
				[FighterState.JUMP_BACKWARD]: jumpBackward,
				[FighterState.JUMP_UP]: 0,
			},
			jump,
		};

		specialMoves = [
			{
				state: FighterState.SPECIAL_1_LIGHT,
				sequence: [
					SpecialMovesControls.DOWN,
					SpecialMovesControls.FORWARD_DOWN,
					SpecialMovesControls.FORWARD,
					SpecialMovesControls.LIGHT_PUNCH,
				],
				cursor: 0,
			},
			{
				state: FighterState.SPECIAL_1_MEDIUM,
				sequence: [
					SpecialMovesControls.DOWN,
					SpecialMovesControls.FORWARD_DOWN,
					SpecialMovesControls.FORWARD,
					SpecialMovesControls.MEDIUM_PUNCH,
				],
				cursor: 0,
			},
			{
				state: FighterState.SPECIAL_1_HEAVY,
				sequence: [
					SpecialMovesControls.DOWN,
					SpecialMovesControls.FORWARD_DOWN,
					SpecialMovesControls.FORWARD,
					SpecialMovesControls.HEAVY_PUNCH,
				],
				cursor: 0,
			},
			{
				state: FighterState.SPECIAL_2_LIGHT,
				sequence: [
					SpecialMovesControls.DOWN,
					SpecialMovesControls.FORWARD_DOWN,
					SpecialMovesControls.FORWARD,
					SpecialMovesControls.LIGHT_KICK,
				],
				cursor: 0,
			},
			{
				state: FighterState.SPECIAL_2_MEDIUM,
				sequence: [
					SpecialMovesControls.DOWN,
					SpecialMovesControls.FORWARD_DOWN,
					SpecialMovesControls.FORWARD,
					SpecialMovesControls.MEDIUM_KICK,
				],
				cursor: 0,
			},
			{
				state: FighterState.SPECIAL_2_HEAVY,
				sequence: [
					SpecialMovesControls.DOWN,
					SpecialMovesControls.FORWARD_DOWN,
					SpecialMovesControls.FORWARD,
					SpecialMovesControls.HEAVY_KICK,
				],
				cursor: 0,
			},
		];

		gravity = gravity;

		constructor(playerId, onAttackHit, entityList) {
			super(playerId, onAttackHit, entityList);

			const specialValidFrom = [
				FighterState.IDLE,
				FighterState.IDLE_TURN,
				FighterState.WALK_FORWARD,
				FighterState.WALK_BACKWARD,
				FighterState.CROUCH_UP,
				FighterState.CROUCH_DOWN,
				FighterState.CROUCH,
				FighterState.CROUCH_TURN,
				FighterState.LIGHT_PUNCH,
				FighterState.MEDIUM_PUNCH,
				FighterState.HEAVY_PUNCH,
				FighterState.LIGHT_KICK,
				FighterState.MEDIUM_KICK,
				FighterState.HEAVY_KICK,
			];

			for (const [state, strength] of [
				[FighterState.SPECIAL_1_LIGHT, FighterAttackStrength.LIGHT],
				[FighterState.SPECIAL_1_MEDIUM, FighterAttackStrength.MEDIUM],
				[FighterState.SPECIAL_1_HEAVY, FighterAttackStrength.HEAVY],
			]) {
				this.states[state] = {
					attackStrength: strength,
					init: this.handleSpecial1Init,
					update: this.handleSpecial1,
					shadow: [1.5, 1, 18, 0],
					validFrom: specialValidFrom,
				};
			}

			for (const [state, strength] of [
				[FighterState.SPECIAL_2_LIGHT, FighterAttackStrength.LIGHT],
				[FighterState.SPECIAL_2_MEDIUM, FighterAttackStrength.MEDIUM],
				[FighterState.SPECIAL_2_HEAVY, FighterAttackStrength.HEAVY],
			]) {
				this.states[state] = {
					attackType: FighterAttackType.KICK,
					attackStrength: strength,
					init: this.handleSpecial2Init,
					update: this.handleSpecial2,
					shadow: [1.5, 1, 12, 0],
					validFrom: specialValidFrom,
				};
			}

			this.states[FighterState.IDLE].validFrom = [
				...this.states[FighterState.IDLE].validFrom,
				FighterState.SPECIAL_1_LIGHT,
				FighterState.SPECIAL_1_MEDIUM,
				FighterState.SPECIAL_1_HEAVY,
				FighterState.SPECIAL_2_LIGHT,
				FighterState.SPECIAL_2_MEDIUM,
				FighterState.SPECIAL_2_HEAVY,
			];

			// Hook Mei's double-jump into jump states
			const baseJumpInit = this.handleJumpInit;
			this.handleJumpInit = () => {
				baseJumpInit();
				this.airJumpUsed = false;
				this.jumpReleasedInAir = false;
			};

			const baseJump = this.handleJump;
			this.handleJump = (time) => {
				if (this.ability === 'acrobat' && !this.airJumpUsed) {
					const upHeld = control.isUp(this.playerId);
					if (!upHeld) {
						this.jumpReleasedInAir = true;
					} else if (this.jumpReleasedInAir && this.position.y < STAGE_FLOOR - 14) {
						// MEI PASSIVE: Acrobatic Mid-Air Double Jump!
						this.airJumpUsed = true;
						this.velocity.y = this.initialVelocity.jump * 0.88;
						if (control.isForward(this.playerId, this.direction)) {
							this.velocity.x = this.initialVelocity.x[FighterState.JUMP_FORWARD];
						} else if (control.isBackward(this.playerId, this.direction)) {
							this.velocity.x = this.initialVelocity.x[FighterState.JUMP_BACKWARD];
						}
						playSound(this.soundAttacks[FighterAttackStrength.LIGHT]);
						this.entityList.add(
							VisualEffect,
							'wind-ring',
							this.position.x,
							this.position.y,
							this.direction,
							0.32,
							{}
						);
					}
				}
				baseJump(time);
			};

			for (const jumpState of [
				FighterState.JUMP_UP,
				FighterState.JUMP_FORWARD,
				FighterState.JUMP_BACKWARD,
			]) {
				this.states[jumpState].init = this.handleJumpInit;
				this.states[jumpState].update = this.handleJump;
			}

			// Hook Titan's Super Armor into incoming hit handling
			const baseHandleAttackHit = this.handleAttackHit;
			this.handleAttackHit = (
				time,
				attackStrength,
				hurtArea,
				attackType,
				hitPosition
			) => {
				if (
					this.ability === 'juggernaut' &&
					SUPER_ARMOR_STATES.has(this.currentState) &&
					attackStrength !== FighterAttackStrength.HEAVY
				) {
					// TITAN PASSIVE: Titanium Super Armor absorbs light/medium hits without flinching!
					playSound(this.soundHits[FighterAttackStrength.LIGHT][attackType]);
					this.opponent.attackStruck = true;
					this.onAttackHit(
						time,
						this.opponent.playerId,
						this.playerId,
						hitPosition,
						FighterAttackStrength.LIGHT
					);
					this.entityList.add(
						VisualEffect,
						'armor-spark',
						this.position.x,
						this.position.y,
						this.direction,
						0.28,
						{}
					);
					return;
				}
				baseHandleAttackHit(time, attackStrength, hurtArea, attackType, hitPosition);
			};

			// Wrap update & draw to drive passive FX (afterimages, flame aura, rocket jet, cyclone)
			const baseUpdate = this.update;
			this.update = (time, camera) => {
				this.lastCamera = camera;
				this.updatePassiveEffects(time);
				baseUpdate(time, camera);
			};

			const baseDraw = this.draw;
			this.draw = (context, camera) => {
				this.drawAuraBehind(context, camera);
				baseDraw(context, camera);
				this.drawEffectsInFront(context, camera);
			};
		}

		// --------------------------------------------------------- passive hooks
		isWrathActive = () =>
			this.ability === 'wrath' &&
			(gameState.fighters[this.playerId]?.hitPoints ?? HEALTH_MAX_HIT_POINTS) <=
				HEALTH_MAX_HIT_POINTS * 0.5 &&
			this.currentState !== FighterState.KO;

		getDamageMultiplier = () => (this.isWrathActive() ? 1.3 : 1);

		getDefenseMultiplier = () => (this.ability === 'juggernaut' ? 0.8 : 1);

		spawnAfterimage = (tint) => {
			const frameKey = this.animations[this.currentState]?.[this.animationFrame]?.[0];
			const entry = frameKey ? this.frames.get(frameKey) : undefined;
			if (!entry) return;
			const [[frame, origin]] = entry;
			this.entityList.add(
				VisualEffect,
				'afterimage',
				this.position.x,
				this.position.y,
				this.direction,
				0.22,
				{ image: this.image, frame, origin, tint }
			);
		};

		updatePassiveEffects = (time) => {
			if (this.ability === 'ninja') {
				const fast =
					this.currentState === FighterState.JUMP_FORWARD ||
					this.currentState === FighterState.JUMP_BACKWARD ||
					this.currentState.startsWith('special2');
				if (fast && time.previous >= this.trailTimer) {
					this.trailTimer = time.previous + 65;
					this.spawnAfterimage('#a81838');
				}
			}
		};

		drawAuraBehind = (context, camera) => {
			const sx = Math.floor(this.position.x - camera.position.x);
			const sy = Math.floor(this.position.y - camera.position.y);
			const t = performance.now() / 1000;

			// ASHURA PASSIVE: Asura Wrath flickering flame aura when <= 50% HP
			if (this.isWrathActive()) {
				context.save();
				for (let i = 0; i < 6; i++) {
					const ox = Math.sin(t * 14 + i * 1.1) * 18;
					const oy = ((t * 60 + i * 17) % 68);
					const r = 6 + Math.sin(t * 20 + i) * 3;
					context.globalAlpha = 0.55 * (1 - oy / 72);
					context.fillStyle = i % 2 === 0 ? '#ff6a00' : '#ffe040';
					context.beginPath();
					context.arc(sx + ox, sy - 10 - oy, Math.max(2, r), 0, Math.PI * 2);
					context.fill();
				}
				context.restore();
			}

			// TITAN SUPER ARMOR glow during armored attacks
			if (this.ability === 'juggernaut' && SUPER_ARMOR_STATES.has(this.currentState)) {
				context.save();
				context.strokeStyle = 'rgba(64, 240, 255, 0.75)';
				context.lineWidth = 2;
				context.beginPath();
				context.ellipse(sx, sy - 46, 30, 44, 0, 0, Math.PI * 2);
				context.stroke();
				context.restore();
			}
		};

		drawEffectsInFront = (context, camera) => {
			const sx = Math.floor(this.position.x - camera.position.x);
			const sy = Math.floor(this.position.y - camera.position.y);
			const t = performance.now() / 1000;

			if (!this.currentState.startsWith('special2')) return;

			context.save();
			if (this.ability === 'acrobat') {
				// MEI: Jade Cyclone spinning emerald-gold wind rings
				for (let i = 0; i < 3; i++) {
					const y = sy - 22 - i * 22 + Math.sin(t * 28 + i) * 4;
					const rx = 24 + (i === 1 ? 8 : 0);
					context.strokeStyle = i % 2 === 0 ? '#38f090' : '#ffe055';
					context.lineWidth = 2;
					context.beginPath();
					context.ellipse(sx, y, rx, 6, 0, 0, Math.PI * 2);
					context.stroke();
				}
			} else if (this.ability === 'juggernaut') {
				// TITAN: Rocket Bulldozer jet booster flames behind his back
				const tailX = sx - this.direction * 24;
				const flameLen = 20 + Math.sin(t * 50) * 8;
				context.fillStyle = '#20d8ff';
				context.beginPath();
				context.moveTo(tailX, sy - 54);
				context.lineTo(tailX - this.direction * flameLen, sy - 44);
				context.lineTo(tailX, sy - 34);
				context.closePath();
				context.fill();
				context.fillStyle = '#ffffff';
				context.beginPath();
				context.moveTo(tailX, sy - 49);
				context.lineTo(tailX - this.direction * (flameLen * 0.55), sy - 44);
				context.lineTo(tailX, sy - 39);
				context.closePath();
				context.fill();
			} else if (this.ability === 'wrath') {
				// ASHURA: Tiger Knee Rush blazing knee aura
				const kneeX = sx + this.direction * 18;
				const kneeY = sy - 44;
				context.fillStyle = 'rgba(255, 110, 0, 0.75)';
				context.beginPath();
				context.arc(kneeX, kneeY, 14 + Math.sin(t * 45) * 3, 0, Math.PI * 2);
				context.fill();
				context.fillStyle = '#ffe860';
				context.beginPath();
				context.arc(kneeX + this.direction * 3, kneeY, 7, 0, Math.PI * 2);
				context.fill();
			}
			context.restore();
		};

		// ----------------------------------------------------- SPECIAL 1 (QCF + P)
		handleSpecial1Init = () => {
			this.resetVelocities();
			this.specialFired = 0;
			if (voiceKey) playVoice(`${voiceKey}_special1`, 0.95);
			else playSound(this.soundHadouken);
		};

		handleSpecial1 = (time) => {
			const strength = this.states[this.currentState].attackStrength;

			if (this.ability === 'ninja') {
				// KAZE: Shuriken Barrage (Light: 1 fast, Medium: 2 rapid, Heavy: 3-star spread!)
				if (this.animationFrame === 2 && this.specialFired === 0) {
					this.specialFired = 1;
					if (strength === FighterAttackStrength.HEAVY) {
						for (const vy of [-65, 0, 65]) {
							this.entityList.add(
								CustomProjectile,
								this,
								FighterAttackStrength.LIGHT,
								'shuriken',
								{ speedX: 320, speedY: vy, radius: 11, offsetY: -58 }
							);
						}
					} else {
						this.entityList.add(
							CustomProjectile,
							this,
							strength,
							'shuriken',
							{ speedX: 340, radius: 11, offsetY: -58 }
						);
					}
				} else if (
					strength === FighterAttackStrength.MEDIUM &&
					this.animationFrame === 3 &&
					this.specialFired === 1
				) {
					this.specialFired = 2;
					this.entityList.add(
						CustomProjectile,
						this,
						FighterAttackStrength.LIGHT,
						'shuriken',
						{ speedX: 360, radius: 11, offsetY: -52 }
					);
				}
			} else if (this.animationFrame === 2 && this.specialFired === 0) {
				this.specialFired = 1;
				if (this.ability === 'acrobat') {
					// MEI: Lotus Chi Pulse
					const speed =
						strength === FighterAttackStrength.HEAVY
							? 320
							: strength === FighterAttackStrength.MEDIUM
							? 280
							: 240;
					this.entityList.add(CustomProjectile, this, strength, 'lotus', {
						speedX: speed,
						radius: 14,
						offsetY: -54,
					});
				} else if (this.ability === 'juggernaut') {
					// TITAN: Plasma Cannon (giant electric orb that destroys enemy projectiles!)
					const speed =
						strength === FighterAttackStrength.HEAVY
							? 290
							: strength === FighterAttackStrength.MEDIUM
							? 250
							: 210;
					this.entityList.add(CustomProjectile, this, strength, 'plasma', {
						speedX: speed,
						radius: 18,
						offsetX: 48,
						offsetY: -58,
						piercesProjectiles: true,
					});
				} else if (this.ability === 'wrath') {
					// ASHURA: Inferno Wave (ground-hugging rolling flame pillar!)
					const speed =
						strength === FighterAttackStrength.HEAVY
							? 310
							: strength === FighterAttackStrength.MEDIUM
							? 265
							: 225;
					this.entityList.add(CustomProjectile, this, strength, 'flame', {
						speedX: speed,
						radius: 17,
						offsetX: 40,
					});
					this.entityList.add(
						VisualEffect,
						'flame-burst',
						this.position.x + 24 * this.direction,
						this.position.y,
						this.direction,
						0.3,
						{}
					);
				}
			}

			if (!this.isAnimationCompleted()) return;
			this.changeState(FighterState.IDLE, time);
		};

		// ----------------------------------------------------- SPECIAL 2 (QCF + K)
		handleSpecial2Init = () => {
			this.resetVelocities();
			this.attackStruck = false;
			this.blinkDone = false;
			this.specialFired = 0;

			const strength = this.states[this.currentState].attackStrength;
			playSound(this.soundAttacks[strength]);
			if (voiceKey) playVoice(`${voiceKey}_special2`, 0.95);

			if (this.ability === 'acrobat') {
				// MEI: Jade Cyclone Kick forward rush
				this.velocity.x =
					strength === FighterAttackStrength.HEAVY
						? 340
						: strength === FighterAttackStrength.MEDIUM
						? 295
						: 255;
			} else if (this.ability === 'juggernaut') {
				// TITAN: Rocket Bulldozer armored charge
				this.velocity.x =
					strength === FighterAttackStrength.HEAVY
						? 355
						: strength === FighterAttackStrength.MEDIUM
						? 310
						: 270;
			} else if (this.ability === 'wrath') {
				// ASHURA: Tiger Knee Rush flaming leap
				this.velocity.x =
					strength === FighterAttackStrength.HEAVY
						? 330
						: strength === FighterAttackStrength.MEDIUM
						? 285
						: 245;
				this.velocity.y = -255;
				this.entityList.add(
					VisualEffect,
					'flame-burst',
					this.position.x,
					this.position.y,
					this.direction,
					0.32,
					{}
				);
			}
		};

		handleSpecial2 = (time) => {
			if (this.ability === 'ninja') {
				// KAZE: Shadow Blink — vanish in smoke and teleport BEHIND the opponent!
				if (this.animationFrame === 1 && !this.blinkDone) {
					this.blinkDone = true;
					this.spawnAfterimage('#d82038');
					this.entityList.add(
						VisualEffect,
						'smoke',
						this.position.x,
						this.position.y,
						this.direction,
						0.35,
						{}
					);

					// Place Kaze behind opponent (or in front if opponent is pinned against wall)
					const camLeft = (this.lastCamera?.position.x ?? STAGE_PADDING) + 44;
					const camRight = camLeft + SCENE_WIDTH - 88;
					const minX = Math.max(STAGE_PADDING + 44, camLeft);
					const maxX = Math.min(STAGE_PADDING + STAGE_WIDTH - 44, camRight);

					let targetX = this.opponent.position.x - this.opponent.direction * 58;
					if (targetX < minX || targetX > maxX) {
						targetX = this.opponent.position.x + this.opponent.direction * 58;
					}
					this.position.x = Math.max(minX, Math.min(maxX, targetX));
					this.direction = this.getDirection();
					this.attackStruck = false;

					this.entityList.add(
						VisualEffect,
						'smoke',
						this.position.x,
						this.position.y,
						this.direction,
						0.35,
						{}
					);
				}
			} else if (this.ability === 'acrobat') {
				// MEI: Multi-hit cyclone — allow re-hitting on frame transitions 1, 2, 3
				if (
					this.animationFrame >= 1 &&
					this.animationFrame <= 3 &&
					this.specialFired !== this.animationFrame
				) {
					this.specialFired = this.animationFrame;
					this.attackStruck = false;
				}
				if (this.animationFrame >= 4) {
					this.velocity.x *= 0.7;
				}
			} else if (this.ability === 'juggernaut') {
				if (this.animationFrame >= 4) {
					this.velocity.x *= 0.65;
				}
			} else if (this.ability === 'wrath') {
				// ASHURA: Flying knee gravity arc
				this.velocity.y += time.secondsPassed * this.gravity;
				if (this.position.y >= STAGE_FLOOR) {
					this.position.y = STAGE_FLOOR;
					this.velocity.y = 0;
					this.velocity.x *= 0.5;
				}
			}

			if (!this.isAnimationCompleted()) return;
			this.position.y = STAGE_FLOOR;
			this.resetVelocities();
			this.changeState(FighterState.IDLE, time);
		};
	};
};
