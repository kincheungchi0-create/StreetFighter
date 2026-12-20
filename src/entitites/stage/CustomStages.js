import {
	SCENE_WIDTH,
	STAGE_FLOOR,
	STAGE_MID_POINT,
	STAGE_PADDING,
	STAGE_WIDTH,
} from '../../constants/stage.js';
import { playSound } from '../../engine/SoundHandler.js';
import { KenStage } from './KenStage.js';

const SCENE_HEIGHT = 224;
const FLOOR_Y = 176;

// Deterministic PRNG so stage layouts stay crisp and reproducible.
const mulberry32 = (seed) => {
	let a = seed >>> 0;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

// Perspective-skewed arcade floor shared by all custom stages.
const drawPerspectiveFloor = (
	context,
	camera,
	{ topColor, bottomColor, lineColor, accentColor, tileStep = 48 }
) => {
	const fy = Math.floor(FLOOR_Y - camera.position.y);
	const fh = SCENE_HEIGHT - fy;

	const grad = context.createLinearGradient(0, fy, 0, SCENE_HEIGHT);
	grad.addColorStop(0, topColor);
	grad.addColorStop(1, bottomColor);
	context.fillStyle = grad;
	context.fillRect(0, fy, SCENE_WIDTH, fh);

	// Top curb highlight
	context.fillStyle = accentColor;
	context.fillRect(0, fy, SCENE_WIDTH, 2);

	// Horizontal depth lines
	context.fillStyle = lineColor;
	for (const offset of [8, 19, 33, 49]) {
		if (fy + offset < SCENE_HEIGHT) {
			context.fillRect(0, fy + offset, SCENE_WIDTH, 1);
		}
	}

	// Perspective vertical plank/tile lines anchored to camera position
	const camCenter = camera.position.x + SCENE_WIDTH / 2;
	const worldCenter = STAGE_PADDING + STAGE_MID_POINT;
	context.strokeStyle = lineColor;
	context.lineWidth = 1;
	for (let wx = -120; wx <= STAGE_WIDTH + STAGE_PADDING * 2 + 120; wx += tileStep) {
		const topX = Math.floor(wx - camera.position.x);
		const delta = wx - camCenter;
		const botX = Math.floor(SCENE_WIDTH / 2 + delta * 1.45);
		if (Math.max(topX, botX) < -20 || Math.min(topX, botX) > SCENE_WIDTH + 20) continue;
		context.beginPath();
		context.moveTo(topX, fy + 2);
		context.lineTo(botX, SCENE_HEIGHT);
		context.stroke();
	}

	// Subtle center arena marker
	const markerX = Math.floor(worldCenter - camera.position.x);
	if (markerX > -30 && markerX < SCENE_WIDTH + 30) {
		context.fillStyle = accentColor;
		context.globalAlpha = 0.25;
		context.fillRect(markerX - 18, fy + 10, 36, 3);
		context.globalAlpha = 1;
	}
};

// Base class for animated 16-bit parallax procedural stages.
class ProceduralStage {
	backgroundMusic = document.getElementById('kensTheme');
	elapsed = 0;

	constructor(id, name) {
		this.id = id;
		this.name = name;
		playSound(this.backgroundMusic, 0.2);
	}

	update = (time) => {
		this.elapsed += time.secondsPassed;
	};

	px = (camera, worldX, factor = 1) =>
		Math.floor(worldX - camera.position.x * factor);

	drawSky = (context, stops) => {
		const grad = context.createLinearGradient(0, 0, 0, FLOOR_Y);
		stops.forEach(([pos, col]) => grad.addColorStop(pos, col));
		context.fillStyle = grad;
		context.fillRect(0, 0, SCENE_WIDTH, FLOOR_Y + 20);
	};

	drawBackground = () => {};
	drawForeground = () => {};
}

// ========================================================================= 1
// HONG KONG NEON STREET — Kowloon night alley with Cantonese neon signs!
class HongKongNeonStage extends ProceduralStage {
	constructor() {
		super('hk-neon', 'HONG KONG NEON');
		const rand = mulberry32(101);
		this.buildings = Array.from({ length: 18 }, (_, i) => ({
			x: i * 54,
			w: 44 + Math.floor(rand() * 20),
			h: 75 + Math.floor(rand() * 78),
			color: rand() > 0.5 ? '#121528' : '#1a1630',
			winSeed: Math.floor(rand() * 1000),
		}));
		this.signs = [
			{ x: 180, y: 58, w: 46, h: 20, text: '武館', color: '#ff2a6d', bg: '#280818' },
			{ x: 300, y: 42, w: 22, h: 66, text: '功夫', vertical: true, color: '#05d9e8', bg: '#062028' },
			{ x: 420, y: 54, w: 62, h: 20, text: '茶餐廳', color: '#ffd300', bg: '#2a1e04' },
			{ x: 540, y: 44, w: 22, h: 64, text: '香港', vertical: true, color: '#ff5500', bg: '#2a0e04' },
			{ x: 640, y: 60, w: 48, h: 20, text: '夜市', color: '#39ff88', bg: '#062614' },
			{ x: 750, y: 48, w: 50, h: 20, text: '決戰', color: '#ff2a6d', bg: '#280818' },
		];
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#070818'],
			[0.65, '#191034'],
			[1, '#321438'],
		]);

		// Distant skyline (0.4x parallax)
		for (const b of this.buildings) {
			const bx = this.px(camera, b.x + 120, 0.45);
			const by = FLOOR_Y - b.h;
			context.fillStyle = b.color;
			context.fillRect(bx, by, b.w, b.h + 10);
			// Lit apartment windows
			const r = mulberry32(b.winSeed);
			for (let wy = by + 6; wy < FLOOR_Y - 16; wy += 9) {
				for (let wx = bx + 5; wx < bx + b.w - 6; wx += 8) {
					if (r() > 0.58) {
						context.fillStyle = r() > 0.7 ? '#ffd86b' : '#58d8ff';
						context.fillRect(wx, wy, 4, 5);
					}
				}
			}
		}

		// Street shopfronts (0.85x parallax)
		const shopY = FLOOR_Y - 46;
		for (let i = 0; i < 12; i++) {
			const sx = this.px(camera, 80 + i * 74, 0.85);
			context.fillStyle = i % 2 === 0 ? '#1c182c' : '#221c34';
			context.fillRect(sx, shopY, 70, 50);
			// Striped awning
			for (let s = 0; s < 7; s++) {
				context.fillStyle = s % 2 === 0 ? '#b81d2c' : '#f0e2c8';
				context.fillRect(sx + s * 10, shopY + 4, 10, 8);
			}
			// Warm shop window
			context.fillStyle = '#3a2a1e';
			context.fillRect(sx + 6, shopY + 16, 58, 26);
			context.fillStyle = 'rgba(255, 200, 90, 0.35)';
			context.fillRect(sx + 8, shopY + 18, 54, 12);
		}

		// Glowing flickering Cantonese neon signs (0.95x parallax)
		this.signs.forEach((sign, idx) => {
			const flicker =
				Math.sin(this.elapsed * 11 + idx * 2.7) > -0.88 ? 1 : 0.35;
			const sx = this.px(camera, sign.x, 0.95);
			const sy = Math.floor(sign.y - camera.position.y * 0.4);
			context.save();
			context.globalAlpha = flicker;
			// Neon halo
			context.fillStyle = sign.color;
			context.globalAlpha = 0.16 * flicker;
			context.fillRect(sx - 4, sy - 4, sign.w + 8, sign.h + 8);
			context.globalAlpha = flicker;
			context.fillStyle = sign.bg;
			context.fillRect(sx, sy, sign.w, sign.h);
			context.strokeStyle = sign.color;
			context.lineWidth = 2;
			context.strokeRect(sx, sy, sign.w, sign.h);

			context.fillStyle = sign.color;
			context.font = 'bold 11px sans-serif';
			context.textAlign = 'center';
			if (sign.vertical) {
				[...sign.text].forEach((ch, ci) => {
					context.fillText(ch, sx + sign.w / 2, sy + 20 + ci * 24);
				});
			} else {
				context.fillText(sign.text, sx + sign.w / 2, sy + 14);
			}
			context.restore();
		});

		// Wet reflective asphalt street
		drawPerspectiveFloor(context, camera, {
			topColor: '#221c30',
			bottomColor: '#100c1a',
			lineColor: '#3a2c50',
			accentColor: '#ff2a6d',
		});

		// Neon reflections shimmering on wet road
		context.save();
		context.globalAlpha = 0.22;
		this.signs.forEach((sign, idx) => {
			const rx = this.px(camera, sign.x, 0.95);
			const shimmer = Math.sin(this.elapsed * 6 + idx) * 3;
			context.fillStyle = sign.color;
			context.fillRect(rx + shimmer, FLOOR_Y + 6, sign.w, 6);
			context.fillRect(rx - shimmer, FLOOR_Y + 18, sign.w * 0.8, 4);
		});
		context.restore();
	};
}

