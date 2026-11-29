(function (root) {
  'use strict';

  const API_URL = 'https://randomuser.me/api/?results=5&inc=picture,location,email';
  const MISSING_TEXT = 'Не вказано';

  function text(value) {
    return typeof value === 'string' && value.trim() ? value : MISSING_TEXT;
  }

  function pictureUrl(value) {
    if (typeof value !== 'string') return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch {
      return '';
    }
  }

  function normalizeUsers(payload) {
    if (payload && Object.prototype.hasOwnProperty.call(payload, 'error')) {
      throw new Error('API returned an error');
    }
    if (!payload || !Array.isArray(payload.results) || payload.results.length === 0) {
      throw new Error('Invalid or empty results');
    }

    return payload.results.map(function (user) {
      if (!user || typeof user !== 'object' || Array.isArray(user)) {
        throw new Error('Invalid user item');
      }
      const postcode = user.location?.postcode;
      return {
        picture: pictureUrl(user.picture?.large),
        city: text(user.location?.city),
        country: text(user.location?.country),
        postcode: typeof postcode === 'number' && Number.isFinite(postcode)
          ? String(postcode) : text(postcode),
        email: text(user.email),
      };
    });
  }

  function loadUsers(fetchImpl = fetch) {
    return fetchImpl(API_URL)
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP error: ' + response.status);
        }
        return response.json();
      })
      .then(function (payload) {
        const cards = normalizeUsers(payload);
        if (cards.length !== 5) {
          throw new Error('Expected exactly 5 users');
        }
        return cards;
      });
  }

  const api = { loadUsers, normalizeUsers };
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.LabApi = api;
  }
})(globalThis);
