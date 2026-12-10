import {ArticleDictationService} from './dictation/article-dictation.service';
import {TtsCloudService} from './tts-cloud.service';
import {NGXLoggerSpy} from '../../testing/mocks-ionic';

describe('TtsCloudService', () => {
  let service: TtsCloudService;
  const audioUrl = 'https://audio.funfunspell.com/a.mp3';
  const defaultVersion = 'v2';

  beforeEach(() => {
    const articleDictationService = new ArticleDictationService(NGXLoggerSpy());
    service = new TtsCloudService(NGXLoggerSpy(), articleDictationService);
  });

  function mockAudioPlay(shouldSucceed: boolean, currentTime = 0) {
    const fakeAudio: any = {
      play: shouldSucceed
        ? jasmine.createSpy().and.resolveTo(undefined)
        : jasmine.createSpy().and.rejectWith(new Error('blocked')),
      pause: jasmine.createSpy(),
      currentTime,
      playbackRate: 1,
      addEventListener: (_name: string, cb: () => void) => {
        queueMicrotask(cb);
      },
    };
    const audioSpy = spyOn(window as any, 'Audio').and.returnValue(fakeAudio);
    return { fakeAudio, audioSpy };
  }

  describe('text processing', () => {
    it('returns normalized text by trimming and collapsing spaces', () => {
      expect(service.normalize('  hello   world \r\n test  ')).toBe('hello world test');
    });

    it('returns punctuation text using existing punctuation behavior', () => {
      expect(service.toPunctuationText('“I don’t like this,”'))
        .toBe('double quote, I don’t like this, comma, double quote');
    });

    it('returns known SHA-256 value for hello', async () => {
      const hash = await service.sha256Hex('hello');
      expect(hash).toBe('2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
    });

    it('sanitizes mixed CJK and fullwidth punctuation for English TTS', () => {
      expect(service.sanitizeForEnglishTts('记忆，回忆memory')).toBe('memory');
      expect(service.sanitizeForEnglishTts('祝愿，愿望wish')).toBe('wish');
      expect(service.sanitizeForEnglishTts('兴趣、爱好hobby')).toBe('hobby');
      expect(service.sanitizeForEnglishTts('扫墓sweep the tomb')).toBe('sweep the tomb');
      expect(service.sanitizeForEnglishTts('Hello，world！')).toBe('Hello, world!');
      expect(service.sanitizeForEnglishTts('memory（记忆）')).toBe('memory');
      expect(service.sanitizeForEnglishTts('memory（记忆，回忆）')).toBe('memory');
      expect(service.sanitizeForEnglishTts('apple（苹果）banana')).toBe('apple banana');
      expect(service.sanitizeForEnglishTts('【记忆】memory')).toBe('memory');
      expect(service.sanitizeForEnglishTts('你好。Hello，世界。')).toBe('Hello.');
      expect(service.sanitizeForEnglishTts('ｈｅｌｌｏ')).toBe('hello');
      expect(service.sanitizeForEnglishTts('sweep\u00A0the tomb')).toBe('sweep the tomb');
      expect(service.sanitizeForEnglishTts('Hello，记忆，world')).toBe('Hello, world');
    });

    it('preserves normal English text when sanitizing', () => {
      expect(service.sanitizeForEnglishTts('Hello, world.')).toBe('Hello, world.');
      expect(service.sanitizeForEnglishTts('Wait... really?')).toBe('Wait... really?');
      expect(service.sanitizeForEnglishTts("don't")).toBe("don't");
      expect(service.sanitizeForEnglishTts('1,000')).toBe('1,000');
    });

    it('returns empty string when no pronounceable English remains', () => {
      expect(service.sanitizeForEnglishTts('记忆，回忆')).toBe('');
      expect(service.sanitizeForEnglishTts('，。！？；：（）【】、')).toBe('');
      expect(service.sanitizeForEnglishTts('...')).toBe('');
      expect(service.sanitizeForEnglishTts('!!!---')).toBe('');
      expect(service.sanitizeForEnglishTts('')).toBe('');
      expect(service.sanitizeForEnglishTts(null)).toBe('');
      expect(service.sanitizeForEnglishTts(undefined)).toBe('');
    });
  });

  describe('buildCloudAudioInfo', () => {
    it('returns backend-compatible key structure', async () => {
      const info = await service.buildCloudAudioInfo('Hello world', { ttsVersion: defaultVersion });

      expect(info.key.startsWith('tts/v2/he/hello-world/')).toBeTrue();
      expect(info.key.endsWith('.mp3')).toBeTrue();
      expect(info.keyHash.length).toBe(64);
    });

    it('returns slug truncated to 40 chars', async () => {
      const info = await service.buildCloudAudioInfo('abcdefghijklmnopqrstuvwxyz1234567890LONGTAIL', { ttsVersion: defaultVersion });
      const segments = info.key.split('/');
      const slug = segments[3];

      expect(slug.length).toBe(40);
    });

    it('produces the same key for mixed CJK and clean English golden vectors', async () => {
      const pairs: [string, string][] = [
        ['记忆，回忆memory', 'memory'],
        ['祝愿，愿望wish', 'wish'],
        ['兴趣、爱好hobby', 'hobby'],
        ['扫墓sweep the tomb', 'sweep the tomb'],
        ['sweep\u00A0the tomb', 'sweep the tomb'],
        ['Hello，world！', 'Hello, world!'],
        ['Hello，记忆，world', 'Hello, world'],
        ['memory（记忆）', 'memory'],
        ['apple（苹果）banana', 'apple banana'],
        ['你好。Hello，世界。', 'Hello.'],
        ['ｈｅｌｌｏ', 'hello'],
      ];

      for (const [mixed, clean] of pairs) {
        const mixedInfo = await service.buildCloudAudioInfo(mixed, { ttsVersion: defaultVersion });
        const cleanInfo = await service.buildCloudAudioInfo(clean, { ttsVersion: defaultVersion });
        expect(mixedInfo.key).toBe(cleanInfo.key);
        expect(mixedInfo.keyHash).toBe(cleanInfo.keyHash);
      }

      const fullwidthHello = await service.buildCloudAudioInfo('ｈｅｌｌｏ', { ttsVersion: defaultVersion });
      expect(fullwidthHello.key).toBe(
        'tts/v2/he/hello/2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824.mp3'
      );

      const punctMixed = await service.buildCloudAudioInfo('Hello，world！', {
        ttsVersion: defaultVersion,
        speakPunctuation: true,
      });
      const punctClean = await service.buildCloudAudioInfo('Hello, world!', {
        ttsVersion: defaultVersion,
        speakPunctuation: true,
      });
      expect(punctMixed.processedText).toBe('Hello, comma, world, exclamation mark');
      expect(punctMixed.key).toBe(punctClean.key);
    });
  });

  describe('audio playback', () => {
    it('playAudioUrl returns true when audio plays', async () => {
      const { fakeAudio, audioSpy } = mockAudioPlay(true);

      const result = await service.playAudioUrl(audioUrl);

      expect(result).toBeTrue();
      expect(audioSpy).toHaveBeenCalledWith(audioUrl);
      expect(fakeAudio.play).toHaveBeenCalled();
    });

    it('playAudioUrl returns false on play error', async () => {
      mockAudioPlay(false);

      const result = await service.playAudioUrl(audioUrl);

      expect(result).toBeFalse();
    });

    it('playAudioUrl sets playbackRate when rate is provided', async () => {
      const { fakeAudio } = mockAudioPlay(true);

      await service.playAudioUrl(audioUrl, 0.5);

      expect(fakeAudio.playbackRate).toBe(0.5);
    });

    it('stopCloudAudio pauses and resets time', async () => {
      const { fakeAudio } = mockAudioPlay(true, 10);
      await service.playAudioUrl(audioUrl);

      service.stopCloudAudio();

      expect(fakeAudio.pause).toHaveBeenCalled();
      expect(fakeAudio.currentTime).toBe(0);
    });

    it('playAudioUrl creates fresh players for repeated clicks', async () => {
      const prefetchAudio: any = {
        preload: '',
        load: jasmine.createSpy(),
        play: jasmine.createSpy(),
        pause: jasmine.createSpy(),
        currentTime: 0,
        addEventListener: () => undefined,
      };
      const firstPlayAudio: any = {
        play: jasmine.createSpy().and.resolveTo(undefined),
        pause: jasmine.createSpy(),
        currentTime: 0,
        addEventListener: (_name: string, cb: () => void) => queueMicrotask(cb),
      };
      const secondPlayAudio: any = {
        play: jasmine.createSpy().and.resolveTo(undefined),
        pause: jasmine.createSpy(),
        currentTime: 0,
        addEventListener: (_name: string, cb: () => void) => queueMicrotask(cb),
      };
      const audioSpy = spyOn(window as any, 'Audio').and.returnValues(prefetchAudio, firstPlayAudio, secondPlayAudio);

      service.prefetchAudioUrl(audioUrl);
      const first = await service.playAudioUrl(audioUrl);
      const second = await service.playAudioUrl(audioUrl);

      expect(first).toBeTrue();
      expect(second).toBeTrue();
      expect(audioSpy.calls.count()).toBe(3);
      expect(firstPlayAudio.play).toHaveBeenCalled();
      expect(secondPlayAudio.play).toHaveBeenCalled();
    });

    describe('waiting until playback ends', () => {
      it('playAudioUrl resolves when playback ends', async () => {
        const listeners: Record<string, () => void> = {};
        const fakeAudio: any = {
          play: jasmine.createSpy().and.resolveTo(undefined),
          pause: jasmine.createSpy(),
          currentTime: 0,
          addEventListener: (name: string, cb: () => void) => { listeners[name] = cb; },
        };
        spyOn(window as any, 'Audio').and.returnValue(fakeAudio);

        let settled = false;
        const pending = service.playAudioUrl(audioUrl, 0.7).then(result => {
          settled = true;
          return result;
        });
        await Promise.resolve();
        await Promise.resolve();
        expect(settled).toBeFalse();

        listeners['ended']();
        await expectAsync(pending).toBeResolvedTo(true);
      });

      it('stopCloudAudio releases a playback that is waiting to end', async () => {
        const fakeAudio: any = {
          play: jasmine.createSpy().and.resolveTo(undefined),
          pause: jasmine.createSpy(),
          currentTime: 0,
          addEventListener: () => undefined,
        };
        spyOn(window as any, 'Audio').and.returnValue(fakeAudio);

        const pending = service.playAudioUrl(audioUrl);
        await Promise.resolve();
        await Promise.resolve();
        service.stopCloudAudio();

        await expectAsync(pending).toBeResolvedTo(true);
        expect(fakeAudio.pause).toHaveBeenCalled();
      });
    });
  });
});
