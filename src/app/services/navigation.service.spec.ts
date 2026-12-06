import {Router} from '@angular/router';

import {Dictation} from '../entity/dictation';
import {NavigationService} from './navigation.service';

describe('NavigationService', () => {
  function createService(url = '/vocabulary-starter') {
    const router = {
      url,
      navigate: jasmine.createSpy('navigate'),
    };
    const storage = jasmine.createSpyObj('StorageService', ['set']);
    storage.set.and.resolveTo();
    const dictationService = jasmine.createSpyObj('DictationService', ['isSentenceDictation']);
    const analytics = jasmine.createSpyObj('AnalyticsService', ['practiceDidStart', 'dictationDidStart']);
    const service = new NavigationService(
      router as unknown as Router,
      null,
      storage,
      dictationService,
      null,
      null,
      analytics,
    );
    return { service, router, storage, dictationService, analytics };
  }

  describe('Starting and retrying dictation', () => {
    it('reports the screen that tapped Start, and the sentence length rather than the article', async () => {
      const { service, router, dictationService, analytics } = createService('/vocabulary-starter');

      dictationService.isSentenceDictation.and.returnValue(false);
      await service.startDictation({id: -1} as Dictation);
      expect(analytics.practiceDidStart).toHaveBeenCalledOnceWith('home');
      expect(router.navigate).toHaveBeenCalledWith(['/dictation-practice']);

      router.url = '/member-home';
      dictationService.isSentenceDictation.and.returnValue(true);
      await service.startDictation({
        id: 3,
        sentenceLength: 'Short',
        article: 'Secret school text',
      } as Dictation);
      expect(analytics.dictationDidStart).toHaveBeenCalledOnceWith('short');
      expect(JSON.stringify(analytics.dictationDidStart.calls.argsFor(0))).not.toContain('Secret');
      expect(router.navigate).toHaveBeenCalledWith(['/article-dictation']);
    });

    it('starts word and sentence practice directly for instant dictations instead of reopening the editor', async () => {
      const { service, router, storage, dictationService } = createService('/practice-complete');
      const wordInstant = {id: -1, vocabs: [{word: 'apple'}]} as Dictation;
      const sentenceInstant = {id: -1, sentenceLength: 'Normal', article: 'Hello world.'} as Dictation;

      dictationService.isSentenceDictation.and.returnValue(false);
      await service.retryDictation(wordInstant);

      dictationService.isSentenceDictation.and.returnValue(true);
      await service.retryDictation(sentenceInstant);

      expect(storage.set.calls.allArgs()).toEqual([
        [NavigationService.storageKeys.dictation, wordInstant],
        [NavigationService.storageKeys.dictation, sentenceInstant],
      ]);
      expect(router.navigate.calls.allArgs()).toEqual([
        [['/dictation-practice']],
        [['/article-dictation']],
      ]);
    });
  });

  describe('Contact page', () => {
    it('opens the in-app contact page', () => {
      const { service, router } = createService();

      service.openContactUs();

      expect(router.navigate).toHaveBeenCalledOnceWith(['/contact-us'], {queryParams: {}});
    });
  });
});