// ========================================================================= 2
// VICTORIA HARBOUR — Iconic Hong Kong skyline & laser light show!
class VictoriaHarbourStage extends ProceduralStage {
	constructor() {
		super('victoria-harbour', 'VICTORIA HARBOUR');
		const rand = mulberry32(202);
		this.towers = [
			{ x: 160, w: 36, h: 105, style: 'boc' },
			{ x: 215, w: 28, h: 85, style: 'flat' },
			{ x: 255, w: 34, h: 122, style: 'ifc' },
			{ x: 305, w: 26, h: 78, style: 'flat' },
			{ x: 345, w: 40, h: 98, style: 'spire' },
			{ x: 405, w: 32, h: 112, style: 'boc' },
			{ x: 455, w: 30, h: 88, style: 'flat' },
			{ x: 500, w: 36, h: 118, style: 'ifc' },
			{ x: 555, w: 28, h: 82, style: 'spire' },
			{ x: 600, w: 34, h: 96, style: 'flat' },
		].map((t) => ({ ...t, seed: Math.floor(rand() * 999) }));
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#040a1e'],
			[0.55, '#0c1e44'],
			[1, '#1a2f5c'],
		]);

		// Animated Symphony of Lights laser beams sweeping across the sky!
		context.save();
		const beamColors = ['#00f0ff', '#ff38a0', '#40ff90', '#ffd838'];
		for (let i = 0; i < 4; i++) {
			const bx = this.px(camera, 200 + i * 130, 0.45);
			const angle = Math.sin(this.elapsed * (0.9 + i * 0.25) + i) * 0.45;
			context.strokeStyle = beamColors[i];
			context.globalAlpha = 0.26;
			context.lineWidth = 4;
			context.beginPath();
			context.moveTo(bx, 118);
			context.lineTo(bx + Math.sin(angle) * 160, -10);
			context.stroke();
		}
		context.restore();

		// Harbour skyline silhouettes (0.45x parallax)
		const waterY = 128;
		for (const t of this.towers) {
			const tx = this.px(camera, t.x, 0.45);
			const ty = waterY - t.h;
			context.fillStyle = '#0c162e';
			context.fillRect(tx, ty, t.w, t.h);
			context.strokeStyle = '#38c8ff';
			context.lineWidth = 1;
			if (t.style === 'boc') {
				// Iconic geometric diagonal glass criss-cross
				context.beginPath();
				context.moveTo(tx, ty + t.h);
				context.lineTo(tx + t.w, ty + 20);
				context.moveTo(tx + t.w, ty + t.h);
				context.lineTo(tx, ty + 20);
				context.stroke();
			} else if (t.style === 'ifc') {
				context.fillStyle = '#182848';
				context.fillRect(tx + 4, ty - 10, t.w - 8, 12);
				context.fillStyle = '#ffd860';
				context.fillRect(tx + 6, ty - 6, t.w - 12, 2);
			} else if (t.style === 'spire') {
				context.fillStyle = '#ff4080';
				context.fillRect(tx + t.w / 2 - 1, ty - 18, 2, 18);
			}
			// Tower window grid
			const r = mulberry32(t.seed);
			for (let wy = ty + 8; wy < waterY - 8; wy += 7) {
				for (let wx = tx + 4; wx < tx + t.w - 5; wx += 6) {
					if (r() > 0.5) {
						context.fillStyle = r() > 0.7 ? '#ffe880' : '#70e0ff';
						context.fillRect(wx, wy, 3, 4);
					}
				}
			}
		}

		// Sparkling Victoria Harbour water
		const waterGrad = context.createLinearGradient(0, waterY, 0, FLOOR_Y);
		waterGrad.addColorStop(0, '#091a38');
		waterGrad.addColorStop(1, '#123058');
		context.fillStyle = waterGrad;
		context.fillRect(0, waterY, SCENE_WIDTH, FLOOR_Y - waterY);

		// Shimmering skyline reflections in water
		for (let i = 0; i < 24; i++) {
			const rx = this.px(camera, 100 + i * 32, 0.55) + Math.sin(this.elapsed * 4 + i) * 4;
			const ry = waterY + 5 + (i % 5) * 8;
			context.fillStyle = i % 3 === 0 ? '#ff4090' : i % 2 === 0 ? '#40e8ff' : '#ffd850';
			context.globalAlpha = 0.5;
			context.fillRect(rx, ry, 14, 2);
		}
		context.globalAlpha = 1;

		// Star Ferry gliding slowly across the harbour
		const ferryX = ((this.elapsed * 18) % 520) - 70;
		context.fillStyle = '#e8f0e8';
		context.fillRect(ferryX, waterY + 14, 42, 10);
		context.fillStyle = '#187848';
		context.fillRect(ferryX + 2, waterY + 22, 38, 5);
		context.fillStyle = '#ffe878';
		for (let w = 0; w < 5; w++) context.fillRect(ferryX + 6 + w * 7, waterY + 16, 4, 4);

		// Waterfront promenade railing
		context.fillStyle = '#384a68';
		context.fillRect(0, FLOOR_Y - 14, SCENE_WIDTH, 3);
		for (let px = 0; px < STAGE_WIDTH + 200; px += 28) {
			const x = this.px(camera, px, 1);
			context.fillRect(x, FLOOR_Y - 14, 2, 14);
		}

		drawPerspectiveFloor(context, camera, {
			topColor: '#3a465c',
			bottomColor: '#1e2534',
			lineColor: '#566884',
			accentColor: '#40e8ff',
		});
	};
}

