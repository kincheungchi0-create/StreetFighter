import { FighterId } from '../constants/fighter.js';
import { Ken } from '../entitites/fighters/Ken.js';
import { Ryu } from '../entitites/fighters/Ryu.js';
import { createCustomFighterClass } from '../entitites/fighters/CustomFighter.js';
import { customSpriteData } from '../entitites/fighters/customSpriteData.js';

const Kaze = createCustomFighterClass({
	voiceKey: 'kaze',
	imageId: 'KazeImage',
	sprites: customSpriteData.kaze,
	ability: 'ninja',
	stats: {
		walkForward: 235,
		walkBackward: -170,
		jumpForward: 200,
		jumpBackward: -200,
		jump: -455,
		gravity: 1050,
	},
});

const Mei = createCustomFighterClass({
	voiceKey: 'mei',
	imageId: 'MeiImage',
	sprites: customSpriteData.mei,
	ability: 'acrobat',
	stats: {
		walkForward: 215,
		walkBackward: -155,
		jumpForward: 195,
		jumpBackward: -195,
		jump: -470,
		gravity: 930,
	},
});

const Titan = createCustomFighterClass({
	voiceKey: 'titan',
	imageId: 'TitanImage',
	sprites: customSpriteData.titan,
	ability: 'juggernaut',
	stats: {
		walkForward: 138,
		walkBackward: -96,
		jumpForward: 140,
		jumpBackward: -145,
		jump: -380,
		gravity: 1120,
	},
});

const Ashura = createCustomFighterClass({
	voiceKey: 'ashura',
	imageId: 'AshuraImage',
	sprites: customSpriteData.ashura,
	ability: 'wrath',
	stats: {
		walkForward: 192,
		walkBackward: -135,
		jumpForward: 180,
		jumpBackward: -185,
		jump: -435,
		gravity: 1000,
	},
});

export const Roster = [
	{
		id: FighterId.RYU,
		name: 'RYU',
		title: 'WANDERING WARRIOR',
		abilities: ['HADOUKEN', 'SHORYUKEN'],
		FighterClass: Ryu,
		imageId: 'RyuImage',
		idleFrame: [75, 14, 60, 89],
		color: '#f8f8f8',
	},
	{
		id: FighterId.KEN,
		name: 'KEN',
		title: 'FLAMING RIVAL',
		abilities: ['HADOUKEN', 'FIRE SHORYUKEN'],
		FighterClass: Ken,
		imageId: 'KenImage',
		idleFrame: [346, 688, 60, 89],
		color: '#f84000',
	},
	{
		id: FighterId.KAZE,
		name: 'KAZE',
		title: 'SHADOW NINJA',
		abilities: ['SHURIKEN FAN', 'SHADOW BLINK'],
		FighterClass: Kaze,
		imageId: 'KazeImage',
		portraitId: 'KazePortrait',
		idleFrame: customSpriteData.kaze.idle[0],
		color: '#e83048',
	},
	{
		id: FighterId.MEI,
		name: 'MEI',
		title: 'JADE ACROBAT',
		abilities: ['DOUBLE JUMP', 'CYCLONE KICK'],
		FighterClass: Mei,
		imageId: 'MeiImage',
		portraitId: 'MeiPortrait',
		idleFrame: customSpriteData.mei.idle[0],
		color: '#38e88c',
	},
	{
		id: FighterId.TITAN,
		name: 'TITAN',
		title: 'CYBER BRAWLER',
		abilities: ['SUPER ARMOR', 'PLASMA / CHARGE'],
		FighterClass: Titan,
		imageId: 'TitanImage',
		portraitId: 'TitanPortrait',
		idleFrame: customSpriteData.titan.idle[0],
		color: '#48e0ff',
	},
	{
		id: FighterId.ASHURA,
		name: 'ASHURA',
		title: 'FLAME MONK',
		abilities: ['INFERNO WAVE', 'WRATH + TIGER KNEE'],
		FighterClass: Ashura,
		imageId: 'AshuraImage',
		portraitId: 'AshuraPortrait',
		idleFrame: customSpriteData.ashura.idle[0],
		color: '#ff9820',
	},
];

export const getRosterEntry = (id) =>
	Roster.find((entry) => entry.id === id) ?? Roster[0];

export const getIdleFrame = (entry) => entry.idleFrame;
