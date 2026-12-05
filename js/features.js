// Feature flags for V2. A feature that is off renders no entry point, is not
// initialised and binds no shortcuts; its code and saved data stay untouched,
// so switching a flag back to true restores the V1 behaviour.
const FEATURES = {
  cowork: true,           // Home → Cowork space (re-enabled after V2)
  milestones: false,      // Home → Milestones
  deadlineSplit: false,   // ▦ next to Deadline: split the editor by days
  taskPlanning: false,    // AI tutoring → Task planning
  tutoringChat: false,    // bottom-right ✦ AI Tutoring chat
  focusTimer: false,      // focus timer + Set countdown modal
  legacyPanels: false,    // V1 panels (Article outline, Managing panel, Literature research, Knowledge map, Guided writing)
  pet: true,              // desktop pet + its "Pet" switch in the sidebar (js/pet.js)
};

// Markup that belongs to a feature carries data-feature="<flag>". Runs before
// any other app script, so later modules never see the removed elements.
document.querySelectorAll('[data-feature]').forEach((element) => {
  if (!FEATURES[element.dataset.feature]) element.remove();
});