// ========================================================================= 3
// MOONLIT DOJO ROOFTOP — Full moon, pagoda, swaying lanterns, falling sakura!
class MoonlitDojoStage extends ProceduralStage {
	constructor() {
		super('moonlit-dojo', 'MOONLIT DOJO');
		const rand = mulberry32(303);
		this.petals = Array.from({ length: 26 }, () => ({
			x: rand() * SCENE_WIDTH,
			y: rand() * SCENE_HEIGHT,
			vx: -14 - rand() * 18,
			vy: 14 + rand() * 18,
			phase: rand() * Math.PI * 2,
		}));
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#0a0820'],
			[0.55, '#1d1646'],
			[1, '#3d2458'],
		]);

		// Giant golden full moon (0.2x parallax)
		const mx = this.px(camera, 280, 0.2);
		context.fillStyle = 'rgba(255, 232, 160, 0.16)';
		context.beginPath();
		context.arc(mx, 62, 46, 0, Math.PI * 2);
		context.fill();
		context.fillStyle = '#fff0b8';
		context.beginPath();
		context.arc(mx, 62, 30, 0, Math.PI * 2);
		context.fill();

		// Distant mountain ridge (0.35x parallax)
		context.fillStyle = '#141030';
		context.beginPath();
		context.moveTo(0, FLOOR_Y);
		for (let i = 0; i <= 10; i++) {
			const x = this.px(camera, i * 85, 0.35);
			const y = 115 + (i % 2 === 0 ? -24 : 12);
			context.lineTo(x, y);
		}
		context.lineTo(SCENE_WIDTH, FLOOR_Y);
		context.closePath();
		context.fill();

		// Pagoda silhouette (0.55x parallax)
		const px = this.px(camera, 440, 0.55);
		context.fillStyle = '#0e0a22';
		for (let tier = 0; tier < 3; tier++) {
			const w = 78 - tier * 16;
			const y = 132 - tier * 26;
			context.fillRect(px - w / 2 + 8, y, w - 16, 26);
			context.beginPath();
			context.moveTo(px - w / 2 - 6, y + 4);
			context.lineTo(px, y - 10);
			context.lineTo(px + w / 2 + 6, y + 4);
			context.closePath();
			context.fill();
			// Warm shoji glow
			context.fillStyle = '#ffaa40';
			context.fillRect(px - 6, y + 8, 12, 10);
			context.fillStyle = '#0e0a22';
		}

		// Dojo wall & swaying red paper lanterns (0.9x parallax)
		for (let i = 0; i < 6; i++) {
			const lx = this.px(camera, 160 + i * 130, 0.9);
			const sway = Math.sin(this.elapsed * 2.4 + i) * 3;
			context.fillStyle = '#381e18';
			context.fillRect(lx - 3, 95, 6, FLOOR_Y - 95);
			// Paper lantern
			context.fillStyle = 'rgba(255, 80, 40, 0.25)';
			context.beginPath();
			context.arc(lx + sway, 118, 14, 0, Math.PI * 2);
			context.fill();
			context.fillStyle = '#e82820';
			context.fillRect(lx + sway - 6, 110, 12, 16);
			context.fillStyle = '#ffd060';
			context.fillRect(lx + sway - 3, 113, 6, 10);
		}

		drawPerspectiveFloor(context, camera, {
			topColor: '#5c3c28',
			bottomColor: '#301c12',
			lineColor: '#7a5238',
			accentColor: '#d89c60',
		});
	};

	drawForeground = (context) => {
		// Falling sakura cherry blossom petals
		context.fillStyle = '#ffb8d8';
		for (const p of this.petals) {
			const x =
				((p.x + this.elapsed * p.vx + Math.sin(this.elapsed * 3 + p.phase) * 8) %
					SCENE_WIDTH +
					SCENE_WIDTH) %
				SCENE_WIDTH;
			const y = (p.y + this.elapsed * p.vy) % SCENE_HEIGHT;
			context.fillRect(Math.floor(x), Math.floor(y), 3, 2);
		}
	};
}

