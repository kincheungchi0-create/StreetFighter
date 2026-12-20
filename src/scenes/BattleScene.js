import {
	SCENE_WIDTH,
	STAGE_MID_POINT,
	STAGE_PADDING,
} from '../constants/stage.js';
import {
	FighterAttackBaseData,
	FighterAttackStrength,
	FighterId,
	FighterState,
	FighterStruckDelay,
} from '../constants/fighter.js';
import { FRAME_TIME, GAME_SPEED } from '../constants/game.js';
import { Camera } from '../engine/Camera.js';
import { EntityList } from '../engine/EntityList.js';
import { Ken, Ryu } from '../entitites/fighters/index.js';
import {
	HeavyHitSplash,
	LightHitSplash,
	MediumHitSplash,
	Shadow,
} from '../entitites/fighters/shared/index.js';
import { Fireball } from '../entitites/fighters/special/Fireball.js';
import { FpsCounter } from '../entitites/overlays/FpsCounter.js';
import { StatusBar } from '../entitites/overlays/StatusBar.js';
import { pickRandomStage } from '../entitites/stage/CustomStages.js';
import { gameState, resetGameState } from '../states/gameState.js';
import { StartScene } from './StartScene.js';
import { SelectScene } from './SelectScene.js';
import { getRosterEntry, Roster } from '../config/roster.js';
import {
	GameMode,
	GameModeLabel,
	isCpuPlayer,
	matchConfig,
} from '../states/matchConfig.js';
import { CpuController } from '../engine/CpuController.js';
import { setCpuControlled } from '../engine/InputHandler.js';
import { playVoice, preloadFighterVoices } from '../engine/SoundHandler.js';

export class BattleScene {
	image = document.getElementById('Winner');
	fighters = [];
	camera = undefined;
	shadows = [];
	FighterDrawOrder = [0, 1];
	hurtTimer = 0;
	battleEnded = false;
	winnerId = undefined;
	cpuControllers = [];
	leaving = false;
	timers = [];

	constructor(changeScene) {
		this.changeScene = changeScene;
		const chosenStage = pickRandomStage();
		this.stageName = chosenStage.name;
		this.stage = new chosenStage.StageClass();
		this.entities = new EntityList();
		resetGameState();
		gameState.fighters.forEach(({ id }) => preloadFighterVoices(id));
		this.overlays = [
			new StatusBar(this.fighters, this.onTimeEnd),
			new FpsCounter(),
		];
		this.startRound();
		playVoice('announcer_fight', 0.9);
		window.addEventListener('keydown', this.handleKeyDown);
	}

	schedule = (fn, delayMs) => {
		const id = setTimeout(fn, delayMs);
		this.timers.push(id);
		return id;
	};

	handleKeyDown = (event) => {
		if (event.code !== 'Escape') return;
		this.leaveTo(SelectScene);
	};

	leaveTo = (SceneClass) => {
		if (this.leaving) return;
		this.leaving = true;
		this.timers.forEach((id) => clearTimeout(id));
		this.timers = [];
		window.removeEventListener('keydown', this.handleKeyDown);
		setCpuControlled(0, false);
		setCpuControlled(1, false);
		this.changeScene(SceneClass);
	};

	getFighterClass = (id) => getRosterEntry(id).FighterClass;

	getFighterEntitiy = (id, index) => {
		const FighterClass = this.getFighterClass(id);
		return new FighterClass(index, this.handleAttackHit, this.entities);
	};

	getFighterEntities = () => {
		const fighterEntities = gameState.fighters.map(({ id }, index) => {
			const fighterEntity = this.getFighterEntitiy(id, index);
			gameState.fighters[index].instance = fighterEntity;
			return fighterEntity;
		});

		fighterEntities[0].opponent = fighterEntities[1];
		fighterEntities[1].opponent = fighterEntities[0];

		return fighterEntities;
	};

	updateFighters = (time, context) => {
		this.fighters.map((fighter) => {
			if (this.hurtTimer > time.previous) {
				fighter.updateHurtShake(time, this.hurtTimer);
			} else fighter.update(time, this.camera);
		});
	};

	getHitSplashClass = (strength) => {
		switch (strength) {
			case FighterAttackStrength.LIGHT:
				return LightHitSplash;
			case FighterAttackStrength.MEDIUM:
				return MediumHitSplash;
			case FighterAttackStrength.HEAVY:
				return HeavyHitSplash;
			default:
				return new Error('Invalid Strength Splash requested');
		}
	};

	handleAttackHit = (time, playerId, opponentId, position, strength) => {
		this.FighterDrawOrder = [opponentId, playerId];
		gameState.fighters[playerId].score += FighterAttackBaseData[strength].score;

		const attacker = this.fighters[playerId];
		const defender = this.fighters[opponentId];
		let damage = FighterAttackBaseData[strength].damage;
		if (attacker?.getDamageMultiplier) {
			damage = Math.round(damage * attacker.getDamageMultiplier());
		}
		if (defender?.getDefenseMultiplier) {
			damage = Math.round(damage * defender.getDefenseMultiplier());
		}

		gameState.fighters[opponentId].hitPoints -= damage;

		const HitSplashClass = this.getHitSplashClass(strength);

		if (gameState.fighters[opponentId].hitPoints <= 0) {
			this.fighters[opponentId].changeState(FighterState.KO, time);
		}

		this.fighters[opponentId].direction =
			this.fighters[playerId].direction * -1;

		position &&
			this.entities.add(HitSplashClass, position.x, position.y, playerId);

		this.hurtTimer = time.previous + FighterStruckDelay * FRAME_TIME;
	};

