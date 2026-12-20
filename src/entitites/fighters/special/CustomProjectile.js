import {
	FighterAttackStrength,
	FighterAttackType,
	FighterHurtArea,
} from '../../../constants/fighter.js';
import { SCENE_WIDTH, STAGE_FLOOR } from '../../../constants/stage.js';
import { boxOverlap, getActualBoxDimensions } from '../../../utils/collisions.js';
import { Fireball } from './Fireball.js';

// Visual-only burst/smoke/spark effect entity (self-removes when expired).
export class VisualEffect {
	constructor(type, x, y, direction, duration, options, entityList) {
		this.type = type;
		this.x = x;
		this.y = y;
		this.direction = direction;
		this.duration = duration;
		this.options = options ?? {};
		this.entityList = entityList;
		this.age = 0;
	}

	update = (time) => {
		this.age += time.secondsPassed;
		if (this.age >= this.duration) {
			this.entityList.remove(this);
		}
	};

	draw = (context, camera) => {
		const progress = Math.min(1, this.age / this.duration);
		const alpha = 1 - progress;
		const sx = Math.floor(this.x - camera.position.x);
		const sy = Math.floor(this.y - camera.position.y);

		context.save();
		context.globalAlpha = alpha;

		if (this.type === 'smoke') {
			// Kaze ninja smoke bomb puff
			for (let i = 0; i < 6; i++) {
				const angle = (Math.PI * 2 * i) / 6 + progress * 1.4;
				const dist = 6 + progress * 22;
				const r = Math.max(2, (1 - progress * 0.6) * 11);
				context.fillStyle = i % 2 === 0 ? '#2b1e4a' : '#d82038';
				context.beginPath();
				context.arc(
					sx + Math.cos(angle) * dist,
					sy - 40 + Math.sin(angle) * dist,
					r,
					0,
					Math.PI * 2
				);
				context.fill();
			}
		} else if (this.type === 'afterimage') {
			// Fading silhouette ghost of a fighter frame
			const { image, frame, origin, tint = '#8a2be2' } = this.options;
			if (image && frame && origin) {
				const [fx, fy, fw, fh] = frame;
				const [ox, oy] = origin;
				context.globalAlpha = alpha * 0.45;
				context.scale(this.direction, 1);
				context.drawImage(
					image,
					fx,
					fy,
					fw,
					fh,
					Math.floor((this.x - camera.position.x) * this.direction) - ox,
					Math.floor(this.y - camera.position.y) - oy,
					fw,
					fh
				);
				context.setTransform(1, 0, 0, 1, 0, 0);
			}
		} else if (this.type === 'wind-ring') {
			// Mei double-jump jade air ring
			const rx = 12 + progress * 24;
			const ry = 4 + progress * 6;
			context.strokeStyle = '#3ef098';
			context.lineWidth = 2;
			context.beginPath();
			context.ellipse(sx, sy - 6, rx, ry, 0, 0, Math.PI * 2);
			context.stroke();
			context.strokeStyle = '#ffe066';
			context.lineWidth = 1;
			context.beginPath();
			context.ellipse(sx, sy - 6, rx * 0.7, ry * 0.7, 0, 0, Math.PI * 2);
			context.stroke();
		} else if (this.type === 'armor-spark') {
			// Titan Super Armor metallic deflect ring
			const r = 10 + progress * 24;
			context.strokeStyle = '#40f0ff';
			context.lineWidth = 3;
			context.beginPath();
			context.arc(sx, sy - 46, r, 0, Math.PI * 2);
			context.stroke();
			context.strokeStyle = '#ffffff';
			context.lineWidth = 1.5;
			for (let i = 0; i < 6; i++) {
				const a = (Math.PI * 2 * i) / 6 + progress;
				context.beginPath();
				context.moveTo(sx + Math.cos(a) * (r * 0.5), sy - 46 + Math.sin(a) * (r * 0.5));
				context.lineTo(sx + Math.cos(a) * (r + 8), sy - 46 + Math.sin(a) * (r + 8));
				context.stroke();
			}
		} else if (this.type === 'flame-burst') {
			// Ashura fiery burst
			for (let i = 0; i < 7; i++) {
				const a = (Math.PI * 2 * i) / 7;
				const dist = 4 + progress * 24;
				context.fillStyle = i % 2 === 0 ? '#ff6a00' : '#ffd530';
				context.beginPath();
				context.arc(
					sx + Math.cos(a) * dist,
					sy - 42 + Math.sin(a) * dist - progress * 14,
					Math.max(2, (1 - progress) * 9),
					0,
					Math.PI * 2
				);
				context.fill();
			}
		}

		context.restore();
	};
}

