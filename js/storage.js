const STORAGE_KEY = 'writingpet_plans';
const ACTIVE_PLAN_KEY = 'writingpet_active_plan';

// A sticker is saved inside the text as \uE000{json}\uE001. Stickers are source
// material rather than the writer's own words, so they are not counted.
const STICKER_TOKEN = /\uE000[^\uE001]*\uE001/;

function countWords(text) {
  const trimmed = (text || '').replace(new RegExp(STICKER_TOKEN, 'g'), ' ').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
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
