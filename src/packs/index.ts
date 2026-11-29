import { bankingExamPack } from './banking';
import { jeeNeetExamPack } from './jee-neet';
import { railwayExamPack } from './railway';
import { sscExamPack } from './ssc';
import { stateExamsPack } from './state-exams';
import { templateExamPack } from './_template';
import type { ExamPackDefinition } from './types';
import { upscExamPack } from './upsc';

export const EXAM_PACKS: ExamPackDefinition[] = [
  sscExamPack,
  bankingExamPack,
  railwayExamPack,
  upscExamPack,
  jeeNeetExamPack,
  stateExamsPack,
];

export { templateExamPack };
export type { ExamPackDefinition };
