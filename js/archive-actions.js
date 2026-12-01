const archiveActions = {
  init({ listEl, storage, loadPlan, getCurrentPlanId, renderArchive, clearCurrentPlan, refreshPlan, expandPlan }) {
    listEl.addEventListener('dblclick', (event) => {
      const item = event.target.closest('.archive-item');
      if (item) expandPlan(item.dataset.planId);
    });

    listEl.addEventListener('click', (event) => {
      const item = event.target.closest('.archive-item');
      if (!item) return;

      const planId = item.dataset.planId;
      const plans = storage.getPlans();
      const plan = plans.find((entry) => String(entry.id) === planId);
      if (!plan) return;

      if (event.detail >= 2) expandPlan(planId);
      const action = event.target.closest('[data-action]')?.dataset.action;

      if (action === 'duplicate') {
        const now = new Date().toISOString();
        const duplicate = {
          ...plan,
          id: Date.now(),
          topic: `${plan.topic || 'Untitled writing'} (Copy)`,
          savedAt: now,
          updatedAt: now,
        };
        storage.savePlans([duplicate, ...plans]);
        paragraphStore.copyProject(plan.id, duplicate.id);
        loadPlan(duplicate);
        return;
      }

      if (action === 'rename') {
        const newName = window.prompt('Rename writing', plan.topic || 'Untitled writing');
        if (newName === null) return;
        const topic = newName.trim();
        if (!topic) return;
        plan.topic = topic.slice(0, 80);
        plan.updatedAt = new Date().toISOString();
        storage.savePlans(plans);
        refreshPlan();
        renderArchive();
        return;
      }

      if (action === 'delete') {
        if (!window.confirm(`Delete “${plan.topic || 'Untitled writing'}”? This cannot be undone.`)) return;
        const remainingPlans = plans.filter((entry) => String(entry.id) !== planId);
        storage.savePlans(remainingPlans);
        paragraphStore.removeProject(planId);
        if (String(getCurrentPlanId()) === planId) {
          if (remainingPlans.length) loadPlan(remainingPlans[0]);
          else clearCurrentPlan();
        } else {
          renderArchive();
          refreshPlan();
        }
        return;
      }

      if (!action) loadPlan(plan);
    });
  },
};
