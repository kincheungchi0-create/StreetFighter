import { CONTROLLER_DEADZONE, controls } from '../config/controls.js';
import { Control } from '../constants/controls.js';
import { FighterDirection } from '../constants/fighter.js';

const mappedButtons = new Set(
	controls.map(({ gamepad }) => Object.values(gamepad)).flat()
);
const heldGamepadButtons = [new Set(), new Set()];
const pressedGamepadButtons = [new Set(), new Set()];

const gamepadThumbstickAxes = [
	{
		x: 0,
		y: 0,
	},
	{
		x: 0,
		y: 0,
	},
];

const heldKeys = new Set();
const pressedKeys = new Set();

// ---- CPU / virtual controls -------------------------------------------
// When a player is CPU controlled, all input queries for that player read
// from these virtual sets (written by CpuController) instead of hardware.
const cpuControlled = [false, false];
let virtualHeld = [new Set(), new Set()];
const virtualPressed = [new Set(), new Set()];
const virtualPressedControlHistory = [new Set(), new Set()];

export const setCpuControlled = (id, value) => {
	cpuControlled[id] = value;
	virtualHeld[id] = new Set();
	virtualPressed[id].clear();
	virtualPressedControlHistory[id].clear();
};

export const isCpuControlled = (id) => cpuControlled[id];

export const setVirtualControls = (id, controlSet) => {
	for (const code of virtualHeld[id]) {
		if (controlSet.has(code)) continue;
		virtualPressed[id].delete(code);
		virtualPressedControlHistory[id].delete(code);
	}
	virtualHeld[id] = new Set(controlSet);
};

const isVirtualPressed = (id, code, forControlHistory) => {
	const pressed = forControlHistory
		? virtualPressedControlHistory[id]
		: virtualPressed[id];
	if (virtualHeld[id].has(code) && !pressed.has(code)) {
		pressed.add(code);
		return true;
	}
	return false;
};

// A single human playing against the CPU may use either keyboard layout.
const keyboardMapsFor = (id) =>
	cpuControlled[1 - id] && !cpuControlled[id]
		? [controls[id].keyboard, controls[1 - id].keyboard]
		: [controls[id].keyboard];

const isKeyboardHeld = (id, code) =>
	keyboardMapsFor(id).some((keyboard) => heldKeys.has(keyboard[code]));
const pressedKeysControlHistory = [new Set(), new Set()];
const mappedKeys = controls
	.map(({ keyboard }) => Object.values(keyboard))
	.flat();

const isButtonPressed = (id, code) => {
	if (
		heldGamepadButtons[id].has(code) &&
		!pressedGamepadButtons[id].has(code)
	) {
		pressedGamepadButtons[id].add(code);
		return true;
	}
	return false;
};

const isPressed = (code) => {
	if (heldKeys.has(code) && !pressedKeys.has(code)) {
		pressedKeys.add(code);
		return true;
	}
	return false;
};

const isPressedControlHistory = (id, code) => {
	const controlButtonId = controls[id].gamepad[code];
	for (const keyboard of keyboardMapsFor(id)) {
		const controlKeyId = keyboard[code];
		if (
			heldKeys.has(controlKeyId) &&
			!pressedKeysControlHistory[id].has(controlKeyId)
		) {
			pressedKeysControlHistory[id].add(controlKeyId);
			return true;
		}
	}
	if (
		heldGamepadButtons[id].has(controlButtonId) &&
		!pressedKeysControlHistory[id].has(controlButtonId)
	) {
		pressedKeysControlHistory[id].add(controlButtonId);
		return true;
	}
	return false;
};

const handleKeyDown = (event) => {
	if (!mappedKeys.includes(event.code)) return;
	event.preventDefault();
	if (!heldKeys.has(event.code)) {
		heldKeys.add(event.code);
	}
};

const handleKeyUp = (event) => {
	event.preventDefault();
	if (heldKeys.has(event.code)) {
		heldKeys.delete(event.code);
		pressedKeys.delete(event.code);
		pressedKeysControlHistory[0].delete(event.code);
		pressedKeysControlHistory[1].delete(event.code);
	}
};

export const registerKeyboardEvents = () => {
	window.addEventListener('keydown', handleKeyDown);
	window.addEventListener('keyup', handleKeyUp);
};

const handleGamepadConnected = (event) => {
	const gamepad = event.gamepad;
	console.log(
		`gamepad named ${gamepad.id} connected for player ${gamepad.index + 1}`
	);
};

const handleGamepadDisconnected = (event) => {
	const gamepad = event.gamepad;
	console.log(
		`gamepad named ${gamepad.id} disconnected for player ${gamepad.index + 1}`
	);
};

