const tabs = [...document.querySelectorAll('[data-review-type]')];
const photoDialog = document.querySelector('#review-photo-dialog');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const data = await fetch('./data/reviews/photo-reviews.json?v=reviews-4')
  .then(response => response.ok ? response.json() : Promise.reject())
  .catch(() => ({ reviews: [], textReviews: [] }));

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function renderPhoto(review) {
  const button = element('button', 'review-photo');
  button.type = 'button';
  button.setAttribute('aria-label', 'Увеличить фотографию: ' + review.author);
  const image = new Image(640, 480);
  image.src = review.photo;
  image.alt = 'Фотография из отзыва ' + review.author;
  image.loading = 'lazy';
  image.decoding = 'async';
  button.append(image, element('span', 'review-zoom', 'Посмотреть фото'));
  button.addEventListener('click', () => {
    const large = document.querySelector('#review-photo-large');
    large.src = image.src;
    large.alt = image.alt;
    document.querySelector('#review-photo-caption').textContent = [review.author, review.address].filter(Boolean).join(' · ');
    photoDialog.showModal();
  });
  return button;
}

function renderCard(review) {
  const card = element('article', 'review-card');
  if (review.photo) card.append(renderPhoto(review));
  const body = element('div', 'review-copy');
  const rating = element('p', 'review-rating');
  rating.setAttribute('aria-label', 'Оценка автора: ' + review.rating + ' из 5');
  const stars = element('span', '', '★'.repeat(review.rating));
  stars.setAttribute('aria-hidden', 'true');
  rating.append(stars, element('strong', '', review.rating + ' / 5'));
  const quote = element('blockquote', '', review.quote + (review.excerpt && !review.quote.endsWith('…') ? '…' : ''));
  const source = element('a', 'review-source filter', 'Читать полный отзыв ↗');
  source.href = review.url;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  source.setAttribute('aria-label', 'Читать полный отзыв: ' + review.author + ' · ' + review.source);
  body.append(
    element('p', 'review-address', review.address),
    rating,
    quote,
    element('p', 'review-author', review.author),
    element('p', 'review-date', [review.date, review.source].filter(Boolean).join(' · ')),
    source
  );
  card.append(body);
  return card;
}

function createLane(prefix, trackId, entries) {
  const shuffled = entries.filter(review => review.quote?.trim());
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  const track = document.getElementById(trackId);
  const lane = track.closest('.review-lane');
  const previous = document.getElementById(prefix + '-prev');
  const next = document.getElementById(prefix + '-next');
  const scrollbar = lane.querySelector('.review-scrollbar');
  const arrows = previous.parentElement;

  function update() {
    const max = track.scrollWidth - track.clientWidth;
    const canScroll = max > 2;
    previous.disabled = track.scrollLeft < 2;
    next.disabled = track.scrollLeft >= max - 2;
    arrows.hidden = !canScroll;
    scrollbar.hidden = !canScroll;
    scrollbar.max = String(Math.max(0, max));
    scrollbar.value = String(Math.round(track.scrollLeft));
  }

  function move(direction) {
    track.classList.remove('is-dragging');
    const card = track.firstElementChild;
    if (!card) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    track.scrollBy({
      left: direction * (card.getBoundingClientRect().width + gap),
      behavior: reducedMotion.matches ? 'instant' : 'smooth'
    });
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('scroll', update, { passive: true });
  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  });
  scrollbar.addEventListener('input', () => {
    const offset = Number(scrollbar.value);
    track.classList.add('is-dragging');
    track.scrollLeft = offset;
  });
  new ResizeObserver(update).observe(track);

  return type => {
    const cards = shuffled.filter(review => review.type === type && [4, 5].includes(review.rating));
    lane.hidden = !cards.length;
    track.replaceChildren(...cards.map(renderCard));
    track.classList.remove('is-dragging');
    track.scrollLeft = 0;
    update();
  };
}

const renderPhotoLane = createLane('reviews', 'review-track', data.reviews);
const renderTextLane = createLane('text-reviews', 'review-text-list', data.textReviews ?? []);
function render(type) {
  tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.reviewType === type)));
  renderPhotoLane(type);
  renderTextLane(type);
}
tabs.forEach(tab => tab.addEventListener('click', () => render(tab.dataset.reviewType)));
photoDialog.addEventListener('click', event => {
  if (event.target !== photoDialog) return;
  const box = photoDialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) photoDialog.close();
});
render('oils');