// ========================================================================= 4
// CYBER FOUNDRY — Titan's industrial reactor arena with cyan core & sparks!
class CyberFoundryStage extends ProceduralStage {
	constructor() {
		super('cyber-foundry', 'CYBER FOUNDRY');
		const rand = mulberry32(404);
		this.sparks = Array.from({ length: 24 }, () => ({
			x: rand() * SCENE_WIDTH,
			y: rand() * SCENE_HEIGHT,
			vy: -25 - rand() * 35,
			vx: (rand() - 0.5) * 18,
		}));
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#0a0f18'],
			[0.6, '#142030'],
			[1, '#1e2c3e'],
		]);

		// Steel factory trusses (0.5x parallax)
		context.fillStyle = '#1b2636';
		for (let i = 0; i < 10; i++) {
			const gx = this.px(camera, 90 + i * 95, 0.5);
			context.fillRect(gx, 0, 16, FLOOR_Y);
			context.fillStyle = '#2a384c';
			context.fillRect(gx + 3, 0, 3, FLOOR_Y);
			context.fillStyle = '#1b2636';
		}

		// Central pulsing plasma reactor core (0.75x parallax)
		const cx = this.px(camera, STAGE_PADDING + STAGE_MID_POINT, 0.75);
		const pulse = 0.75 + Math.sin(this.elapsed * 6) * 0.25;
		context.fillStyle = '#0c1824';
		context.fillRect(cx - 46, 30, 92, FLOOR_Y - 30);
		context.fillStyle = `rgba(32, 224, 255, ${0.28 * pulse})`;
		context.fillRect(cx - 32, 38, 64, FLOOR_Y - 46);
		context.fillStyle = '#58f0ff';
		context.fillRect(cx - 12, 38, 24, FLOOR_Y - 46);
		context.fillStyle = '#e8ffff';
		context.fillRect(cx - 4, 38, 8, FLOOR_Y - 46);

		// Reactor energy rings moving upward
		context.fillStyle = '#ffffff';
		for (let i = 0; i < 4; i++) {
			const ry = FLOOR_Y - 10 - ((this.elapsed * 45 + i * 35) % 130);
			context.fillRect(cx - 28, Math.floor(ry), 56, 2);
		}

		// Flashing hazard warning lights & yellow/black stripes
		const warnOn = Math.sin(this.elapsed * 8) > 0;
		for (let i = 0; i < 5; i++) {
			const bx = this.px(camera, 160 + i * 165, 0.9);
			context.fillStyle = warnOn ? '#ffaa00' : '#553300';
			context.fillRect(bx, 110, 10, 8);
			if (warnOn) {
				context.fillStyle = 'rgba(255, 180, 0, 0.2)';
				context.beginPath();
				context.arc(bx + 5, 114, 16, 0, Math.PI * 2);
				context.fill();
			}
		}

		// Hazard tape along floor edge
		for (let x = 0; x < SCENE_WIDTH + 16; x += 16) {
			const shift = Math.floor(camera.position.x) % 16;
			context.fillStyle = (x / 16) % 2 === 0 ? '#f0b800' : '#181c24';
			context.fillRect(x - shift, FLOOR_Y - 6, 16, 6);
		}

		drawPerspectiveFloor(context, camera, {
			topColor: '#2c3646',
			bottomColor: '#141a24',
			lineColor: '#485870',
			accentColor: '#20d8ff',
		});
	};

	drawForeground = (context) => {
		for (const s of this.sparks) {
			const x = ((s.x + this.elapsed * s.vx) % SCENE_WIDTH + SCENE_WIDTH) % SCENE_WIDTH;
			const y = ((s.y + this.elapsed * s.vy) % SCENE_HEIGHT + SCENE_HEIGHT) % SCENE_HEIGHT;
			context.fillStyle = y % 2 < 1 ? '#60f8ff' : '#ffe040';
			context.fillRect(Math.floor(x), Math.floor(y), 2, 2);
		}
	};
}