const updateGamepadButtons = (gamePadIndex, gamePad) => {
	if (!gamePad) return;
	gamePad.buttons.forEach((button, index) => {
		if (!mappedButtons.has(index)) return;
		if (button.pressed) {
			heldGamepadButtons[gamePadIndex].add(index);
		} else {
			heldGamepadButtons[gamePadIndex].delete(index);
			pressedGamepadButtons[gamePadIndex].delete(index);
			pressedKeysControlHistory[gamePadIndex].delete(index);
		}
	});
};

const updateGamepadAxes = (gamePadIndex, gamePad) => {
	if (!gamePad) return;
	gamepadThumbstickAxes[gamePadIndex].x = gamePad.axes[0];
	gamepadThumbstickAxes[gamePadIndex].y = gamePad.axes[1];
};

export const updateGamePads = () => {
	const gamepadList = navigator.getGamepads();

	for (const [gamePadIndex, gamePad] of gamepadList.entries()) {
		updateGamepadButtons(gamePadIndex, gamePad);
		updateGamepadAxes(gamePadIndex, gamePad);
	}
};

export const registerGamepadEvents = () => {
	window.addEventListener('gamepadconnected', handleGamepadConnected);
	window.addEventListener('gamepaddisconnected', handleGamepadDisconnected);
};

export const isLeft = (id) => {
	if (cpuControlled[id]) return virtualHeld[id].has(Control.LEFT);
	if (gamepadThumbstickAxes[id].x < -1 * CONTROLLER_DEADZONE) return true;
	return (
		isKeyboardHeld(id, Control.LEFT) ||
		heldGamepadButtons[id].has(controls[id].gamepad[Control.LEFT])
	);
};

export const isUp = (id) => {
	if (cpuControlled[id]) return virtualHeld[id].has(Control.UP);
	if (gamepadThumbstickAxes[id].y < -1 * CONTROLLER_DEADZONE) return true;

	return (
		isKeyboardHeld(id, Control.UP) ||
		heldGamepadButtons[id].has(controls[id].gamepad[Control.UP])
	);
};

export const isRight = (id) => {
	if (cpuControlled[id]) return virtualHeld[id].has(Control.RIGHT);
	if (gamepadThumbstickAxes[id].x > CONTROLLER_DEADZONE) return true;

	return (
		isKeyboardHeld(id, Control.RIGHT) ||
		heldGamepadButtons[id].has(controls[id].gamepad[Control.RIGHT])
	);
};

export const isDown = (id) => {
	if (cpuControlled[id]) return virtualHeld[id].has(Control.DOWN);
	if (gamepadThumbstickAxes[id].y > CONTROLLER_DEADZONE) return true;

	return (
		isKeyboardHeld(id, Control.DOWN) ||
		heldGamepadButtons[id].has(controls[id].gamepad[Control.DOWN])
	);
};

export const isForward = (id, direction) => {
	return direction === FighterDirection.RIGHT ? isRight(id) : isLeft(id);
};

export const isBackward = (id, direction) => {
	return direction === FighterDirection.RIGHT ? isLeft(id) : isRight(id);
};

export const isIdle = (id) =>
	isUp(id) || isDown(id) || isLeft(id) || isRight(id);

export const isKeyPressed = (id, code, forControlHistory) => {
	if (cpuControlled[id]) return isVirtualPressed(id, code, forControlHistory);
	if (forControlHistory) return isPressedControlHistory(id, code);

	return (
		isButtonPressed(id, controls[id].gamepad[code]) ||
		keyboardMapsFor(id).some((keyboard) => isPressed(keyboard[code]))
	);
};

export const isLightPunch = (id, forControlHistory = false) => {
	return isKeyPressed(id, Control.LIGHT_PUNCH, forControlHistory);
};
export const isMediumPunch = (id, forControlHistory = false) => {
	return isKeyPressed(id, Control.MEDIUM_PUNCH, forControlHistory);
};
export const isHeavyPunch = (id, forControlHistory = false) => {
	return isKeyPressed(id, Control.HEAVY_PUNCH, forControlHistory);
};

export const isLightKick = (id, forControlHistory = false) => {
	return isKeyPressed(id, Control.LIGHT_KICK, forControlHistory);
};
export const isMediumKick = (id, forControlHistory = false) => {
	return isKeyPressed(id, Control.MEDIUM_KICK, forControlHistory);
};
export const isHeavyKick = (id, forControlHistory = false) => {
	return isKeyPressed(id, Control.HEAVY_KICK, forControlHistory);
};
