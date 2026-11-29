(function () {
  'use strict';

  const button = document.querySelector('#load-users');
  const status = document.querySelector('#status');
  const users = document.querySelector('#users');
  let loading = false;

  function createCard(user) {
    const card = document.createElement('article');
    card.className = 'card';
    card.setAttribute('aria-label', 'Картка користувача');

    const photo = document.createElement('div');
    photo.className = 'photo';
    // Text is also the accessible fallback when the URL is absent or fails.
    photo.textContent = 'Фото недоступне';
    if (user.picture) {
      const image = document.createElement('img');
      image.alt = 'Фото випадкового користувача';
      image.width = 112;
      image.height = 112;
      image.addEventListener('error', function () {
        photo.textContent = 'Фото недоступне';
      }, { once: true });
      photo.replaceChildren(image);
      image.src = user.picture;
    }
    card.append(photo);

    const details = document.createElement('dl');
    const fields = [
      ['Місто', user.city],
      ['Країна', user.country],
      ['Поштовий індекс', user.postcode],
      ['Електронна пошта', user.email],
    ];
    fields.forEach(function ([label, value]) {
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = label;
      description.textContent = value;
      details.append(term, description);
    });
    card.append(details);
    return card;
  }

  button.addEventListener('click', function () {
    if (loading) return;
    loading = true;
    button.disabled = true;
    users.setAttribute('aria-busy', 'true');
    users.replaceChildren();
    status.dataset.state = 'loading';
    status.textContent = 'Завантаження користувачів…';

    LabApi.loadUsers()
      .then(function (cards) {
        users.replaceChildren(...cards.map(createCard));
        status.dataset.state = 'success';
        status.textContent = 'Завантажено користувачів: 5.';
      })
      .catch(function () {
        users.replaceChildren();
        status.dataset.state = 'error';
        status.textContent = 'Не вдалося завантажити дані. Перевірте з’єднання та спробуйте ще раз.';
      })
      .finally(function () {
        loading = false;
        button.disabled = false;
        users.setAttribute('aria-busy', 'false');
      });
  });
})();
