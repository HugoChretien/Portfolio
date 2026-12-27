(function () {
  'use strict';

  const {ScoutGuide} = window;
  const search = '#root input[placeholder="Rechercher un pays…"]';
  const countryButton = '#root .country-name-link';
  const exampleCountry = countryButton + '[aria-label="Ouvrir la fiche Canada"]';

  function waitFor(selector, signal) {
    return ScoutGuide.waitForElement(() => document.querySelector(selector), signal);
  }

  async function showCountries(signal) {
    if (document.querySelector(search)) return;
    const tab = await waitFor('#root .nav button[aria-label="Tableau Pays"]', signal);
    if (!signal.aborted) tab?.click();
  }

  async function findCountry(signal) {
    await showCountries(signal);
    const first = await waitFor(countryButton, signal);
    return document.querySelector(exampleCountry) || first;
  }

  async function showCountry(signal) {
    if (document.querySelector('#root .cartouche-title')) return;
    const country = await findCountry(signal);
    if (!signal.aborted) country?.click();
  }

  async function mark(name, find, signal) {
    const element = await ScoutGuide.waitForElement(find, signal);
    if (!signal.aborted && element) element.dataset.scoutTarget = name;
  }

  const tour = {
    title: 'Découvrir Atlas',
    intro: 'Je te montre comment retrouver un pays, consulter sa Note Pays et identifier les correspondants V.I.E.',
    outro: 'Tu peux maintenant choisir un autre pays et comparer ses informations dans le Tableau Pays.',
    steps: [
      {
        target: '[data-scout-target="country-search"]',
        action: 'highlightSearch',
        title: 'Trouver un pays',
        text: 'Recherche un pays par son nom ou combine les filtres par statut et par zone. Tu peux ainsi cibler les pays pertinents pour un projet de mobilité V.I.E.'
      },
      {
        target: '[data-scout-target="country-link"]',
        action: 'highlightCountry',
        title: 'Ouvrir une fiche pays',
        text: 'La liste résume la situation du pays, ses indicateurs et les éventuelles conditions spécifiques. Clique sur son nom pour accéder à sa fiche détaillée.'
      },
      {
        target: '[data-scout-target="country-notes"]',
        action: 'highlightNotes',
        title: 'Consulter la Note Pays V.I.E.',
        text: 'Cette rubrique rassemble les documents de référence disponibles. Elle permet de retrouver la note du pays et, lorsqu’une traduction existe, sa version anglaise.'
      },
      {
        target: '[data-scout-target="country-contacts"]',
        action: 'highlightContacts',
        title: 'Identifier les correspondants V.I.E.',
        text: 'La fiche indique les contacts locaux et leurs rôles. Tu sais à qui adresser une question sur le programme V.I.E. dans ce pays.'
      }
    ]
  };

  new ScoutGuide({
    tour,
    actions: {
      async highlightSearch(_step, _guide, signal) {
        await showCountries(signal);
        await mark('country-search', () => document.querySelector(search), signal);
      },
      async highlightCountry(_step, _guide, signal) {
        const country = await findCountry(signal);
        if (!signal.aborted && country) {
          document.querySelector('[data-scout-target="country-link"]')?.removeAttribute('data-scout-target');
          country.dataset.scoutTarget = 'country-link';
        }
      },
      async highlightNotes(_step, _guide, signal) {
        await showCountry(signal);
        await mark('country-notes', () => document.getElementById('country-notes-title'), signal);
      },
      async highlightContacts(_step, _guide, signal) {
        await showCountry(signal);
        await mark('country-contacts', () => Array.from(document.querySelectorAll('#root h2'))
          .find(heading => heading.textContent.trim() === 'Correspondants V.I.E'), signal);
      }
    }
  });
})();
