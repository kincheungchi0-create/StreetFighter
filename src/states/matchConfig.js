import { FighterId } from '../constants/fighter.js';

export const GameMode = {
	PVP: 'pvp',
	PVC: 'pvc',
	CVC: 'cvc',
};

export const GameModeLabel = {
	[GameMode.PVP]: 'P1 VS P2',
	[GameMode.PVC]: 'P1 VS CPU',
	[GameMode.CVC]: 'CPU VS CPU',
};

export const GameModeOrder = [GameMode.PVP, GameMode.PVC, GameMode.CVC];

export const matchConfig = {
	mode: GameMode.CVC,
	fighters: [FighterId.KAZE, FighterId.TITAN],
};

export const isCpuPlayer = (index) =>
	matchConfig.mode === GameMode.CVC ||
	(matchConfig.mode === GameMode.PVC && index === 1);
