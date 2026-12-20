import { SCENE_WIDTH } from '../constants/stage.js';
import { getIdleFrame, Roster } from '../config/roster.js';
import {
	GameMode,
	GameModeLabel,
	GameModeOrder,
	isCpuPlayer,
	matchConfig,
} from '../states/matchConfig.js';
import { BattleScene } from './BattleScene.js';
import { playVoice } from '../engine/SoundHandler.js';

const SCENE_HEIGHT = 224;
const GRID_COLUMNS = 3;
const TILE_WIDTH = 44;
const TILE_HEIGHT = 50;
const TILE_GAP = 4;
const GRID_X =
	(SCENE_WIDTH - (GRID_COLUMNS * TILE_WIDTH + (GRID_COLUMNS - 1) * TILE_GAP)) /
	2;
const GRID_Y = 52;
const PANEL_SIZE = 96;
const PANEL_Y = 44;
const PANEL_X = [10, SCENE_WIDTH - 10 - PANEL_SIZE];
const PLAYER_COLORS = ['#f83818', '#3890f8'];
const FIGHT_BUTTON = { x: SCENE_WIDTH / 2 - 40, y: 168, width: 80, height: 18 };
const MODE_BUTTON = { x: SCENE_WIDTH / 2 - 70, y: 22, width: 140, height: 14 };