	updateShadows = (time) => {
		this.shadows.map((shadow) => shadow.update(time));
	};

	startRound = () => {
		this.fighters = this.getFighterEntities();
		this.camera = new Camera(
			STAGE_PADDING + STAGE_MID_POINT - SCENE_WIDTH / 2,
			16,
			this.fighters
		);

		this.shadows = this.fighters.map((fighter) => new Shadow(fighter));

		this.cpuControllers = this.fighters.map((fighter, index) => {
			const cpu = isCpuPlayer(index);
			setCpuControlled(index, cpu);
			return cpu ? new CpuController(fighter) : undefined;
		});
	};

	updateCpuControllers = (time) => {
		this.cpuControllers.forEach((controller) => controller?.update(time));
	};

	playEndVoices = (winnerIndex) => {
		const loserIndex = 1 - winnerIndex;
		const winnerKey = gameState.fighters[winnerIndex]?.id?.toLowerCase();
		const loserKey = gameState.fighters[loserIndex]?.id?.toLowerCase();
		playVoice('announcer_ko', 0.95);
		if (loserKey) this.schedule(() => playVoice(`${loserKey}_ko`, 0.9), 850);
		if (winnerKey) this.schedule(() => playVoice(`${winnerKey}_victory`, 0.95), 2200);
	};

	goToStartScene = () => {
		this.schedule(() => {
			if (matchConfig.mode === GameMode.CVC) {
				// Attract mode: keep CPU battles going with random fighters & a fresh random stage.
				const first = Roster[Math.floor(Math.random() * Roster.length)];
				const others = Roster.filter((entry) => entry !== first);
				const second = others[Math.floor(Math.random() * others.length)];
				matchConfig.fighters = [first.id, second.id];
				this.leaveTo(BattleScene);
			} else this.leaveTo(SelectScene);
		}, 6000);
	};

	drawWinnerText = (context, id) => {
		const winnerFighterId = gameState.fighters[id]?.id;
		if (winnerFighterId === FighterId.RYU || winnerFighterId === FighterId.KEN) {
			const row = winnerFighterId === FighterId.RYU ? 0 : 1;
			context.drawImage(this.image, 0, 11 * row, 70, 9, 120, 60, 140, 30);
			return;
		}
		const name = getRosterEntry(winnerFighterId).name;
		const text = `${name} WINS`;
		context.font = 'bold 20px Arial';
		context.textAlign = 'center';
		context.fillStyle = '#002888';
		context.fillText(text, SCENE_WIDTH / 2 + 2, 84);
		context.fillStyle = '#f8a820';
		context.fillText(text, SCENE_WIDTH / 2, 82);
		context.textAlign = 'left';
	};

	onTimeEnd = (time) => {
		if (this.battleEnded) return;
		this.battleEnded = true;
		if (gameState.fighters[0].hitPoints >= gameState.fighters[1].hitPoints) {
			this.fighters[0].victory = true;
			this.fighters[1].changeState(FighterState.KO, time);
			this.winnerId = 0;
		} else {
			this.fighters[1].victory = true;
			this.fighters[0].changeState(FighterState.KO, time);
			this.winnerId = 1;
		}
		this.playEndVoices(this.winnerId);
		this.goToStartScene();
	};

	updateOverlays = (time) => {
		this.overlays.map((overlay) => overlay.update(time));
	};

	updateFighterHP = (time) => {
		gameState.fighters.map((fighter, index) => {
			if (fighter.hitPoints <= 0 && !this.battleEnded) {
				this.fighters[index].opponent.victory = true;
				this.winnerId = 1 - index;
				this.battleEnded = true;
				this.playEndVoices(this.winnerId);
				this.goToStartScene();
			}
		});
	};

	update = (time) => {
		if (this.leaving) return;
		this.updateCpuControllers(time);
		this.updateFighters(time);
		this.updateShadows(time);
		this.stage.update(time);
		this.entities.update(time, this.camera);
		this.camera.update(time);
		this.updateOverlays(time);
		this.updateFighterHP(time);
	};

	drawFighters(context) {
		this.FighterDrawOrder.map((id) =>
			this.fighters[id].draw(context, this.camera)
		);
	}

	drawShadows(context) {
		this.shadows.map((shadow) => shadow.draw(context, this.camera));
	}

	drawOverlays(context) {
		this.overlays.map((overlay) => overlay.draw(context, this.camera));
		if (this.winnerId !== undefined) {
			this.drawWinnerText(context, this.winnerId);
		}
		this.drawModeLabel(context);
	}

	drawModeLabel(context) {
		const text = `${this.stageName}  |  ${GameModeLabel[matchConfig.mode]}  |  ESC: MENU`;
		context.font = '7px Arial';
		context.textAlign = 'center';
		context.fillStyle = 'rgba(0, 0, 0, 0.7)';
		context.fillText(text, 192, 219);
		context.fillStyle = '#f8f8f8';
		context.fillText(text, 191, 218);
		context.textAlign = 'left';
	}

	draw = (context) => {
		this.stage.drawBackground(context, this.camera);
		this.drawShadows(context);
		this.drawFighters(context);
		this.entities.draw(context, this.camera);
		this.stage.drawForeground(context, this.camera);
		this.drawOverlays(context);
	};
}
