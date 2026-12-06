import {Dictations} from '../../entity/dictation';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';

export function paperRepeatCount(options?: Dictations.Options): number {
  const count = options?.repeatCount;
  return count === 2 || count === 3 ? count : 1;
}

export function paperSpeakRate(options?: Dictations.Options): number {
  const rate = options?.speakRate;
  if (typeof rate !== 'number' || Number.isNaN(rate)) {
    return 0.7;
  }
  return Math.min(1, Math.max(0.1, Math.round(rate * 10) / 10));
}

export function paperPauseMilliseconds(options?: Dictations.Options): number {
  const seconds = options?.pauseSeconds ?? 3;
  return Math.min(10, Math.max(1, seconds)) * 1000;
}

export function everyItemMarked(marks: Array<boolean | null>, itemCount: number): boolean {
  return marks.length > 0 && marks.length === itemCount && marks.every(mark => mark !== null);
}

export function paperAutoPlayEnabled(practiceType: VocabPracticeType, options?: Dictations.Options): boolean {
  return practiceType === VocabPracticeType.Paper && options?.autoPlayNext === true;
}

export interface PlaybackRequest {
  fromQuestion: boolean;
  repeat: number;
  pauseMs: () => number;
  autoPlay: () => boolean;
  stillRunning: () => boolean;
  speak: () => Promise<unknown> | void;
  onAutoNext: () => void;
}

export class Playback {
  speaking = false;
  private playbackId = 0;
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;
  private pauseResolve: ((continued: boolean) => void) | null = null;

  stop(stopSpeech: () => void): void {
    this.playbackId++;
    this.speaking = false;
    if (this.pauseTimer != null) {
      clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    const resolve = this.pauseResolve;
    this.pauseResolve = null;
    resolve?.(false);
    stopSpeech();
  }

  async play(request: PlaybackRequest): Promise<void> {
    const run = ++this.playbackId;
    this.speaking = true;
    let autoNext = false;
    try {
      const spoken = await this.repeats(request.repeat, run, request);
      if (!spoken || !this.active(run, request) || !request.fromQuestion || !request.autoPlay()) {
        return;
      }
      const continued = await this.pause(run, request.pauseMs());
      if (!(continued && this.active(run, request) && request.autoPlay())) {
        return;
      }
      autoNext = true;
    } finally {
      if (!autoNext && this.playbackId === run) {
        this.speaking = false;
      }
    }
    request.onAutoNext();
  }

  private active(run: number, request: PlaybackRequest): boolean {
    return run === this.playbackId && request.stillRunning();
  }

  private async repeats(remaining: number, run: number, request: PlaybackRequest): Promise<boolean> {
    if (!this.active(run, request)) {
      return false;
    }
    if (remaining <= 0) {
      return true;
    }
    await request.speak();
    if (remaining === 1 || !this.active(run, request)) {
      return this.active(run, request);
    }
    const continued = await this.pause(run, request.pauseMs());
    if (!continued || !this.active(run, request)) {
      return false;
    }
    return this.repeats(remaining - 1, run, request);
  }

  private pause(run: number, pauseMs: number): Promise<boolean> {
    return new Promise(resolve => {
      this.pauseResolve = resolve;
      this.pauseTimer = setTimeout(() => {
        this.pauseTimer = null;
        this.pauseResolve = null;
        resolve(this.playbackId === run);
      }, pauseMs);
    });
  }
}
