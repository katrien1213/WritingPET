const archiveModule = {
  renderArchive(listEl, plans, activePlanId, expandedPlanId) {
    listEl.replaceChildren();

    if (!plans.length) {
      const emptyItem = document.createElement('li');
      emptyItem.className = 'archive-empty';
      emptyItem.textContent = 'No saved writing';
      listEl.appendChild(emptyItem);
      return;
    }

    plans.forEach((plan) => {
      const item = document.createElement('li');
      item.className = 'archive-item';
      if (String(plan.id) === String(expandedPlanId)) item.classList.add('actions-open');
      item.dataset.planId = plan.id;

      const button = document.createElement('button');
      button.className = 'archive-select';
      button.type = 'button';
      button.dataset.planId = plan.id;
      button.setAttribute('aria-current', String(plan.id) === String(activePlanId) ? 'true' : 'false');

      const title = document.createElement('span');
      title.className = 'archive-item-title';
      title.textContent = plan.topic || 'Untitled writing';

      const meta = document.createElement('span');
      meta.className = 'archive-item-meta';
      const savedDate = plan.updatedAt || plan.savedAt;
      const date = savedDate ? new Date(savedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Saved';
      const words = countWords(plan.content);
      meta.innerHTML = `<span>${date}</span><span>${words}w</span>`;

      button.append(title, meta);
      item.appendChild(button);

      const actions = document.createElement('div');
      actions.className = 'archive-actions';
      actions.setAttribute('aria-label', `Actions for ${plan.topic || 'Untitled writing'}`);
      actions.innerHTML = '<button type="button" data-action="duplicate">Duplicate</button><button type="button" data-action="rename">Rename</button><button type="button" data-action="delete">Delete</button>';
      item.appendChild(actions);
      listEl.appendChild(item);
    });
  },
};
