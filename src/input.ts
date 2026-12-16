import { RaceInput } from './race';

export interface InputActions {
  onTogglePause: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onToggleWeather: () => void;
  onCycleTimeOfDay: () => void;
  onToggleSecretTurbo: () => void;
  onRestart: () => void;
  onStartFromKey: () => void;
  onToggleDismount: () => void;
  onInteract: () => void;
}

export class InputController {
  private readonly held = new Set<string>();
  private touchLeft = false;
  private touchRight = false;
  private touchPedal = false;
  private touchBrake = false;
  private touchSprint = false;
  private touchWheelie = false;
  private pendingHop = false;
  private pendingBell = false;

  constructor(actions: InputActions) {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) actions.onTogglePause();
        return;
      }
      if (e.code === 'KeyM') {
        if (!e.repeat) actions.onToggleMute();
        return;
      }
      if (e.code === 'KeyC') {
        if (!e.repeat) actions.onCycleCamera();
        return;
      }
      if (e.code === 'KeyT') {
        if (!e.repeat) actions.onToggleWeather();
        return;
      }
      if (e.code === 'KeyN') {
        if (!e.repeat) actions.onCycleTimeOfDay();
        return;
      }
      if (e.code === 'KeyB') {
        if (!e.repeat) this.pendingBell = true;
        return;
      }
      if (e.code === 'KeyF') {
        if (!e.repeat) actions.onToggleDismount();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat) {
        actions.onInteract();
      }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-') {
        if (!e.repeat) actions.onToggleSecretTurbo();
        return;
      }
      if (e.code === 'KeyR') {
        if (!e.repeat) actions.onRestart();
        return;
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        if (!(document.activeElement instanceof HTMLButtonElement)) {
          actions.onStartFromKey();
        }
      }
      if (e.code === 'Space' && document.activeElement instanceof HTMLButtonElement) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        this.pendingHop = true;
      }
      this.held.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.held.clear();
      this.touchLeft = false;
      this.touchRight = false;
      this.touchPedal = false;
      this.touchBrake = false;
      this.touchSprint = false;
      this.touchWheelie = false;
    });

    this.bindTouch('touch-left', (v) => (this.touchLeft = v));
    this.bindTouch('touch-right', (v) => (this.touchRight = v));
    this.bindTouch('touch-pedal', (v) => (this.touchPedal = v));
    this.bindTouch('touch-brake', (v) => (this.touchBrake = v));
    this.bindTouch('touch-sprint', (v) => (this.touchSprint = v));
    this.bindTouch('touch-wheelie', (v) => (this.touchWheelie = v));

    const hopBtn = document.getElementById('touch-hop');
    if (hopBtn) {
      hopBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.pendingHop = true;
      });
    }

    const bellBtn = document.getElementById('touch-bell');
    if (bellBtn) {
      bellBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.pendingBell = true;
      });
    }

    const dismountBtn = document.getElementById('touch-dismount');
    if (dismountBtn) {
      dismountBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        actions.onToggleDismount();
      });
    }

    const interactBtn = document.getElementById('touch-interact');
    if (interactBtn) {
      interactBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        actions.onInteract();
      });
    }
  }

  private bindTouch(id: string, setter: (v: boolean) => void): void {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      setter(true);
    });
    const end = (): void => setter(false);
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
  }

  sample(): RaceInput {
    const pedal =
      this.held.has('KeyW') || this.held.has('ArrowUp') || this.touchPedal;
    const brake =
      this.held.has('KeyS') || this.held.has('ArrowDown') || this.touchBrake;
    let steer = 0;
    if (this.held.has('KeyD') || this.held.has('ArrowRight') || this.touchRight) steer += 1;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft') || this.touchLeft) steer -= 1;
    const sprint =
      this.held.has('ShiftLeft') ||
      this.held.has('ShiftRight') ||
      this.touchSprint;
    const wheelie = this.held.has('KeyE') || this.touchWheelie;

    const hop = this.pendingHop;
    this.pendingHop = false;
    const bell = this.pendingBell;
    this.pendingBell = false;

    return { pedal, brake, steer, sprint, hop, bell, wheelie };
  }
}
