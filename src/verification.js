const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (!prefersReducedMotion.matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.remove('verification-pending');
      target.classList.add('verification-visible');
      observer.unobserve(target);
    }
  }, { threshold: 0.12 });

  document.querySelectorAll('[data-verification-reveal]').forEach((item) => {
    item.classList.add('verification-pending');
    observer.observe(item);
  });
}
