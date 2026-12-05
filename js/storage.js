const STORAGE_KEY = 'writingpet_plans';
const ACTIVE_PLAN_KEY = 'writingpet_active_plan';

// A sticker is saved inside the text as \uE000{json}\uE001. Stickers are source
// material rather than the writer's own words, so they are not counted.
const STICKER_TOKEN = /\uE000[^\uE001]*\uE001/;

// Chinese, Japanese and Korean characters count one each (so a Chinese
// "word" target reads as 字); everything else counts by whitespace-separated word.
const CJK_CHAR = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/g;

function countWords(text) {
  const plain = (text || '').replace(new RegExp(STICKER_TOKEN, 'g'), ' ');
  const cjk = (plain.match(CJK_CHAR) || []).length;
  const rest = plain.replace(CJK_CHAR, ' ').replace(/[\u3000-\u303f\uff00-\uffef]/g, ' ').trim();
  return cjk + (rest ? rest.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length : 0);
}

const storage = {
  getPlans() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch (error) {
      console.error('Failed to load saved plans:', error);
      return [];
    }
  },

  savePlans(plans) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
  },

  getActivePlanId() {
    return localStorage.getItem(ACTIVE_PLAN_KEY);
  },

  setActivePlanId(id) {
    if (id) localStorage.setItem(ACTIVE_PLAN_KEY, id);
    else localStorage.removeItem(ACTIVE_PLAN_KEY);
  },
};