const KEYS = [
	{ left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' },
	{ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' },
];

export class SelectScene {
	cursors = matchConfig.fighters.map((id) =>
		Math.max(
			0,
			Roster.findIndex((entry) => entry.id === id)
		)
	);
	blinkTimer = 0;
	blink = false;
	ended = false;

	constructor(changeScene) {
		this.changeScene = changeScene;
		this.canvas = document.querySelector('canvas');
		window.addEventListener('keydown', this.handleKeyDown);
		window.addEventListener('mousedown', this.handleMouseDown);
		window.addEventListener('contextmenu', this.preventContextMenu);
	}

	// ------------------------------------------------------------------- input
	removeListeners = () => {
		window.removeEventListener('keydown', this.handleKeyDown);
		window.removeEventListener('mousedown', this.handleMouseDown);
		window.removeEventListener('contextmenu', this.preventContextMenu);
	};

	preventContextMenu = (event) => event.preventDefault();

	cycleMode = (step = 1) => {
		const index = GameModeOrder.indexOf(matchConfig.mode);
		matchConfig.mode =
			GameModeOrder[
				(index + step + GameModeOrder.length) % GameModeOrder.length
			];
	};

	moveCursor = (player, dx, dy) => {
		const rows = Math.ceil(Roster.length / GRID_COLUMNS);
		let column = this.cursors[player] % GRID_COLUMNS;
		let row = Math.floor(this.cursors[player] / GRID_COLUMNS);
		column = (column + dx + GRID_COLUMNS) % GRID_COLUMNS;
		row = (row + dy + rows) % rows;
		this.cursors[player] = Math.min(Roster.length - 1, row * GRID_COLUMNS + column);
		playVoice(`${Roster[this.cursors[player]].id.toLowerCase()}_special1`, 0.55);
	};

	randomize = () => {
		this.cursors[0] = Math.floor(Math.random() * Roster.length);
		do {
			this.cursors[1] = Math.floor(Math.random() * Roster.length);
		} while (this.cursors[1] === this.cursors[0] && Roster.length > 1);
	};

	startFight = () => {
		if (this.ended) return;
		this.ended = true;
		matchConfig.fighters = this.cursors.map((index) => Roster[index].id);
		this.removeListeners();
		this.changeScene(BattleScene);
	};

	handleKeyDown = (event) => {
		if (this.ended) return;
		switch (event.code) {
			case 'Digit1':
				matchConfig.mode = GameMode.PVP;
				return;
			case 'Digit2':
				matchConfig.mode = GameMode.PVC;
				return;
			case 'Digit3':
				matchConfig.mode = GameMode.CVC;
				return;
			case 'KeyM':
			case 'Tab':
				event.preventDefault();
				this.cycleMode(event.shiftKey ? -1 : 1);
				return;
			case 'KeyR':
				this.randomize();
				return;
			case 'Space':
			case 'Enter':
			case 'NumpadEnter':
				event.preventDefault();
				this.startFight();
				return;
			default:
				break;
		}

		KEYS.forEach((keys, player) => {
			if (event.code === keys.left) this.moveCursor(player, -1, 0);
			else if (event.code === keys.right) this.moveCursor(player, 1, 0);
			else if (event.code === keys.up) this.moveCursor(player, 0, -1);
			else if (event.code === keys.down) this.moveCursor(player, 0, 1);
		});
	};

	toScenePosition = (event) => {
		const rect = this.canvas.getBoundingClientRect();
		const scale = Math.min(
			rect.width / SCENE_WIDTH,
			rect.height / SCENE_HEIGHT
		);
		const offsetX = rect.left + (rect.width - SCENE_WIDTH * scale) / 2;
		const offsetY = rect.top + (rect.height - SCENE_HEIGHT * scale) / 2;
		return {
			x: (event.clientX - offsetX) / scale,
			y: (event.clientY - offsetY) / scale,
		};
	};

	isInside = ({ x, y }, box) =>
		x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;

	handleMouseDown = (event) => {
		if (this.ended) return;
		const point = this.toScenePosition(event);

		if (this.isInside(point, FIGHT_BUTTON)) {
			this.startFight();
			return;
		}
		if (this.isInside(point, MODE_BUTTON)) {
			this.cycleMode(event.button === 2 ? -1 : 1);
			return;
		}
		const tileIndex = Roster.findIndex((_, index) =>
			this.isInside(point, this.getTileBox(index))
		);
		if (tileIndex === -1) return;
		this.cursors[event.button === 2 ? 1 : 0] = tileIndex;
		playVoice(`${Roster[tileIndex].id.toLowerCase()}_special1`, 0.55);
	};

	// ------------------------------------------------------------------ update
	update = (time) => {
		if (time.previous < this.blinkTimer) return;
		this.blinkTimer = time.previous + 400;
		this.blink = !this.blink;
	};

	// -------------------------------------------------------------------- draw
	getTileBox = (index) => ({
		x: GRID_X + (index % GRID_COLUMNS) * (TILE_WIDTH + TILE_GAP),
		y: GRID_Y + Math.floor(index / GRID_COLUMNS) * (TILE_HEIGHT + TILE_GAP),
		width: TILE_WIDTH,
		height: TILE_HEIGHT,
	});

	drawText(context, text, x, y, color = '#f8f8f8', size = 8, align = 'center') {
		context.font = `bold ${size}px Arial`;
		context.textAlign = align;
		context.fillStyle = '#000';
		context.fillText(text, x + 1, y + 1);
		context.fillStyle = color;
		context.fillText(text, x, y);
		context.textAlign = 'left';
	}

	drawSprite(context, entry, box, maxScale = 1) {
		const image = document.getElementById(entry.imageId);
		const [sx, sy, sw, sh] = getIdleFrame(entry);
		const scale = Math.min(box.width / sw, box.height / sh, maxScale);
		const width = Math.floor(sw * scale);
		const height = Math.floor(sh * scale);
		context.drawImage(
			image,
			sx,
			sy,
			sw,
			sh,
			Math.floor(box.x + (box.width - width) / 2),
			Math.floor(box.y + box.height - height),
			width,
			height
		);
	}

	drawBackground(context) {
		const gradient = context.createLinearGradient(0, 0, 0, SCENE_HEIGHT);
		gradient.addColorStop(0, '#1c1040');
		gradient.addColorStop(1, '#05050c');
		context.fillStyle = gradient;
		context.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);
	}

	drawHeader(context) {
		this.drawText(context, 'SELECT YOUR FIGHTER', SCENE_WIDTH / 2, 15, '#f8c800', 11);
		context.fillStyle = 'rgba(255, 255, 255, 0.1)';
		context.fillRect(MODE_BUTTON.x, MODE_BUTTON.y, MODE_BUTTON.width, MODE_BUTTON.height);
		this.drawText(
			context,
			`<  ${GameModeLabel[matchConfig.mode]}  >`,
			SCENE_WIDTH / 2,
			MODE_BUTTON.y + 10,
			'#ffffff',
			9
		);
	}

	drawGrid(context) {
		Roster.forEach((entry, index) => {
			const box = this.getTileBox(index);
			context.fillStyle = 'rgba(255, 255, 255, 0.08)';
			context.fillRect(box.x, box.y, box.width, box.height);
			this.drawSprite(context, entry, {
				x: box.x + 2,
				y: box.y + 2,
				width: box.width - 4,
				height: box.height - 4,
			});
		});

		this.cursors.forEach((cursor, player) => {
			const box = this.getTileBox(cursor);
			const inset = this.cursors[0] === this.cursors[1] ? player * 2 : 0;
			context.strokeStyle = PLAYER_COLORS[player];
			context.lineWidth = 2;
			context.strokeRect(
				box.x + inset,
				box.y + inset,
				box.width - inset * 2,
				box.height - inset * 2
			);
			const label = isCpuPlayer(player) ? 'CPU' : `P${player + 1}`;
			this.drawText(
				context,
				label,
				player === 0 ? box.x + 8 : box.x + box.width - 8,
				box.y + 9,
				PLAYER_COLORS[player],
				7
			);
		});
	}

	drawPanel(context, player) {
		const entry = Roster[this.cursors[player]];
		const x = PANEL_X[player];
		const box = { x, y: PANEL_Y, width: PANEL_SIZE, height: PANEL_SIZE };

		context.fillStyle = '#10101c';
		context.fillRect(box.x, box.y, box.width, box.height);

		const portrait = entry.portraitId && document.getElementById(entry.portraitId);
		if (portrait && portrait.complete && portrait.naturalWidth > 0) {
			context.save();
			if (player === 1) {
				// Face the opponent on the right-hand side.
				context.translate(box.x + box.width, box.y);
				context.scale(-1, 1);
				context.drawImage(portrait, 0, 0, box.width, box.height);
			} else {
				context.drawImage(portrait, box.x, box.y, box.width, box.height);
			}
			context.restore();
		} else {
			this.drawSprite(context, entry, { ...box, y: box.y + 2 });
		}

		context.strokeStyle = PLAYER_COLORS[player];
		context.lineWidth = 2;
		context.strokeRect(box.x, box.y, box.width, box.height);

		const label = isCpuPlayer(player) ? 'CPU' : `PLAYER ${player + 1}`;
		this.drawText(context, label, x + PANEL_SIZE / 2, PANEL_Y - 4, PLAYER_COLORS[player], 8);
		this.drawText(context, entry.name, x + PANEL_SIZE / 2, PANEL_Y + PANEL_SIZE + 12, entry.color, 11);
		if (entry.title) {
			this.drawText(context, entry.title, x + PANEL_SIZE / 2, PANEL_Y + PANEL_SIZE + 22, '#c8c8e8', 6);
		}
		if (entry.abilities?.length) {
			this.drawText(
				context,
				entry.abilities.join(' / '),
				x + PANEL_SIZE / 2,
				PANEL_Y + PANEL_SIZE + 31,
				'#ffe066',
				5
			);
		}
	}

	drawFooter(context) {
		context.fillStyle = this.blink ? '#f8c800' : '#c83000';
		context.fillRect(FIGHT_BUTTON.x, FIGHT_BUTTON.y, FIGHT_BUTTON.width, FIGHT_BUTTON.height);
		this.drawText(context, 'FIGHT!', SCENE_WIDTH / 2, FIGHT_BUTTON.y + 13, '#ffffff', 11);

		const hint = 'P1: WASD   P2: ARROWS   1/2/3 or M: MODE   R: RANDOM   SPACE: FIGHT';
		this.drawText(context, hint, SCENE_WIDTH / 2, 202, '#b0b0d0', 6);
		this.drawText(
			context,
			'MOUSE: LEFT-CLICK = P1, RIGHT-CLICK = P2',
			SCENE_WIDTH / 2,
			212,
			'#8080a0',
			6
		);
	}

	draw = (context) => {
		this.drawBackground(context);
		this.drawHeader(context);
		this.drawGrid(context);
		this.drawPanel(context, 0);
		this.drawPanel(context, 1);
		this.drawFooter(context);
	};
}