// Custom canvas-rendered projectiles for Kaze, Mei, Titan, and Ashura.
export class CustomProjectile {
	collided = false;
	collidedAge = 0;
	age = 0;

	constructor(fighter, strength, style, options, entityList) {
		this.fighter = fighter;
		this.strength = strength;
		this.style = style; // 'shuriken' | 'lotus' | 'plasma' | 'flame'
		this.direction = fighter.direction;
		this.entityList = entityList;

		const opts = options ?? {};
		this.speedX = opts.speedX ?? 240;
		this.speedY = opts.speedY ?? 0;
		this.piercesProjectiles = Boolean(opts.piercesProjectiles);
		this.radius = opts.radius ?? 14;

		this.position = {
			x: fighter.position.x + (opts.offsetX ?? 42) * this.direction,
			y:
				style === 'flame'
					? STAGE_FLOOR - 20
					: fighter.position.y + (opts.offsetY ?? -56),
		};
	}

	getHitBox = () => ({
		x: this.position.x - this.radius,
		y: this.position.y - this.radius,
		width: this.radius * 2,
		height: this.radius * 2,
	});

	handleCollidedInit = () => {
		this.collided = true;
		this.speedX *= 0.2;
		this.speedY = 0;
	};

	checkOpponentHit = (time) => {
		const hitBox = this.getHitBox();
		const opponent = this.fighter.opponent;
		for (const [hurtArea, dims] of Object.entries(opponent.boxes.hurt)) {
			const [x, y, width, height] = dims;
			if (width === 0 || height === 0) continue;
			const actual = getActualBoxDimensions(
				opponent.position,
				opponent.direction,
				{ x, y, width, height }
			);
			if (boxOverlap(hitBox, actual)) {
				this.handleCollidedInit();
				opponent.handleAttackHit(
					time,
					this.strength,
					hurtArea ?? FighterHurtArea.BODY,
					FighterAttackType.PUNCH,
					{ x: this.position.x, y: this.position.y }
				);
				return true;
			}
		}
		return false;
	};

	checkProjectileClash = (time) => {
		const hitBox = this.getHitBox();
		const others = this.entityList.entitiesList.filter(
			(e) =>
				e !== this &&
				(e instanceof CustomProjectile || e instanceof Fireball) &&
				e.fighter !== this.fighter &&
				!e.collided
		);

		for (const other of others) {
			let otherBox;
			if (other instanceof CustomProjectile) {
				otherBox = other.getHitBox();
			} else {
				const frame = other.frames?.get(other.animations?.[other.currentState]?.[other.animationFrame]?.[0]);
				if (!frame) continue;
				const [x, y, w, h] = frame[1];
				otherBox = getActualBoxDimensions(other.position, other.direction, {
					x,
					y,
					width: w,
					height: h,
				});
			}

			if (!boxOverlap(hitBox, otherBox)) continue;

			// Titan's Plasma Cannon destroys weaker enemy projectiles without stopping!
			if (this.piercesProjectiles && !other.piercesProjectiles) {
				other.handleCollidedInit?.(time, 0.1);
				this.entityList.add(
					VisualEffect,
					'armor-spark',
					other.position.x,
					other.position.y + 40,
					this.direction,
					0.25,
					{}
				);
				continue;
			}

			other.handleCollidedInit?.(time, 0.1);
			this.handleCollidedInit();
			return true;
		}
		return false;
	};

	update = (time, camera) => {
		this.age += time.secondsPassed;

		if (this.collided) {
			this.collidedAge += time.secondsPassed;
			this.position.x += this.speedX * this.direction * time.secondsPassed;
			if (this.collidedAge > 0.22) {
				this.entityList.remove(this);
			}
			return;
		}

		this.position.x += this.speedX * this.direction * time.secondsPassed;
		this.position.y += this.speedY * time.secondsPassed;

		if (
			this.position.x - camera.position.x > SCENE_WIDTH + 60 ||
			this.position.x - camera.position.x < -60 ||
			this.position.y > STAGE_FLOOR + 20 ||
			this.position.y < -40
		) {
			this.entityList.remove(this);
			return;
		}

		if (this.checkProjectileClash(time)) return;
		this.checkOpponentHit(time);
	};

