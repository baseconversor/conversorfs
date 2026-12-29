(() => {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const style = document.createElement('style');
  style.id = 'cfs-premium-effects';
  style.textContent = `
    html { scroll-behavior: smooth; }
    body { -webkit-overflow-scrolling: touch; }
    .cfs-mask-reveal {
      clip-path: inset(0 0 100% 0);
      opacity: 0;
      transform: translate3d(0, 22px, 0);
      transition: clip-path .82s cubic-bezier(.2,.75,.2,1),
                  opacity .55s ease,
                  transform .82s cubic-bezier(.2,.75,.2,1);
      will-change: clip-path, opacity, transform;
    }
    .cfs-mask-reveal.cfs-revealed {
      clip-path: inset(0 0 0 0);
      opacity: 1;
      transform: translate3d(0,0,0);
    }
    @media (prefers-reduced-motion: reduce) {
      html { scroll-behavior: auto !important; }
      .cfs-mask-reveal, .cfs-mask-reveal.cfs-revealed {
        clip-path: none !important; opacity: 1 !important; transform: none !important;
        transition: none !important; will-change: auto !important;
      }
    }
  `;
  document.head.appendChild(style);
  if (reduced || !('IntersectionObserver' in window)) return;
  const headings = document.querySelectorAll('main h1, main h2, main h3, .page-title, .hero-title');
  headings.forEach((heading) => {
    if (heading.closest('[role="dialog"], .modal, .modal-bg')) return;
    heading.classList.add('cfs-mask-reveal');
  });
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('cfs-revealed');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -35px 0px' });
  headings.forEach((heading) => {
    if (heading.classList.contains('cfs-mask-reveal')) observer.observe(heading);
  });
})();