// ========================================================================= 5
// INFERNO SHRINE — Ashura's volcanic lava temple with embers & fire braziers!
class InfernoShrineStage extends ProceduralStage {
	constructor() {
		super('inferno-shrine', 'INFERNO SHRINE');
		const rand = mulberry32(505);
		this.embers = Array.from({ length: 30 }, () => ({
			x: rand() * SCENE_WIDTH,
			y: rand() * SCENE_HEIGHT,
			vy: -22 - rand() * 34,
			phase: rand() * Math.PI * 2,
		}));
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#1a0408'],
			[0.5, '#581010'],
			[1, '#b83408'],
		]);

		// Volcanic mountain & glowing lava falls (0.4x parallax)
		const vx = this.px(camera, 340, 0.4);
		context.fillStyle = '#24080a';
		context.beginPath();
		context.moveTo(vx - 190, FLOOR_Y);
		context.lineTo(vx - 40, 56);
		context.lineTo(vx + 40, 56);
		context.lineTo(vx + 190, FLOOR_Y);
		context.closePath();
		context.fill();

		// Flowing lava stream
		context.fillStyle = '#ff6800';
		context.fillRect(vx - 14, 58, 28, FLOOR_Y - 58);
		context.fillStyle = '#ffd830';
		for (let i = 0; i < 6; i++) {
			const ly = 60 + ((this.elapsed * 32 + i * 22) % (FLOOR_Y - 65));
			context.fillRect(vx - 6, Math.floor(ly), 12, 8);
		}

		// Molten lava sea at horizon
		context.fillStyle = '#ff5000';
		context.fillRect(0, FLOOR_Y - 22, SCENE_WIDTH, 22);
		context.fillStyle = '#ffb820';
		for (let i = 0; i < 14; i++) {
			const lx = this.px(camera, 80 + i * 54, 0.7) + Math.sin(this.elapsed * 4 + i) * 5;
			context.fillRect(lx, FLOOR_Y - 14 + (i % 3) * 4, 22, 3);
		}

		// Stone torii pillars & flickering fire braziers (0.9x parallax)
		for (let i = 0; i < 5; i++) {
			const px = this.px(camera, 160 + i * 160, 0.9);
			context.fillStyle = '#2c1414';
			context.fillRect(px - 8, 92, 16, FLOOR_Y - 92);
			context.fillRect(px - 14, 86, 28, 8);
			// Animated fire atop brazier
			const f = Math.sin(this.elapsed * 18 + i * 2) * 4;
			context.fillStyle = '#ff4800';
			context.beginPath();
			context.moveTo(px - 10, 86);
			context.lineTo(px, 60 + f);
			context.lineTo(px + 10, 86);
			context.fill();
			context.fillStyle = '#ffe040';
			context.beginPath();
			context.moveTo(px - 5, 86);
			context.lineTo(px, 70 + f * 0.6);
			context.lineTo(px + 5, 86);
			context.fill();
		}

		drawPerspectiveFloor(context, camera, {
			topColor: '#482420',
			bottomColor: '#200c0c',
			lineColor: '#703424',
			accentColor: '#ff7010',
		});
	};

	drawForeground = (context) => {
		for (const e of this.embers) {
			const x =
				((e.x + Math.sin(this.elapsed * 3 + e.phase) * 14) % SCENE_WIDTH +
					SCENE_WIDTH) %
				SCENE_WIDTH;
			const y = ((e.y + this.elapsed * e.vy) % SCENE_HEIGHT + SCENE_HEIGHT) % SCENE_HEIGHT;
			context.fillStyle = Math.sin(this.elapsed * 10 + e.phase) > 0 ? '#ffd840' : '#ff5010';
			context.fillRect(Math.floor(x), Math.floor(y), 2, 2);
		}
	};
}