	draw = (context, camera) => {
		const sx = Math.floor(this.position.x - camera.position.x);
		const sy = Math.floor(this.position.y - camera.position.y);

		context.save();
		if (this.collided) {
			const p = Math.min(1, this.collidedAge / 0.22);
			context.globalAlpha = 1 - p;
			context.fillStyle =
				this.style === 'plasma'
					? '#60f8ff'
					: this.style === 'lotus'
					? '#40f090'
					: this.style === 'flame'
					? '#ff8010'
					: '#ff3048';
			context.beginPath();
			context.arc(sx, sy, this.radius * (1 + p), 0, Math.PI * 2);
			context.fill();
			context.restore();
			return;
		}

		if (this.style === 'shuriken') {
			// Crimson motion streak
			context.strokeStyle = 'rgba(220, 30, 55, 0.75)';
			context.lineWidth = 3;
			context.beginPath();
			context.moveTo(sx, sy);
			context.lineTo(sx - this.direction * 18, sy);
			context.stroke();

			// Spinning 4-point ninja star
			context.translate(sx, sy);
			context.rotate(this.age * 24 * this.direction);
			context.fillStyle = '#d8e4f0';
			context.strokeStyle = '#141824';
			context.lineWidth = 1.5;
			context.beginPath();
			for (let i = 0; i < 8; i++) {
				const r = i % 2 === 0 ? 11 : 3.5;
				const a = (Math.PI * i) / 4;
				if (i === 0) context.moveTo(Math.cos(a) * r, Math.sin(a) * r);
				else context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
			}
			context.closePath();
			context.fill();
			context.stroke();
			context.fillStyle = '#d82038';
			context.beginPath();
			context.arc(0, 0, 2.5, 0, Math.PI * 2);
			context.fill();
		} else if (this.style === 'lotus') {
			// Glowing emerald-gold crescent chi wave
			context.translate(sx, sy);
			context.scale(this.direction, 1);
			context.fillStyle = 'rgba(40, 220, 120, 0.35)';
			context.beginPath();
			context.ellipse(-6, 0, 18, 15, 0, 0, Math.PI * 2);
			context.fill();

			context.fillStyle = '#38f08c';
			context.beginPath();
			context.arc(2, 0, 14, -Math.PI * 0.55, Math.PI * 0.55);
			context.arc(-5, 0, 11, Math.PI * 0.45, -Math.PI * 0.45, true);
			context.closePath();
			context.fill();

			context.strokeStyle = '#ffe055';
			context.lineWidth = 2;
			context.beginPath();
			context.arc(2, 0, 13, -Math.PI * 0.48, Math.PI * 0.48);
			context.stroke();
		} else if (this.style === 'plasma') {
			// Giant crackling cyan plasma orb
			const pulse = 1 + Math.sin(this.age * 35) * 0.12;
			const r = this.radius * pulse;
			context.fillStyle = 'rgba(0, 220, 255, 0.35)';
			context.beginPath();
			context.arc(sx, sy, r + 6, 0, Math.PI * 2);
			context.fill();

			context.fillStyle = '#20d8ff';
			context.beginPath();
			context.arc(sx, sy, r, 0, Math.PI * 2);
			context.fill();

			context.fillStyle = '#e8ffff';
			context.beginPath();
			context.arc(sx + this.direction * 3, sy, r * 0.55, 0, Math.PI * 2);
			context.fill();

			// Electric arcs
			context.strokeStyle = '#fff060';
			context.lineWidth = 1.5;
			for (let i = 0; i < 4; i++) {
				const a = this.age * 16 + (Math.PI * i) / 2;
				context.beginPath();
				context.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
				context.lineTo(sx + Math.cos(a + 0.4) * (r + 7), sy + Math.sin(a + 0.4) * (r + 7));
				context.stroke();
			}
		} else if (this.style === 'flame') {
			// Ground-rolling blazing inferno flame pillar
			const flicker = Math.sin(this.age * 42) * 5;
			const baseY = Math.floor(STAGE_FLOOR - camera.position.y);
			for (let i = 0; i < 3; i++) {
				const ox = -i * 11 * this.direction;
				const h = (38 - i * 8) + (i % 2 === 0 ? flicker : -flicker);
				const w = 13 - i * 2;
				context.fillStyle = '#e83800';
				context.beginPath();
				context.moveTo(sx + ox - w, baseY);
				context.quadraticCurveTo(sx + ox - w * 0.4, baseY - h * 0.7, sx + ox, baseY - h);
				context.quadraticCurveTo(sx + ox + w * 0.4, baseY - h * 0.7, sx + ox + w, baseY);
				context.closePath();
				context.fill();

				context.fillStyle = '#ffb820';
				context.beginPath();
				context.moveTo(sx + ox - w * 0.55, baseY);
				context.quadraticCurveTo(sx + ox, baseY - h * 0.72, sx + ox + w * 0.55, baseY);
				context.closePath();
				context.fill();
			}
		}

		context.restore();
	};
}
