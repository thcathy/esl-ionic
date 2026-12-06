export enum VocabPracticeType {
  Spell = 'Spell',
  Puzzle = 'Puzzle',
  Paper = 'Paper',
}

export function resolveVocabPracticeType(type: unknown, isSentenceDictation = false): VocabPracticeType {
  if (type === VocabPracticeType.Paper) {
    return VocabPracticeType.Paper;
  }
  if (type === VocabPracticeType.Puzzle && !isSentenceDictation) {
    return VocabPracticeType.Puzzle;
  }
  return VocabPracticeType.Spell;
}
