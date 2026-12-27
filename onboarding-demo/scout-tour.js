(function () {
  'use strict';

  const {ScoutGuide} = window;
  const timeline = 'main [role="tab"][id$="-trigger-timeline"]';

  function goTo(route) {
    if (window.location.hash !== route) window.location.hash = route;
  }

  async function mark(name, find, signal) {
    const element = await ScoutGuide.waitForElement(find, signal);
    if (!signal.aborted && element) element.dataset.scoutTarget = name;
  }

  function show(route, name, selector) {
    return async (_step, _guide, signal) => {
      goTo(route);
      await mark(name, () => document.querySelector(selector), signal);
    };
  }

  const tour = {
    title: 'Découvrir Onboarding RH',
    intro: 'Suis le parcours d’un dossier, de la demande de recrutement à l’arrivée, puis découvre le suivi des budgets et des e-mails.',
    outro: 'Tu peux explorer les dossiers et prévisualiser les modèles. Les données et les envois de la démo sont fictifs.',
    steps: [
      {
        target: '[data-scout-target="dashboard"]',
        action: 'highlightDashboard',
        title: 'Voir les échéances RH',
        text: 'Les cartes du tableau de bord regroupent les arrivées, les fins de contrat et les recrutements finalisés. Elles ouvrent les listes pour passer du suivi global aux dossiers concernés.'
      },
      {
        target: '[data-scout-target="recruitment"]',
        action: 'highlightRecruitment',
        title: 'Suivre les demandes de recrutement',
        text: 'Le tableau regroupe le statut, les dates prévues et le suivi des CV. Les filtres aident à retrouver les demandes qui concernent ton site ou ta direction.'
      },
      {
        target: '[data-scout-target="timeline"]',
        action: 'highlightTimeline',
        title: 'Préparer l’arrivée de Lina',
        text: 'La timeline et la check-list du dossier de Lina Vermeil regroupent les tâches d’intégration et leurs échéances. Tu peux voir ce qui est terminé et ce qui reste à faire.'
      },
      {
        target: '[data-scout-target="budget"]',
        action: 'highlightBudget',
        title: 'Suivre le budget par année',
        text: 'Filtre les négociations par année, statut ou état pour retrouver les montants et le reste à charge associés aux contrats.'
      },
      {
        target: '[data-scout-target="email-preview"]',
        action: 'highlightEmail',
        title: 'Prévisualiser un e-mail',
        text: 'Les modèles sont classés par étape et filtrables par site ou destinataire. Prévisualise un message de pré-arrivée pour vérifier ce que son destinataire recevrait.'
      }
    ]
  };

  document.body.dataset.scoutTheme = 'onboarding';
  new ScoutGuide({
    tour,
    actions: {
      highlightDashboard: show('#/', 'dashboard', 'main a[href="#/jeunes?periode=arrivees-mois"]'),
      highlightRecruitment: show('#/recrutement', 'recruitment', 'main thead'),
      async highlightTimeline(_step, _guide, signal) {
        goTo('#/jeunes/dossier-1');
        const tab = await ScoutGuide.waitForElement(() => document.querySelector(timeline), signal);
        if (signal.aborted || !tab) return;
        if (tab.getAttribute('aria-selected') !== 'true') {
          tab.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
        }
        await mark('timeline', () => document.querySelector(timeline + '[aria-selected="true"]'), signal);
      },
      highlightBudget: show('#/budget', 'budget', 'main button[aria-label="Année"]'),
      async highlightEmail(_step, _guide, signal) {
        goTo('#/templates-email');
        await mark('email-preview', () => {
          if (!document.getElementById('step-arrivee')) return null;
          return Array.from(document.querySelectorAll('main button'))
            .find(button => button.textContent.trim() === 'Prévisualiser');
        }, signal);
      }
    }
  });
})();
