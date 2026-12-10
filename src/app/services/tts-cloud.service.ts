import {Injectable} from '@angular/core';
import {NGXLogger} from 'ngx-logger';
import {environment} from '../../environments/environment';
import {ArticleDictationService} from './dictation/article-dictation.service';

export interface TtsCloudAudioInfo {
  url: string;
  key: string;
  processedText: string;
  keyHash: string;
}

@Injectable({ providedIn: 'root' })
export class TtsCloudService {
  private static readonly MAX_SLUG_LENGTH = 40;
  private static readonly FALLBACK_SEGMENT = '__';
  private static readonly SLUG_REPLACEMENT = '-';
  private static readonly ENGLISH_OR_DIGIT_PATTERN = /[A-Za-z0-9]/;
  private static readonly CJK_CHARS_PATTERN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu;
  private static readonly EMPTY_BRACKETS_PATTERN = /\([\s,.;:!?-]*\)|\[[\s,.;:!?-]*\]/g;
  private static readonly SPACE_BEFORE_PUNCT_PATTERN = /\s+([,.;:!?])/g;
  private static readonly REPEATED_COMMA_PATTERN = /,{2,}/g;
  private static readonly COMMA_BEFORE_TERMINAL_PATTERN = /,+\s*([.!?])/g;
  private static readonly TERMINAL_BEFORE_COMMA_PATTERN = /([.!?])\s*,+/g;
  private static readonly LEADING_PUNCT_PATTERN = /^[\s,.;:!?]+/;

  private currentAudio: HTMLAudioElement | null = null;
  private playbackDone: (() => void) | null = null;
  private prefetchedAudioUrls: Set<string> = new Set<string>();

  constructor(
    private log: NGXLogger,
    private articleDictationService: ArticleDictationService,
  ) {}

  normalize(input: string | null | undefined): string {
    if (input == null) {
      return '';
    }
    return input
      .replace(/\r\n/g, '\n')
      .trim()
      .replace(/\s+/g, ' ');
  }

  /**
   * Sanitize mixed CJK / fullwidth punctuation text for English-only TTS synthesis and R2 storage keys.
   * Must stay in sync with `TtsTextUtil.sanitizeForEnglishTts` in `esl-rest`.
   */
  sanitizeForEnglishTts(input: string | null | undefined): string {
    if (input == null || input.trim().length === 0) {
      return '';
    }

    let text = this.normalizeFullwidthAndCjkPunctuation(input);
    text = text.replace(TtsCloudService.CJK_CHARS_PATTERN, ' ');
    text = text.replace(TtsCloudService.EMPTY_BRACKETS_PATTERN, ' ');
    text = text.replace(TtsCloudService.SPACE_BEFORE_PUNCT_PATTERN, '$1');
    text = text.replace(TtsCloudService.REPEATED_COMMA_PATTERN, ',');
    text = text.replace(TtsCloudService.COMMA_BEFORE_TERMINAL_PATTERN, '$1');
    text = text.replace(TtsCloudService.TERMINAL_BEFORE_COMMA_PATTERN, '$1');
    text = this.normalize(text);
    text = text.replace(TtsCloudService.LEADING_PUNCT_PATTERN, '').trim();
    if (!TtsCloudService.ENGLISH_OR_DIGIT_PATTERN.test(text)) {
      return '';
    }
    return text;
  }

