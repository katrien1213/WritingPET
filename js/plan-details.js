const planDetails = {
  init({ rootEl, storage, getCurrentPlan, onSave }) {
    rootEl.addEventListener('click', (event) => {
      const value = event.target.closest('[data-plan-field]');
      const plan = getCurrentPlan();
      if (!value || !plan || rootEl.querySelector('.plan-inline-edit')) return;

      const field = value.dataset.planField;
      const input = document.createElement('input');
      input.className = 'plan-inline-edit';
      input.type = field === 'deadline' ? 'date' : field === 'targetWords' || field === 'paragraphCount' ? 'number' : 'text';
      input.value = plan[field] ?? '';
      input.setAttribute('aria-label', `Edit ${field}`);
      if (field === 'topic') input.maxLength = 80;
      if (field === 'targetWords') input.min = '1';
      if (field === 'paragraphCount') {
        input.min = '1';
        input.max = '20';
        input.step = '1';
      }

      value.replaceWith(input);
      input.focus();
      if (input.type === 'text') input.select();

      let canceled = false;
      input.addEventListener('keydown', (keyEvent) => {
        if (keyEvent.key === 'Enter') input.blur();
        if (keyEvent.key === 'Escape') {
          canceled = true;
          input.blur();
        }
      });
      input.addEventListener('blur', () => {
        const currentPlan = getCurrentPlan();
        if (!currentPlan) return;
        let nextValue = input.value.trim();
        if (field === 'targetWords' || field === 'paragraphCount') nextValue = Number(nextValue);

        const valid = !canceled && input.value.trim() !== '' &&
          (field !== 'paragraphCount' || (Number.isInteger(nextValue) && nextValue >= 1 && nextValue <= 20)) &&
          (field !== 'targetWords' || (Number.isInteger(nextValue) && nextValue > 0));

        if (valid) {
          currentPlan[field] = nextValue;
          currentPlan.updatedAt = new Date().toISOString();
          const plans = storage.getPlans().map((entry) => String(entry.id) === String(currentPlan.id) ? currentPlan : entry);
          storage.savePlans(plans);
        }

        // Puts back the same element: the app keeps references to these fields.
        value.textContent = field === 'targetWords'
          ? `${(currentPlan[field] || 0).toLocaleString()} words`
          : currentPlan[field] || (field === 'paragraphCount' ? '0' : '—');
        input.replaceWith(value);
        if (valid) onSave();
      }, { once: true });
    });
  },
};
