import type { Lang } from '../schema/content';

/** Korean labels for content tags (tag ids themselves are English slugs). */
const KO: Record<string, string> = {
  'old-testament': '구약', 'new-testament': '신약', theme: '주제', people: '인물', history: '역사', places: '장소',
  'groups-and-ideas': '집단과 사상', nineveh: '니느웨', 'family-redeemer': '기업 무를 자', assyria: '앗수르', mercy: '긍휼',
  'sign-of-jonah': '요나의 표적', providence: '섭리', irony: '반어', prophets: '선지자', repentance: '회개', nations: '열방',
  loyalty: '신실함', moab: '모압', genealogy: '족보', david: '다윗', hesed: '인애(헤세드)', exile: '포로', babylon: '바벨론',
  sovereignty: '하나님의 주권', creation: '창조', blessing: '복', sabbath: '안식일', eden: '에덴', marriage: '결혼',
  fasting: '금식', judgment: '심판', authority: '권위',
  covenant: '언약', joseph: '요셉', faithfulness: '신실하심', prayer: '기도', famine: '기근', jacob: '야곱',
  discipleship: '제자도', 'ancient-near-east': '고대 근동', grace: '은혜', compassion: '자비', slavery: '노예제',
  'god-s-character': '하나님의 성품', deception: '속임수', faith: '믿음', forgiveness: '용서', 'family-conflict': '가족 갈등',
  judah: '유다', 'son-of-man': '인자(사람의 아들)', hospitality: '환대', 'town-gate': '성문', lament: '애가', curse: '저주',
  flood: '홍수', pharisees: '바리새인', controversy: '논쟁', 'food-laws': '음식 규정', 'image-of-god': '하나님의 형상',
  temptation: '유혹', kingship: '왕권', 'messianic-hope': '메시아 소망', work: '노동', integrity: '정직', wells: '우물',
  birthright: '장자권', edom: '에돔', 'leah-and-rachel': '레아와 라헬', sin: '죄', 'twelve-tribes': '열두 지파',
  reconciliation: '화해', anger: '분노', dreams: '꿈', widowhood: '과부', 'kingdom-of-god': '하나님 나라', messiah: '메시아',
  temple: '성전', healing: '치유', wisdom: '지혜', 'word-of-god': '하나님의 말씀', generosity: '너그러움', circumcision: '할례',
  'sexual-violence': '성폭력', burial: '장례', land: '땅', bethel: '벧엘', idolatry: '우상 숭배', esau: '에서',
  'levirate-marriage': '계대 결혼', egypt: '애굽', salvation: '구원', thanksgiving: '감사', storm: '폭풍',
  redemption: '속량', parables: '비유', resurrection: '부활', harvest: '추수', purity: '정결', pride: '교만',
  melchizedek: '멜기세덱', hagar: '하갈', justice: '정의', testing: '시험', sacrifice: '제사', sojourner: '나그네',
  election: '택하심', peacemaking: '화평', fall: '타락', serpent: '뱀', peniel: '브니엘', fear: '두려움', names: '이름',
  dinah: '디나', violence: '폭력', tamar: '다말', injustice: '불의', conscience: '양심', benjamin: '베냐민',
  intercession: '중보 기도', brothers: '형제', tarshish: '다시스', sailors: '뱃사람', psalms: '시편', sheol: '스올',
  baptism: '세례', wealth: '재물', love: '사랑', 'end-times': '종말', persecution: '박해', watchfulness: '깨어 있음',
  passover: '유월절', betrayal: '배신', 'trial-of-jesus': '예수의 재판', crucifixion: '십자가 처형', pilate: '빌라도',
  'empty-tomb': '빈 무덤', 'women-witnesses': '여성 증인들', manuscripts: '사본', 'holy-spirit': '성령',
  'john-the-baptist': '세례 요한', shepherd: '목자', cross: '십자가', transfiguration: '변화산 사건', gleaning: '이삭줍기',
  'threshing-floor': '타작마당',
};

export const tagLabel = (tag: string, lang: Lang) => (lang === 'ko' ? (KO[tag] ?? tag) : tag);
