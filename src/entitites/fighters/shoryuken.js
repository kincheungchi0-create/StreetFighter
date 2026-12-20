import { SpecialMovesControls } from '../../constants/controls.js';
import {
	FighterAttackStrength,
	FighterAttackType,
	FighterState,
	FrameDelay,
	HurtBox,
	PushBox,
} from '../../constants/fighter.js';
import { STAGE_FLOOR } from '../../constants/stage.js';
import { playVoice } from '../../engine/SoundHandler.js';

// Adds Shoryuken (升龍拳) as SPECIAL_2_* to Ryu (dragon aura) and Ken (flaming multi-hit).
export const attachShoryuken = (fighter, { voiceKey, flame = false }) => {
	// Reuse existing sprite frames with an active rising uppercut hitbox!
	const baseCrouch = fighter.frames.get('crouch-1')?.[0];
	const baseRise = fighter.frames.get('victory-3')?.[0] ?? fighter.frames.get('jump-up-1')?.[0];
	const baseFall = fighter.frames.get('jump-up-5')?.[0] ?? fighter.frames.get('jump-up-1')?.[0];

	fighter.frames.set('shoryu-start', [baseCrouch, PushBox.CROUCH, HurtBox.CROUCH]);
	fighter.frames.set('shoryu-rise', [
		baseRise,
		PushBox.JUMP,
		HurtBox.JUMP,
		[8, -104, 48, 62],
	]);
	fighter.frames.set('shoryu-fall', [baseFall, PushBox.JUMP, HurtBox.JUMP]);

	for (const [state, riseFrames] of [
		[FighterState.SPECIAL_2_LIGHT, 10],
		[FighterState.SPECIAL_2_MEDIUM, 13],
		[FighterState.SPECIAL_2_HEAVY, 16],
	]) {
		fighter.animations[state] = [
			['shoryu-start', 3],
			['shoryu-rise', riseFrames],
			['shoryu-rise', 8],
			['shoryu-fall', FrameDelay.FREEZE],
		];
	}

	// Supports BOTH classic DP motion (→ ↓ ↘ + Punch) AND easy QCF + Kick!
	const sequences = [
		[FighterState.SPECIAL_2_LIGHT, SpecialMovesControls.LIGHT_KICK, false],
		[FighterState.SPECIAL_2_MEDIUM, SpecialMovesControls.MEDIUM_KICK, false],
		[FighterState.SPECIAL_2_HEAVY, SpecialMovesControls.HEAVY_KICK, false],
		[FighterState.SPECIAL_2_LIGHT, SpecialMovesControls.LIGHT_PUNCH, true],
		[FighterState.SPECIAL_2_MEDIUM, SpecialMovesControls.MEDIUM_PUNCH, true],
		[FighterState.SPECIAL_2_HEAVY, SpecialMovesControls.HEAVY_PUNCH, true],
	];

	for (const [state, button, isDp] of sequences) {
		fighter.specialMoves.push({
			state,
			sequence: isDp
				? [
						SpecialMovesControls.FORWARD,
						SpecialMovesControls.DOWN,
						SpecialMovesControls.FORWARD_DOWN,
						button,
				  ]
				: [
						SpecialMovesControls.DOWN,
						SpecialMovesControls.FORWARD_DOWN,
						SpecialMovesControls.FORWARD,
						button,
				  ],
			cursor: 0,
		});
	}

	const validFrom = [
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

	fighter.shoryuMultiHitDone = false;

	const handleShoryukenInit = () => {
		fighter.resetVelocities();
		fighter.attackStruck = false;
		fighter.shoryuMultiHitDone = false;
		const strength = fighter.states[fighter.currentState].attackStrength;
		fighter.velocity.x =
			strength === FighterAttackStrength.HEAVY
				? 155
				: strength === FighterAttackStrength.MEDIUM
				? 130
				: 105;
		fighter.velocity.y =
			strength === FighterAttackStrength.HEAVY
				? -485
				: strength === FighterAttackStrength.MEDIUM
				? -435
				: -385;
		playVoice(`${voiceKey}_special2`, 0.95);
	};

	const handleShoryukenUpdate = (time) => {
		fighter.velocity.y += time.secondsPassed * fighter.gravity;

		// Ken's Flaming Shoryuken hits twice on the way up!
		if (flame && fighter.animationFrame === 2 && !fighter.shoryuMultiHitDone) {
			fighter.shoryuMultiHitDone = true;
			fighter.attackStruck = false;
		}

		if (fighter.velocity.y > 0) {
			fighter.velocity.x *= 0.92;
		}

		if (fighter.position.y >= STAGE_FLOOR && fighter.velocity.y > 0) {
			fighter.position.y = STAGE_FLOOR;
			fighter.resetVelocities();
			fighter.changeState(FighterState.JUMP_LAND, time);
		}
	};

	for (const [state, strength] of [
		[FighterState.SPECIAL_2_LIGHT, FighterAttackStrength.LIGHT],
		[FighterState.SPECIAL_2_MEDIUM, FighterAttackStrength.MEDIUM],
		[FighterState.SPECIAL_2_HEAVY, FighterAttackStrength.HEAVY],
	]) {
		fighter.states[state] = {
			attackType: FighterAttackType.PUNCH,
			attackStrength: strength,
			init: handleShoryukenInit,
			update: handleShoryukenUpdate,
			shadow: [1.3, 1, 8, 0],
			validFrom,
		};
	}

	fighter.states[FighterState.JUMP_LAND].validFrom = [
		...fighter.states[FighterState.JUMP_LAND].validFrom,
		FighterState.SPECIAL_2_LIGHT,
		FighterState.SPECIAL_2_MEDIUM,
		FighterState.SPECIAL_2_HEAVY,
	];

	fighter.states[FighterState.IDLE].validFrom = [
		...fighter.states[FighterState.IDLE].validFrom,
		FighterState.SPECIAL_2_LIGHT,
		FighterState.SPECIAL_2_MEDIUM,
		FighterState.SPECIAL_2_HEAVY,
	];

	// Draw rising flame / dragon energy aura around the uppercut fist!
	const baseDraw = fighter.draw;
	fighter.draw = (context, camera) => {
		baseDraw(context, camera);
		if (!fighter.currentState.startsWith('special2')) return;
		const sx = Math.floor(fighter.position.x - camera.position.x);
		const sy = Math.floor(fighter.position.y - camera.position.y);
		const t = performance.now() / 1000;
		const fistX = sx + fighter.direction * 14;
		const fistY = sy - 86;

		context.save();
		if (flame) {
			// Ken's blazing orange-gold Fire Shoryuken aura
			for (let i = 0; i < 5; i++) {
				const oy = i * 11;
				const r = Math.max(4, 15 - i * 2 + Math.sin(t * 40 + i) * 2);
				context.fillStyle = i % 2 === 0 ? 'rgba(255, 88, 0, 0.72)' : 'rgba(255, 224, 60, 0.78)';
				context.beginPath();
				context.arc(fistX + Math.sin(t * 25 + i) * 3, fistY + oy, r, 0, Math.PI * 2);
				context.fill();
			}
		} else {
			// Ryu's crisp blue-white Dragon Uppercut shockwave arc
			context.strokeStyle = 'rgba(90, 210, 255, 0.85)';
			context.lineWidth = 3;
			context.beginPath();
			context.arc(fistX, fistY + 12, 22, -Math.PI * 0.7, Math.PI * 0.4);
			context.stroke();
			context.fillStyle = 'rgba(220, 248, 255, 0.75)';
			context.beginPath();
			context.arc(fistX, fistY, 9, 0, Math.PI * 2);
			context.fill();
		}
		context.restore();
	};
};
