import type { Lang } from '../schema/content';

/** Korean labels for content tags (tag ids themselves are English slugs). */
const KO: Record<string, string> = {
  'old-testament': '구약', 'new-testament': '신약', theme: '주제', people: '인물', history: '역사', places: '장소',
  'groups-and-ideas': '집단과 사상', nineveh: '니느웨', 'family-redeemer': '기업 무를 자', assyria: '앗수르', mercy: '긍휼',
  'sign-of-jonah': '요나의 표적', providence: '섭리', irony: '반어', prophets: '선지자', repentance: '회개', nations: '열방',
  loyalty: '신실함', moab: '모압', genealogy: '족보', david: '다윗', hesed: '인애(헤세드)', exile: '포로', babylon: '바벨론',
  sovereignty: '하나님의 주권', creation: '창조', blessing: '복', sabbath: '안식일', eden: '에덴', marriage: '결혼',
  fasting: '금식', judgment: '심판', authority: '권위',
};

export const tagLabel = (tag: string, lang: Lang) => (lang === 'ko' ? (KO[tag] ?? tag) : tag);