// ========================================================================= 6
// ROOFTOP RAIN — Moody thunderstorm skyscraper helipad with lightning & rain!
class RooftopRainStage extends ProceduralStage {
	constructor() {
		super('rooftop-rain', 'ROOFTOP RAIN');
		const rand = mulberry32(606);
		this.drops = Array.from({ length: 48 }, () => ({
			x: rand() * SCENE_WIDTH,
			y: rand() * SCENE_HEIGHT,
			speed: 220 + rand() * 110,
		}));
		this.skyline = Array.from({ length: 16 }, (_, i) => ({
			x: i * 56,
			w: 44 + Math.floor(rand() * 18),
			h: 65 + Math.floor(rand() * 75),
		}));
	}

	drawBackground = (context, camera) => {
		// Occasional lightning flash
		const flashCycle = this.elapsed % 6.5;
		const flash = flashCycle < 0.12 || (flashCycle > 0.2 && flashCycle < 0.28);

		this.drawSky(context, [
			[0, flash ? '#6880a8' : '#08101c'],
			[0.65, flash ? '#485c7c' : '#122034'],
			[1, '#1c2c44'],
		]);

		// Distant rainy city skyscrapers (0.4x parallax)
		for (const b of this.skyline) {
			const bx = this.px(camera, b.x + 80, 0.4);
			context.fillStyle = flash ? '#2a384e' : '#0d1726';
			context.fillRect(bx, FLOOR_Y - b.h, b.w, b.h);
			context.fillStyle = '#ff3040';
			context.fillRect(bx + b.w / 2, FLOOR_Y - b.h - 10, 2, 10);
		}

		// Rooftop safety railing & helipad lights (0.95x parallax)
		context.fillStyle = '#2c3a4c';
		context.fillRect(0, FLOOR_Y - 18, SCENE_WIDTH, 3);
		for (let i = 0; i < 16; i++) {
			const rx = this.px(camera, 80 + i * 52, 0.95);
			context.fillRect(rx, FLOOR_Y - 18, 3, 18);
			if (i % 3 === 0) {
				context.fillStyle = Math.sin(this.elapsed * 5 + i) > 0 ? '#40f0ff' : '#104858';
				context.fillRect(rx - 2, FLOOR_Y - 22, 7, 4);
				context.fillStyle = '#2c3a4c';
			}
		}

		drawPerspectiveFloor(context, camera, {
			topColor: '#263242',
			bottomColor: '#121822',
			lineColor: '#3e5068',
			accentColor: '#e8c830',
		});
	};

	drawForeground = (context) => {
		context.strokeStyle = 'rgba(170, 210, 255, 0.42)';
		context.lineWidth = 1;
		context.beginPath();
		for (const d of this.drops) {
			const x = ((d.x - this.elapsed * 65) % SCENE_WIDTH + SCENE_WIDTH) % SCENE_WIDTH;
			const y = (d.y + this.elapsed * d.speed) % SCENE_HEIGHT;
			context.moveTo(x, y);
			context.lineTo(x - 4, y + 11);
		}
		context.stroke();
	};
}

