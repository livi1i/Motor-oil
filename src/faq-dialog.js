const trigger = document.querySelector('.faq-trigger');
const dialog = document.querySelector('#faq');

trigger.addEventListener('click', () => dialog.showModal());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
});
dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }));
dialog.querySelectorAll('a[href^="#"]').forEach(link => {
  link.addEventListener('click', () => dialog.close());
});
