(() => {
  const milestonesPage = { title: 'Milestones', live: true, render(container) { const now = new Date(); const hours = Number(localStorage.getItem(`writingpet_month_hours_${now.getFullYear()}_${now.getMonth()}`) || 0); container.innerHTML = `<div class="tool-page"><span class="eyebrow">THIS MONTH</span><h3>${hours.toFixed(1)} hours of writing</h3><p class="chat-placeholder">Time spent writing with the editor focused.</p><div class="milestone-meter"><i style="width:${Math.min(100, hours / 20 * 100)}%"></i></div><span class="chat-placeholder">${hours.toFixed(1)} / 20 hours</span></div>`; } };

  // V2 panels are always available; the rest follow their feature flag. A panel
  // left out here has no entry point, and a saved dock record for it is skipped.
  const tools = {
    structure: structurePanel,
    sources: sourcesPanel,
    coach: coach.page,
    profile: profilePanel.page,
    lead: lead.page,
    ...(FEATURES.cowork && { cowriter: cowriterPage }),
    ...(FEATURES.milestones && { milestones: milestonesPage }),
    ...(FEATURES.taskPlanning && { tasks: taskPlanningPage }),
    ...(FEATURES.legacyPanels && {
      research: backgroundResearchPage,
      inspiration: inspirationBoardPage,
      outline: articleOutlinePage,
      guided: guidedWritingPage,
      managing: workbench.managingPage,
    }),
  };

  floatingPanels.init(tools);

  document.querySelectorAll('[data-tool-page]').forEach((button) => {
    button.addEventListener('click', () => floatingPanels.open(button.dataset.toolPage));
  });
})();