// ========================================================================= 7
// DESERT COLOSSEUM — Blazing sunset ruins & ancient stone arches!
class DesertColosseumStage extends ProceduralStage {
	constructor() {
		super('desert-colosseum', 'DESERT COLOSSEUM');
		const rand = mulberry32(707);
		this.dust = Array.from({ length: 24 }, () => ({
			x: rand() * SCENE_WIDTH,
			y: 90 + rand() * 120,
			vx: 18 + rand() * 24,
		}));
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#441438'],
			[0.45, '#b83c28'],
			[0.85, '#f08c28'],
			[1, '#ffd068'],
		]);

		// Setting desert sun (0.2x parallax)
		const sx = this.px(camera, 280, 0.2);
		context.fillStyle = '#ffe888';
		context.beginPath();
		context.arc(sx, 114, 34, 0, Math.PI * 2);
		context.fill();

		// Distant pyramids / desert dunes (0.4x parallax)
		context.fillStyle = '#8c3c24';
		context.beginPath();
		context.moveTo(0, FLOOR_Y);
		for (let i = 0; i < 8; i++) {
			const x = this.px(camera, i * 110, 0.4);
			context.lineTo(x, 128 + (i % 2) * 18);
		}
		context.lineTo(SCENE_WIDTH, FLOOR_Y);
		context.closePath();
		context.fill();

		// Ancient sandstone colosseum arches (0.85x parallax)
		for (let i = 0; i < 8; i++) {
			const ax = this.px(camera, 100 + i * 92, 0.85);
			context.fillStyle = '#b46838';
			context.fillRect(ax, 84, 20, FLOOR_Y - 84);
			context.fillRect(ax - 4, 80, 96, 10);
			context.fillStyle = '#7c3e20';
			context.fillRect(ax + 14, 90, 6, FLOOR_Y - 90);
		}

		drawPerspectiveFloor(context, camera, {
			topColor: '#d08e4c',
			bottomColor: '#7c4824',
			lineColor: '#9c5e30',
			accentColor: '#ffe090',
		});
	};

	drawForeground = (context) => {
		context.fillStyle = 'rgba(255, 224, 150, 0.45)';
		for (const d of this.dust) {
			const x = (d.x + this.elapsed * d.vx) % SCENE_WIDTH;
			context.fillRect(Math.floor(x), Math.floor(d.y), 3, 1);
		}
	};
}

// ========================================================================= 8
// FROZEN GLACIER PEAK — Dancing Aurora Borealis, snow peaks, ice bridge!
class FrozenGlacierStage extends ProceduralStage {
	constructor() {
		super('frozen-glacier', 'FROZEN GLACIER');
		const rand = mulberry32(808);
		this.flakes = Array.from({ length: 36 }, () => ({
			x: rand() * SCENE_WIDTH,
			y: rand() * SCENE_HEIGHT,
			vy: 16 + rand() * 24,
			phase: rand() * Math.PI * 2,
		}));
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#040c20'],
			[0.6, '#0c2444'],
			[1, '#1c4868'],
		]);

		// Dancing Aurora Borealis ribbons
		context.save();
		for (let band = 0; band < 2; band++) {
			context.strokeStyle = band === 0 ? 'rgba(48, 248, 176, 0.35)' : 'rgba(96, 180, 255, 0.3)';
			context.lineWidth = 10;
			context.beginPath();
			for (let x = 0; x <= SCENE_WIDTH; x += 12) {
				const y =
					36 +
					band * 20 +
					Math.sin(x * 0.025 + this.elapsed * 1.4 + band * 2) * 14;
				if (x === 0) context.moveTo(x, y);
				else context.lineTo(x, y);
			}
			context.stroke();
		}
		context.restore();

		// Jagged snow-capped glacier peaks (0.45x parallax)
		for (let i = 0; i < 8; i++) {
			const px = this.px(camera, 80 + i * 105, 0.45);
			const h = 75 + (i % 3) * 24;
			context.fillStyle = '#244c6e';
			context.beginPath();
			context.moveTo(px - 68, FLOOR_Y);
			context.lineTo(px, FLOOR_Y - h);
			context.lineTo(px + 68, FLOOR_Y);
			context.closePath();
			context.fill();
			// Snow cap
			context.fillStyle = '#d8f4ff';
			context.beginPath();
			context.moveTo(px - 22, FLOOR_Y - h + 26);
			context.lineTo(px, FLOOR_Y - h);
			context.lineTo(px + 22, FLOOR_Y - h + 26);
			context.closePath();
			context.fill();
		}

		// Ice crystals flanking the bridge (0.85x parallax)
		for (let i = 0; i < 6; i++) {
			const ix = this.px(camera, 140 + i * 135, 0.85);
			context.fillStyle = '#70d8f8';
			context.beginPath();
			context.moveTo(ix - 12, FLOOR_Y);
			context.lineTo(ix, FLOOR_Y - 38);
			context.lineTo(ix + 12, FLOOR_Y);
			context.closePath();
			context.fill();
		}

		drawPerspectiveFloor(context, camera, {
			topColor: '#88d8f0',
			bottomColor: '#3a7aa0',
			lineColor: '#c0f0ff',
			accentColor: '#ffffff',
		});
	};

	drawForeground = (context) => {
		context.fillStyle = '#eefaff';
		for (const f of this.flakes) {
			const x =
				((f.x + Math.sin(this.elapsed * 2 + f.phase) * 12) % SCENE_WIDTH +
					SCENE_WIDTH) %
				SCENE_WIDTH;
			const y = (f.y + this.elapsed * f.vy) % SCENE_HEIGHT;
			context.fillRect(Math.floor(x), Math.floor(y), 2, 2);
		}
	};
}

