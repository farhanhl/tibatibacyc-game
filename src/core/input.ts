import { RaceInput } from '../modes/race/race';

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
  onInteract: () => boolean | void;
}

export class InputController {
  private readonly held = new Set<string>();
  private joyPointerId: number | null = null;
  private joyX = 0;
  private joyY = 0;
  private joyEl: HTMLElement | null = null;
  private joyKnobEl: HTMLElement | null = null;
  private readonly touchButtons: HTMLElement[] = [];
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
      if (e.code === 'KeyB' || e.code === 'KeyH') {
        if (!e.repeat) this.pendingBell = true;
        return;
      }
      if (e.code === 'KeyF') {
        if (!e.repeat) actions.onToggleDismount();
        return;
      }
      if (e.code === 'KeyE') {
        if (!e.repeat && actions.onInteract() === true) {
          return;
        }
        if (e.repeat && !this.held.has('KeyE')) {
          return;
        }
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
      this.resetJoy();
      this.touchSprint = false;
      this.touchWheelie = false;
      for (const btn of this.touchButtons) {
        btn.classList.remove('pressed');
      }
    });

    this.bindJoystick();
    this.bindTouch('touch-sprint', (v) => (this.touchSprint = v));
    this.bindTouch('touch-wheelie', (v) => (this.touchWheelie = v));

    this.bindTap('touch-hop', () => {
      this.pendingHop = true;
    });
    this.bindTap('touch-bell', () => {
      this.pendingBell = true;
    });
    this.bindTap('touch-dismount', () => {
      actions.onToggleDismount();
    });
    this.bindTap('touch-interact', () => {
      actions.onInteract();
    });
  }

  private bindJoystick(): void {
    this.joyEl = document.getElementById('touch-joystick');
    this.joyKnobEl = document.getElementById('touch-joystick-knob');
    const joy = this.joyEl;
    if (!joy) return;

    const updateJoy = (clientX: number, clientY: number): void => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(24, rect.width * 0.36);
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        const s = maxR / dist;
        dx *= s;
        dy *= s;
      }
      this.joyX = dx / maxR;
      this.joyY = dy / maxR;
      if (this.joyKnobEl) {
        this.joyKnobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }
    };

    joy.addEventListener('pointerdown', (e) => {
      if (this.joyPointerId !== null) return;
      e.preventDefault();
      this.joyPointerId = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      joy.classList.add('active');
      updateJoy(e.clientX, e.clientY);
    });

    joy.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });

    const endJoy = (e: PointerEvent): void => {
      if (e.pointerId !== this.joyPointerId) return;
      this.resetJoy();
    };
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);
    joy.addEventListener('lostpointercapture', endJoy);
  }

  private resetJoy(): void {
    this.joyPointerId = null;
    this.joyX = 0;
    this.joyY = 0;
    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = 'translate3d(0, 0, 0)';
    }
    this.joyEl?.classList.remove('active');
  }

  private bindTap(id: string, onTap: () => void): void {
    const btn = document.getElementById(id);
    if (!btn) return;
    this.touchButtons.push(btn);
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('pressed');
      onTap();
    });
    const clear = (): void => btn.classList.remove('pressed');
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointercancel', clear);
    btn.addEventListener('pointerleave', clear);
  }

  setTouchWheelie(val: boolean): void {
    this.touchWheelie = val;
  }

  clearPending(): void {
    this.pendingHop = false;
    this.pendingBell = false;
  }

  private bindTouch(id: string, setter: (v: boolean) => void): void {
    const btn = document.getElementById(id);
    if (!btn) return;
    this.touchButtons.push(btn);
    let activePid: number | null = null;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePid = e.pointerId;
      btn.setPointerCapture(e.pointerId);
      btn.classList.add('pressed');
      setter(true);
    });
    const end = (e: PointerEvent): void => {
      if (activePid !== null && e.pointerId !== activePid) return;
      activePid = null;
      btn.classList.remove('pressed');
      setter(false);
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
  }

  sample(): RaceInput {
    const deadX = 0.12;
    const absJX = Math.abs(this.joyX);
    const joySteer =
      absJX > deadX ? Math.sign(this.joyX) * ((absJX - deadX) / (1 - deadX)) : 0;
    const joyPedal = this.joyY < -0.22;
    const joyBrake = this.joyY > 0.38;

    const sprint =
      this.held.has('ShiftLeft') ||
      this.held.has('ShiftRight') ||
      this.touchSprint;
    const pedal =
      this.held.has('KeyW') ||
      this.held.has('ArrowUp') ||
      this.touchSprint ||
      joyPedal;
    const brake =
      this.held.has('KeyS') ||
      this.held.has('ArrowDown') ||
      joyBrake;

    let keySteer = 0;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) keySteer += 1;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) keySteer -= 1;
    const steer = Math.max(-1, Math.min(1, keySteer + joySteer));

    const wheelie = this.held.has('KeyE') || this.touchWheelie;

    const hop = this.pendingHop;
    this.pendingHop = false;
    const bell = this.pendingBell;
    this.pendingBell = false;

    return { pedal, brake, steer, sprint, hop, bell, wheelie };
  }
}
