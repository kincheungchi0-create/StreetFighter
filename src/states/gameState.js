import { FighterId } from '../constants/fighter.js';
import { matchConfig } from './matchConfig.js';
import { createDefaultFighterState } from './fighterState.js';

export var gameState = {
	fighters: [
		createDefaultFighterState(FighterId.RYU),
		createDefaultFighterState(FighterId.KEN),
	],
};

export const resetGameState = () => {
	gameState = {
		fighters: matchConfig.fighters.map((id) => createDefaultFighterState(id)),
	};
};
