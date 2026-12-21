import { TranslationKey, t } from '../core/i18n';

export const HANA_IMAGE_PATHS: readonly string[] = [
  './assets/images/hana-welcoming.png',
  './assets/images/hana-wink.png',
  './assets/images/hana-pointing.png',
  './assets/images/hana-excited.png',
  './assets/images/hana-explaining.png',
  './assets/images/hana-thinking.png',
  './assets/images/hana-surprised.png',
];

const ONBOARDING_DONE_KEY = 'tibatiba_onboarding_done_v1';
const TYPEWRITER_INTERVAL_MS = 26;

interface OnboardingStep {
  image: string;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  linkUrl?: string;
  linkLabelKey?: TranslationKey;
}

const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    image: './assets/images/hana-welcoming.png',
    titleKey: 'onb_s1_title',
    bodyKey: 'onb_s1_body',
  },
  {
    image: './assets/images/hana-wink.png',
    titleKey: 'onb_s2_title',
    bodyKey: 'onb_s2_body',
    linkUrl: 'https://farhanhl.vercel.app/',
    linkLabelKey: 'onb_dev_link_label',
  },
  {
    image: './assets/images/hana-pointing.png',
    titleKey: 'onb_s3_title',
    bodyKey: 'onb_s3_body',
  },
  {
    image: './assets/images/hana-excited.png',
    titleKey: 'onb_s4_title',
    bodyKey: 'onb_s4_body',
  },
  {
    image: './assets/images/hana-explaining.png',
    titleKey: 'onb_s5_title',
    bodyKey: 'onb_s5_body',
  },
  {
    image: './assets/images/hana-pointing.png',
    titleKey: 'onb_s6_title',
    bodyKey: 'onb_s6_body',
  },
  {
    image: './assets/images/hana-thinking.png',
    titleKey: 'onb_s7_title',
    bodyKey: 'onb_s7_body',
  },
  {
    image: './assets/images/hana-surprised.png',
    titleKey: 'onb_s8_title',
    bodyKey: 'onb_s8_body',
  },
  {
    image: './assets/images/hana-welcoming.png',
    titleKey: 'onb_s9_title',
    bodyKey: 'onb_s9_body',
  },
  {
    image: './assets/images/hana-excited.png',
    titleKey: 'onb_s10_title',
    bodyKey: 'onb_s10_body',
  },
];

