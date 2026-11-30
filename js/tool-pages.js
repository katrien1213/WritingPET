(() => {
  const tools = {
    research: backgroundResearchPage,
    inspiration: inspirationBoardPage,
    cowriter: cowriterPage,
    outline: articleOutlinePage,
    tasks: taskPlanningPage,
    guided: guidedWritingPage,
    milestones: { title: 'Milestones', live: true, render(container) { const now = new Date(); const hours = Number(localStorage.getItem(`writingpet_month_hours_${now.getFullYear()}_${now.getMonth()}`) || 0); container.innerHTML = `<div class="tool-page"><span class="eyebrow">THIS MONTH</span><h3>${hours.toFixed(1)} hours of writing</h3><p class="chat-placeholder">Time spent writing with the editor focused.</p><div class="milestone-meter"><i style="width:${Math.min(100, hours / 20 * 100)}%"></i></div><span class="chat-placeholder">${hours.toFixed(1)} / 20 hours</span></div>`; } },
    managing: workbench.managingPage,
  };

  floatingPanels.init(tools);

  document.querySelectorAll('[data-tool-page]').forEach((button) => {
    button.addEventListener('click', () => floatingPanels.open(button.dataset.toolPage));
  });
})();
