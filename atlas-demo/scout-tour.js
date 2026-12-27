(function () {
  'use strict';

  const {ScoutGuide} = window;
  const countrySearch = '#root input[placeholder="Rechercher un pays…"]';
  const countryLink = '#root .countries-page .country-name-link';

  async function showCountries(signal) {
    if (document.querySelector(countrySearch)) return;
    const button = await ScoutGuide.waitForElement(
      () => document.querySelector('#root .nav button[aria-label="Tableau Pays"]'), signal
    );
    if (!signal.aborted) button?.click();
  }

  async function showExampleCountry(signal) {
    await showCountries(signal);
    const country = await ScoutGuide.waitForElement(() =>
      document.querySelector(countryLink + '[aria-label="Ouvrir la fiche Canada"]') ||
      document.querySelector(countryLink), signal
    );
    if (!signal.aborted) country?.click();
  }

  function findButton(selector, label) {
    return Array.from(document.querySelectorAll(selector))
      .find(button => button.textContent.trim() === label);
  }

  async function showSubmenuView(menu, label, signal) {
    const toggle = await ScoutGuide.waitForElement(
      () => document.querySelector('#root .nav button[aria-controls="' + menu + '"]'), signal
    );
    if (signal.aborted || !toggle) return;
    if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();

    const button = await ScoutGuide.waitForElement(
      () => findButton('#' + menu + ':not([hidden]) button', label), signal
    );
    if (!signal.aborted) button?.click();
  }

  async function showNoteMonitoring(signal) {
    await showSubmenuView('migration-submenu', 'Pilotage', signal);
    const button = await ScoutGuide.waitForElement(
      () => findButton('.pilotage-navigation button', 'Suivi des notes'), signal
    );
    if (!signal.aborted && button && button.getAttribute('aria-current') !== 'page') {
      button.click();
    }
  }

  function highlight(name, find, navigate) {
    return async (_step, _guide, signal) => {
      if (!find()) await navigate(signal);
      const element = await ScoutGuide.waitForElement(find, signal);
      if (!signal.aborted && element) element.dataset.scoutTarget = name;
    };
  }

  const tour = {
    title: 'Découvrir Atlas',
    intro: 'Atlas centralise les informations utiles aux équipes qui administrent le Volontariat international en entreprise (V.I.E.), pays par pays. Je te montre comment elles consultent et maintiennent ce référentiel.',
    outro: 'Tu peux maintenant explorer les fiches pays, les correspondants et le suivi des mises à jour.',
    steps: [
      {
        target: '[data-scout-target="country-search"]',
        action: 'highlightCountries',
        title: 'Comparer les pays dans un même tableau',
        text: 'Le Tableau Pays réunit le statut d’ouverture, le nombre de V.I.E. actifs et les conditions particulières. La recherche et les filtres par statut et par zone permettent de repérer rapidement les pays concernés.'
      },
      {
        target: '[data-scout-target="country-notes"]',
        action: 'highlightCountryNotes',
        title: 'Consulter les règles d’une mission V.I.E.',
        text: 'La fiche pays rassemble les conditions de mission, les informations sur le visa et le titre de séjour, ainsi que la Note Pays. Les équipes disposent ainsi d’une référence commune pour préparer une mobilité.'
      },
      {
        target: '[data-scout-target="correspondent-directory"]',
        action: 'highlightCorrespondents',
        title: 'Identifier les correspondants',
        text: 'L’annuaire permet de rechercher un correspondant, une entité ou un pays et de voir les affectations. Les équipes savent qui contacter et peuvent tenir le réseau à jour quand les interlocuteurs changent.'
      },
      {
        target: '[data-scout-target="migration-requests"]',
        action: 'highlightRequests',
        title: 'Suivre une mise à jour jusqu’à sa diffusion',
        text: 'Chaque demande de mise à jour indique le pays, son statut et la prochaine action. Les équipes peuvent suivre une correction et repérer les dossiers qui attendent une validation ou une diffusion.'
      },
      {
        target: '[data-scout-target="note-monitoring"]',
        action: 'highlightMonitoring',
        title: 'Prioriser les Notes Pays à revoir',
        text: 'Le pilotage distingue les notes à jour de celles à actualiser et aide à repérer les traductions anglaises manquantes. La vue d’ensemble permet de choisir les prochaines fiches à traiter.'
      }
    ]
  };

  new ScoutGuide({
    tour,
    actions: {
      highlightCountries: highlight('country-search',
        () => document.querySelector(countrySearch)?.closest('.filter-bar'),
        showCountries
      ),
      highlightCountryNotes: highlight('country-notes',
        () => document.getElementById('country-notes-title'),
        showExampleCountry
      ),
      highlightCorrespondents: highlight('correspondent-directory',
        () => document.querySelector('#root main input[aria-label^="Rechercher un correspondant"]'),
        signal => showSubmenuView('correspondents-submenu', 'MAJ', signal)
      ),
      highlightRequests: highlight('migration-requests', () => {
        const filters = document.querySelector('#root main .request-search');
        return filters?.closest('section')?.querySelector('.data-table thead') ||
          filters?.closest('.filter-bar');
      }, signal => showSubmenuView('migration-submenu', 'MAJ', signal)),
      highlightMonitoring: highlight('note-monitoring',
        () => document.getElementById('pilotage-note-sort'),
        showNoteMonitoring
      )
    }
  });
})();