  private normalizeFullwidthAndCjkPunctuation(input: string): string {
    let out = '';
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i);
      switch (code) {
        case 0x00A0:
        case 0x3000:
          out += ' ';
          break;
        case 0x3001:
          out += ', ';
          break;
        case 0x3002:
          out += '. ';
          break;
        case 0x3010:
          out += '[';
          break;
        case 0x3011:
          out += ']';
          break;
        default:
          if (code >= 0x3008 && code <= 0x300F) {
            out += ' ';
          } else if (code >= 0xFF01 && code <= 0xFF5E) {
            const ascii = String.fromCharCode(code - 0xFEE0);
            out += ascii;
            if (this.isPunctuationNeedingSpace(ascii)) {
              out += ' ';
            }
          } else {
            out += input[i];
          }
      }
    }
    return out;
  }

  private isPunctuationNeedingSpace(ch: string): boolean {
    return ch === ',' || ch === '.' || ch === '!' || ch === '?' || ch === ';' || ch === ':';
  }

  toPunctuationText(input: string): string {
    return this.articleDictationService.replacePunctuationToWord(input, {
      speakPunctuation: true,
    });
  }

  async sha256Hex(input: string): Promise<string> {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async buildCloudAudioInfo(
    text: string,
    options: { speakPunctuation?: boolean; ttsVersion?: string } = {}
  ): Promise<TtsCloudAudioInfo> {
    const normalized = this.sanitizeForEnglishTts(text);
    const processedText = options.speakPunctuation
      ? this.normalize(this.toPunctuationText(normalized))
      : normalized;
    const keyHash = await this.sha256Hex(processedText);
    const ttsVersion = options.ttsVersion || environment.ttsVersion;
    const key = this.buildAudioKey(ttsVersion, processedText, keyHash);
    return {
      url: this.buildPublicUrl(key),
      key,
      processedText,
      keyHash,
    };
  }

  stopCloudAudio() {
    const finish = this.playbackDone;
    this.playbackDone = null;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    finish?.();
  }

  prefetchAudioUrl(url: string | null | undefined): Promise<boolean> {
    if (!url || this.prefetchedAudioUrls.has(url)) {
      return Promise.resolve(true);
    }
    this.prefetchedAudioUrls.add(url);
    return new Promise<boolean>((resolve) => {
      const audio = new Audio(url);
      audio.preload = 'auto';
      const timeout = setTimeout(() => { cleanup(); resolve(false); }, 10000);
      const cleanup = () => {
        clearTimeout(timeout);
        audio.removeEventListener('canplaythrough', onSuccess);
        audio.removeEventListener('error', onError);
      };
      const onSuccess = () => { cleanup(); resolve(true); };
      const onError = () => { cleanup(); resolve(false); };
      audio.addEventListener('canplaythrough', onSuccess, { once: true });
      audio.addEventListener('error', onError, { once: true });
      if (typeof audio.load === 'function') {
        audio.load();
      }
    });
  }

  private buildAudioKey(ttsVersion: string, normalizedText: string, keyHash: string): string {
    const slug = this.sanitizeSlug(normalizedText);
    const slugMax = slug.length > TtsCloudService.MAX_SLUG_LENGTH
      ? slug.substring(0, TtsCloudService.MAX_SLUG_LENGTH)
      : slug;
    const finalSlug = slugMax.trim().length > 0 ? slugMax : TtsCloudService.FALLBACK_SEGMENT;
    const shard = finalSlug.length >= 2 ? finalSlug.substring(0, 2) : TtsCloudService.FALLBACK_SEGMENT;
    return `tts/${ttsVersion}/${shard}/${finalSlug}/${keyHash}.mp3`;
  }

  private buildPublicUrl(key: string): string {
    const base = (environment.ttsPublicBaseUrl || '').replace(/\/+$/, '');
    return `${base}/${key}`;
  }

  private sanitizeSlug(text: string): string {
    const slug = (text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, TtsCloudService.SLUG_REPLACEMENT)
      .replace(/^-+|-+$/g, '');
    return slug.length > 0 ? slug : TtsCloudService.FALLBACK_SEGMENT;
  }

  async playAudioUrl(url: string, rate?: number): Promise<boolean> {
    try {
      this.stopCloudAudio();
      // Always use a fresh player instance to avoid rapid-click replay issues.
      const audio = new Audio(url);
      if (rate != null) {
        audio.playbackRate = rate;
      }
      this.currentAudio = audio;
      await audio.play();
      if (this.currentAudio !== audio) {
        return true;
      }
      await new Promise<void>(resolve => {
        const finish = () => {
          if (this.playbackDone === finish) {
            this.playbackDone = null;
          }
          resolve();
        };
        this.playbackDone = finish;
        audio.addEventListener('ended', finish, { once: true });
      });
      return true;
    } catch (err) {
      this.log.debug(`Audio play failed: ${url} - ${JSON.stringify(err)}`);
      this.currentAudio = null;
      return false;
    }
  }
}