export function hasCompletedOnboarding(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(): void {
  try {
    window.localStorage.setItem(ONBOARDING_DONE_KEY, '1');
  } catch {
    // ignore storage failures in private browsing
  }
}

export interface HanaOnboardingCallbacks {
  onStartTypingSound: () => void;
  onStopTypingSound: () => void;
  onClickSound: () => void;
  onUnlockAudio: () => void;
  onClose?: () => void;
}

export class HanaOnboarding {
  private readonly overlayEl: HTMLElement | null;
  private readonly portraitEl: HTMLImageElement | null;
  private readonly bubbleEl: HTMLElement | null;
  private readonly progressEl: HTMLElement | null;
  private readonly titleEl: HTMLElement | null;
  private readonly textEl: HTMLElement | null;
  private readonly linkRowEl: HTMLElement | null;
  private readonly devLinkEl: HTMLAnchorElement | null;
  private readonly devLinkLabelEl: HTMLElement | null;
  private readonly hintEl: HTMLElement | null;
  private readonly skipBtn: HTMLButtonElement | null;
  private readonly prevBtn: HTMLButtonElement | null;
  private readonly nextBtn: HTMLButtonElement | null;

  private readonly callbacks: HanaOnboardingCallbacks;
  private stepIndex = 0;
  private fullText = '';
  private charIndex = 0;
  private isTyping = false;
  private typingTimer: number | null = null;
  private preloaded = false;
  private listenersBound = false;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUnlockAudio();
      this.callbacks.onClickSound();
      this.close(true);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const active = document.activeElement as HTMLElement | null;
      // Let anchor links or Skip/Back buttons handle their own Enter/Space natively.
      if (
        active &&
        (active === this.devLinkEl || active === this.skipBtn || active === this.prevBtn)
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUnlockAudio();
      this.advanceOrCompleteTyping();
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden && this.isTyping) {
      this.callbacks.onStopTypingSound();
    } else if (!document.hidden && this.isOpen() && this.isTyping) {
      this.callbacks.onStartTypingSound();
    }
  };

  constructor(callbacks: HanaOnboardingCallbacks) {
    this.callbacks = callbacks;
    this.overlayEl = document.getElementById('onboarding-overlay');
    this.portraitEl = document.getElementById('onboarding-portrait') as HTMLImageElement | null;
    this.bubbleEl = this.overlayEl?.querySelector('.onboarding-bubble') ?? null;
    this.progressEl = document.getElementById('onboarding-progress');
    this.titleEl = document.getElementById('onboarding-title');
    this.textEl = document.getElementById('onboarding-text');
    this.linkRowEl = document.getElementById('onboarding-link-row');
    this.devLinkEl = document.getElementById('onboarding-dev-link') as HTMLAnchorElement | null;
    this.devLinkLabelEl = document.getElementById('onboarding-dev-link-label');
    this.hintEl = document.getElementById('onboarding-hint');
    this.skipBtn = document.getElementById('onboarding-skip-btn') as HTMLButtonElement | null;
    this.prevBtn = document.getElementById('onboarding-prev-btn') as HTMLButtonElement | null;
    this.nextBtn = document.getElementById('onboarding-next-btn') as HTMLButtonElement | null;

    this.bindDomEvents();
  }

  private bindDomEvents(): void {
    if (!this.overlayEl) return;

    this.skipBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUnlockAudio();
      this.close(true);
    });

    this.prevBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUnlockAudio();
      if (this.stepIndex > 0) {
        this.renderStep(this.stepIndex - 1, true);
      }
    });

    this.nextBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUnlockAudio();
      this.advanceOrCompleteTyping();
    });

    this.devLinkEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUnlockAudio();
    });

    this.bubbleEl?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a')) return;
      this.callbacks.onUnlockAudio();
      this.callbacks.onClickSound();
      this.advanceOrCompleteTyping();
    });
  }

  private preloadImages(): void {
    if (this.preloaded) return;
    this.preloaded = true;
    for (const src of HANA_IMAGE_PATHS) {
      const img = new Image();
      img.src = src;
    }
  }

  isOpen(): boolean {
    return Boolean(this.overlayEl && !this.overlayEl.hidden);
  }

  open(force = false): void {
    if (!this.overlayEl) return;
    if (!force && hasCompletedOnboarding()) return;

    this.preloadImages();
    this.overlayEl.hidden = false;

    if (!this.listenersBound) {
      window.addEventListener('keydown', this.handleKeyDown, true);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.listenersBound = true;
    }

    this.renderStep(0, true);
    this.nextBtn?.focus();
  }

  close(markDone = true): void {
    this.clearTypingTimer();
    this.isTyping = false;
    this.bubbleEl?.classList.remove('is-typing');
    this.callbacks.onStopTypingSound();

    if (this.listenersBound) {
      window.removeEventListener('keydown', this.handleKeyDown, true);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.listenersBound = false;
    }

    if (this.overlayEl) {
      this.overlayEl.hidden = true;
    }
    if (markDone) {
      markOnboardingCompleted();
    }
    this.callbacks.onClose?.();
  }

  refreshLanguage(): void {
    if (!this.isOpen()) return;
    this.renderStep(this.stepIndex, this.isTyping);
  }

  private clearTypingTimer(): void {
    if (this.typingTimer !== null) {
      window.clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
  }

  private syncStepStaticUI(step: OnboardingStep): void {
    const total = ONBOARDING_STEPS.length;
    if (this.portraitEl) {
      this.portraitEl.src = step.image;
    }
    if (this.progressEl) {
      this.progressEl.textContent = `${this.stepIndex + 1} / ${total}`;
    }
    if (this.titleEl) {
      this.titleEl.textContent = t(step.titleKey);
    }
    if (this.linkRowEl && this.devLinkEl && this.devLinkLabelEl) {
      if (step.linkUrl && step.linkLabelKey) {
        this.devLinkEl.href = step.linkUrl;
        this.devLinkLabelEl.textContent = t(step.linkLabelKey);
        this.linkRowEl.hidden = false;
      } else {
        this.linkRowEl.hidden = true;
      }
    }
    if (this.skipBtn) {
      this.skipBtn.textContent = t('onb_skip');
    }
    if (this.prevBtn) {
      this.prevBtn.textContent = t('onb_back');
      this.prevBtn.hidden = this.stepIndex === 0;
    }
    if (this.nextBtn) {
      const isLast = this.stepIndex >= total - 1;
      this.nextBtn.textContent = isLast ? t('onb_finish') : t('onb_next');
    }
  }

  private renderStep(index: number, animateTypewriter: boolean): void {
    const clamped = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, index));
    this.stepIndex = clamped;
    const step = ONBOARDING_STEPS[clamped];

    this.clearTypingTimer();
    this.callbacks.onStopTypingSound();
    this.syncStepStaticUI(step);

    this.fullText = t(step.bodyKey);

    if (!animateTypewriter) {
      this.charIndex = this.fullText.length;
      this.isTyping = false;
      this.bubbleEl?.classList.remove('is-typing');
      if (this.textEl) this.textEl.textContent = this.fullText;
      if (this.hintEl) this.hintEl.textContent = t('onb_hint_ready');
      return;
    }

    this.charIndex = 0;
    this.isTyping = true;
    this.bubbleEl?.classList.add('is-typing');
    if (this.textEl) this.textEl.textContent = '';
    if (this.hintEl) this.hintEl.textContent = t('onb_hint_typing');
    if (!document.hidden) {
      this.callbacks.onStartTypingSound();
    }

    this.typingTimer = window.setInterval(() => {
      if (this.charIndex >= this.fullText.length) {
        this.finishCurrentTyping();
        return;
      }
      this.charIndex += 1;
      if (this.textEl) {
        this.textEl.textContent = this.fullText.slice(0, this.charIndex);
      }
      if (this.charIndex >= this.fullText.length) {
        this.finishCurrentTyping();
      }
    }, TYPEWRITER_INTERVAL_MS);
  }

  private finishCurrentTyping(): void {
    this.clearTypingTimer();
    this.charIndex = this.fullText.length;
    this.isTyping = false;
    this.bubbleEl?.classList.remove('is-typing');
    if (this.textEl) {
      this.textEl.textContent = this.fullText;
    }
    if (this.hintEl) {
      this.hintEl.textContent = t('onb_hint_ready');
    }
    this.callbacks.onStopTypingSound();
  }

  private advanceOrCompleteTyping(): void {
    if (this.isTyping) {
      this.finishCurrentTyping();
      return;
    }
    if (this.stepIndex < ONBOARDING_STEPS.length - 1) {
      this.renderStep(this.stepIndex + 1, true);
    } else {
      this.close(true);
    }
  }
}
