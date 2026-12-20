import { GLOBAL_VOLUME } from '../constants/sounds.js';

const voiceCache = new Map();

export const playSound = (sound, volume = GLOBAL_VOLUME) => {
	if (!sound) return;
	sound.volume = Math.max(0, Math.min(1, volume));
	if (
		!sound.paused &&
		sound.currentTime > 0 &&
		!sound.ended &&
		sound.readyState > sound.HAVE_CURRENT_DATA
	) {
		sound.currentTime = 0;
	}
	const promise = sound.play();
	if (promise && typeof promise.catch === 'function') {
		promise.catch(() => {});
	}
};

export const stopSound = (sound) => {
	if (!sound) return;
	sound.pause();
	sound.currentTime = 0;
};

const getVoiceAudio = (key) => {
	if (!voiceCache.has(key)) {
		const audio = new Audio(`./public/sounds/voices/${key}.mp3`);
		audio.preload = 'auto';
		voiceCache.set(key, audio);
	}
	return voiceCache.get(key);
};

export const preloadFighterVoices = (fighterId) => {
	const base = fighterId.toLowerCase();
	['special1', 'special2', 'ko', 'victory'].forEach((clip) => {
		getVoiceAudio(`${base}_${clip}`);
	});
};

export const playVoice = (key, volume = 0.95) => {
	playSound(getVoiceAudio(key), volume);
};
