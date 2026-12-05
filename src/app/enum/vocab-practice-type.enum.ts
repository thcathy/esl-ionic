export enum VocabPracticeType {
  Spell = 'Spell',
  Puzzle = 'Puzzle',
  Paper = 'Paper',
}

export function resolveVocabPracticeType(type: unknown): VocabPracticeType {
  if (type === VocabPracticeType.Puzzle) {
    return VocabPracticeType.Puzzle;
  }
  if (type === VocabPracticeType.Paper) {
    return VocabPracticeType.Paper;
  }
  return VocabPracticeType.Spell;
}

/** Sentence lists have no Puzzle. A remembered Puzzle choice opens as typing. */
export function practiceTypeForSentenceList(type: unknown): VocabPracticeType {
  return resolveVocabPracticeType(type) === VocabPracticeType.Paper
    ? VocabPracticeType.Paper
    : VocabPracticeType.Spell;
}
