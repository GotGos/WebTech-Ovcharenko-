(() => {
  const form = document.getElementById('contact-form');

  form.addEventListener('submit', (e) => {
    if (!form.checkValidity()) {
      e.preventDefault();
      e.stopPropagation();
    }
    form.classList.add('was-validated');
  });

  form.addEventListener('reset', () => form.classList.remove('was-validated'));
})();
