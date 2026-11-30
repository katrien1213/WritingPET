const planModule = {
  state: {
    topic: '',
    deadline: '',
    targetWords: 0,
    paragraphCount: 0,
  },

  setPlan({ topic, deadline, targetWords, paragraphCount }) {
    this.state = {
      topic,
      deadline,
      targetWords,
      paragraphCount,
    };
  },

  getPlan() {
    return { ...this.state };
  },

  reset() {
    this.state = {
      topic: '',
      deadline: '',
      targetWords: 0,
      paragraphCount: 0,
    };
  },
};