// ========================================================================= 9
// BAMBOO MIST FOREST — Swaying parallax bamboo stalks & golden fireflies!
class BambooForestStage extends ProceduralStage {
	constructor() {
		super('bamboo-forest', 'BAMBOO MIST FOREST');
		const rand = mulberry32(909);
		this.farStalks = Array.from({ length: 28 }, (_, i) => ({
			x: i * 32 + rand() * 14,
			w: 4 + Math.floor(rand() * 3),
		}));
		this.nearStalks = Array.from({ length: 16 }, (_, i) => ({
			x: i * 58 + rand() * 20,
			w: 8 + Math.floor(rand() * 4),
		}));
		this.fireflies = Array.from({ length: 20 }, () => ({
			x: rand() * SCENE_WIDTH,
			y: 40 + rand() * 130,
			phase: rand() * Math.PI * 2,
		}));
	}

	drawBackground = (context, camera) => {
		this.drawSky(context, [
			[0, '#071c16'],
			[0.55, '#123e30'],
			[1, '#26664c'],
		]);

		// Far misty bamboo stalks (0.4x parallax)
		for (const s of this.farStalks) {
			const bx = this.px(camera, s.x, 0.4);
			context.fillStyle = '#184c38';
			context.fillRect(bx, 0, s.w, FLOOR_Y);
		}

		// Mid bamboo stalks with segments & leaves (0.75x parallax)
		for (const s of this.nearStalks) {
			const sway = Math.sin(this.elapsed * 1.4 + s.x) * 2;
			const bx = this.px(camera, s.x, 0.75) + sway;
			context.fillStyle = '#247048';
			context.fillRect(bx, 0, s.w, FLOOR_Y);
			context.fillStyle = '#389860';
			context.fillRect(bx + 1, 0, 2, FLOOR_Y);
			context.fillStyle = '#143c26';
			for (let y = 18; y < FLOOR_Y; y += 26) {
				context.fillRect(bx - 1, y, s.w + 2, 2);
			}
		}

		// Low drifting mist veil
		context.fillStyle = 'rgba(180, 240, 210, 0.16)';
		context.fillRect(0, FLOOR_Y - 26, SCENE_WIDTH, 26);

		drawPerspectiveFloor(context, camera, {
			topColor: '#3e5842',
			bottomColor: '#1c2c20',
			lineColor: '#567858',
			accentColor: '#98e080',
		});
	};

	drawForeground = (context) => {
		for (const f of this.fireflies) {
			const glow = 0.4 + 0.6 * Math.abs(Math.sin(this.elapsed * 3 + f.phase));
			const x =
				((f.x + Math.sin(this.elapsed * 0.9 + f.phase) * 18) % SCENE_WIDTH +
					SCENE_WIDTH) %
				SCENE_WIDTH;
			const y = f.y + Math.cos(this.elapsed * 1.3 + f.phase) * 10;
			context.fillStyle = `rgba(220, 255, 110, ${glow})`;
			context.fillRect(Math.floor(x), Math.floor(y), 3, 3);
		}
	};
}

// ========================================================================= 10
// Master registry of all 10 selectable / randomizable stages!
export const StageList = [
	{ id: 'hk-neon', name: 'HONG KONG NEON', StageClass: HongKongNeonStage },
	{ id: 'victoria-harbour', name: 'VICTORIA HARBOUR', StageClass: VictoriaHarbourStage },
	{ id: 'moonlit-dojo', name: 'MOONLIT DOJO', StageClass: MoonlitDojoStage },
	{ id: 'cyber-foundry', name: 'CYBER FOUNDRY', StageClass: CyberFoundryStage },
	{ id: 'inferno-shrine', name: 'INFERNO SHRINE', StageClass: InfernoShrineStage },
	{ id: 'rooftop-rain', name: 'ROOFTOP RAIN', StageClass: RooftopRainStage },
	{ id: 'desert-colosseum', name: 'DESERT COLOSSEUM', StageClass: DesertColosseumStage },
	{ id: 'frozen-glacier', name: 'FROZEN GLACIER', StageClass: FrozenGlacierStage },
	{ id: 'bamboo-forest', name: 'BAMBOO MIST FOREST', StageClass: BambooForestStage },
	{ id: 'ken-harbor', name: 'KEN HARBOR', StageClass: KenStage },
];

let lastStageId = undefined;

export const pickRandomStage = () => {
	const pool = StageList.filter((s) => s.id !== lastStageId);
	const chosen = pool[Math.floor(Math.random() * pool.length)] ?? StageList[0];
	lastStageId = chosen.id;
	return chosen;
};
