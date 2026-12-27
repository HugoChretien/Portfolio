/* Scout — assistant de visite pour sites statiques. No external dependencies. */
(function () {
  'use strict';
  const DEFAULT_COPY = {
    greeting: 'Bienvenue ! Je peux te présenter les fonctionnalités importantes de ce projet.',
    start: 'Démarrer la visite', later: 'Plus tard', close: 'Fermer',
    previous: 'Précédent', next: 'Suivant', finish: 'Terminer',
    doneTitle: 'Visite terminée', done: 'Tu connais maintenant les principales fonctionnalités. À toi de les explorer !',
    restart: 'Recommencer', unavailable: 'Cette étape n’est pas disponible sur cette page.',
    noSteps: 'Aucune étape de visite n’est disponible sur cette page.',
    actionError: 'Cette étape n’a pas pu être ouverte.'
  };
  const clamp = (x, min, max) => Math.min(Math.max(x, min), Math.max(min, max));
  const overlap = (a,b) => Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)) *
                             Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  const afterPaint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  class ScoutGuide {
    constructor({tour = {}, name = 'Scout', copy = {}, actions = {}, onStep = null, onFinish = null} = {}) {
      this.tour = tour;
      this.steps = Array.isArray(tour.steps) ? tour.steps : [];
      this.name = name;
      this.copy = {...DEFAULT_COPY, ...copy};
      this.actions = actions;
      this.onStep = onStep;
      this.onFinish = onFinish;
      this.abort = new AbortController();
      this.index = -1;
      this.mode = 'idle';
      this.target = null;
      this.motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.stepController = null;
      this.frame = 0;
      this.render();
      this.bind();
      this.layout();
    }
    static waitForElement(find, signal) {
      if (signal.aborted) return Promise.resolve(null);
      const element = find();
      if (element) return Promise.resolve(element);

      return new Promise(resolve => {
        function finish(target) {
          observer.disconnect();
          window.clearTimeout(timeout);
          signal.removeEventListener('abort', cancel);
          resolve(target);
        }

        function cancel() {
          finish(null);
        }

        const observer = new MutationObserver(() => {
          const target = find();
          if (target) finish(target);
        });
        const timeout = window.setTimeout(cancel, 2500);
        signal.addEventListener('abort', cancel, {once: true});
        observer.observe(document.body, {subtree: true, childList: true, attributes: true});
      });
    }
    render() {
      const root = document.createElement('div');
      root.className = 'scout-guide';
      root.dataset.state = 'idle';
      root.dataset.direction = 'none';
      root.innerHTML = `
        <div class="scout-guide__highlight" aria-hidden="true" hidden></div>
        <div class="scout-guide__anchor">
          <button type="button" class="scout-guide__launcher" aria-expanded="false">
            <span class="scout-guide__figure" aria-hidden="true">
              <span class="scout-guide__shadow"></span>
              <span class="scout-guide__float">
                <span class="scout-guide__part scout-guide__arm scout-guide__arm--left"></span>
                <span class="scout-guide__part scout-guide__arm scout-guide__arm--right"></span>
                <span class="scout-guide__part scout-guide__body"></span>
                <span class="scout-guide__head-group">
                  <span class="scout-guide__part scout-guide__head"></span>
                  <span class="scout-guide__eyes">
                    <span class="scout-guide__eye"></span><span class="scout-guide__eye"></span>
                  </span>
                </span>
              </span>
            </span>
          </button>
        </div>
        <section class="scout-guide__panel" role="dialog" aria-modal="false" hidden>
          <div class="scout-guide__panel-top">
            <span class="scout-guide__name"></span>
            <button type="button" class="scout-guide__close" aria-label="Fermer">×</button>
          </div>
          <div class="scout-guide__content" aria-live="polite">
            <p class="scout-guide__progress" hidden></p>
            <h2 class="scout-guide__title"></h2>
            <p class="scout-guide__description"></p>
          </div>
          <div class="scout-guide__actions">
            <button type="button" class="scout-guide__secondary"></button>
            <button type="button" class="scout-guide__primary"></button>
          </div>
        </section>`;
      document.body.appendChild(root);
      this.root = root;
      const find = cls => root.querySelector('.scout-guide__' + cls);
      ['anchor','launcher','highlight','panel','name','close','progress','title','description','secondary','primary','eyes'].forEach(k => this[k+'El'] = find(k));
      const uid = 'scout-' + Math.random().toString(36).slice(2);
      this.panelEl.id = uid + '-panel';
      this.titleEl.id = uid + '-title';
      this.panelEl.setAttribute('aria-labelledby', this.titleEl.id);
      this.launcherEl.setAttribute('aria-controls', this.panelEl.id);
      this.launcherEl.setAttribute('aria-haspopup', 'dialog');
      this.launcherEl.setAttribute('aria-label', this.name + ' : ouvrir le guide');
      this.closeEl.setAttribute('aria-label', this.copy.close);
      this.nameEl.textContent = this.name;
    }
    bind() {
      const options = {signal: this.abort.signal};
      this.launcherEl.addEventListener('click', () => this.mode === 'idle' ? this.open() : this.close(true), options);
      this.closeEl.addEventListener('click', () => this.close(true), options);
      this.primaryEl.addEventListener('click', () => {
        if (this.mode === 'welcome' || this.mode === 'done') this.showStep(0,1);
        else if (this.mode === 'tour' && this.index === this.steps.length-1) this.finish();
        else if (this.mode === 'tour') this.showStep(this.index+1,1);
      }, options);
      this.secondaryEl.addEventListener('click', () => {
        if (this.mode === 'tour' && this.index > 0) this.showStep(this.index-1,-1);
        else this.close(true);
      }, options);
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !e.defaultPrevented && this.mode !== 'idle' &&
            !e.target.closest?.('[aria-modal="true"]')) this.close(true);
      }, options);
      const schedule = () => {
        if (this.frame) return;
        this.frame = requestAnimationFrame(() => { this.frame = 0; this.layout(); });
      };
      window.addEventListener('resize', schedule, options);
      window.addEventListener('scroll', schedule, {...options, passive:true, capture:true});
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', schedule, options);
        window.visualViewport.addEventListener('scroll', schedule, options);
      }
      window.addEventListener('pointermove', e => {
        if (this.motion.matches || e.pointerType === 'touch' || this.mode !== 'idle') return;
        const r = this.eyesEl.getBoundingClientRect();
        const dx = clamp((e.clientX-r.left-r.width/2)/40,-3,3);
        const dy = clamp((e.clientY-r.top-r.height/2)/40,-2,2);
        this.eyesEl.style.setProperty('--scout-look-x',dx+'px');
        this.eyesEl.style.setProperty('--scout-look-y',dy+'px');
      }, {...options, passive:true});
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(schedule);
        this.resizeObserver.observe(this.panelEl);
        this.resizeObserver.observe(document.body);
      }
    }
    setTarget(target) {
      if (this.target && this.resizeObserver) this.resizeObserver.unobserve(this.target);
      this.target = target || null;
      if (this.target && this.resizeObserver) this.resizeObserver.observe(this.target);
    }
    setState(state, direction='none') {
      this.root.dataset.state = state;
      this.root.dataset.direction = direction;
    }
    openPanel() {
      this.panelEl.hidden = false;
      this.launcherEl.setAttribute('aria-expanded','true');
      this.launcherEl.setAttribute('aria-label',this.name+' : fermer le guide');
    }
    open() {
      this.stepController?.abort();
      this.mode = 'welcome'; this.index = -1; this.setTarget(null);
      this.secondaryEl.disabled = false;
      this.openPanel();
      this.setState('greeting');
      this.updatePanel(this.tour.title || 'Découvrir le projet', this.tour.intro || this.copy.greeting, '', this.copy.later, this.copy.start);
      this.primaryEl.disabled = !this.steps.length;
      if (!this.steps.length) this.descriptionEl.textContent = this.copy.noSteps;
      this.layout();
      this.primaryEl.focus({preventScroll:true});
    }
    updatePanel(title, description, progress, secondary, primary) {
      this.titleEl.textContent = title;
      this.descriptionEl.textContent = description;
      this.progressEl.textContent = progress;
      this.progressEl.hidden = !progress;
      this.secondaryEl.textContent = secondary;
      this.primaryEl.textContent = primary;
      this.primaryEl.disabled = false;
    }
    resolve(selector) {
      if (typeof selector !== 'string' || !selector.trim()) return null;
      try {
        const node = document.querySelector(selector);
        return node && node.getClientRects().length ? node : null;
      } catch (_) { return null; }
    }
    async showStep(start, direction=1) {
      this.stepController?.abort();
      this.stepController = new AbortController();
      const {signal} = this.stepController;
      this.mode = 'tour';
      this.openPanel();
      this.setState('thinking');
      this.setTarget(null);
      this.highlightEl.hidden = true;
      this.primaryEl.disabled = true;
      this.secondaryEl.disabled = true;
      for (let i=start; i>=0 && i<this.steps.length; i+=direction) {
        const step = this.steps[i];
        if (!step || typeof step !== 'object') continue;
        if (step.action) {
          const fn = this.actions[step.action];
          if (typeof fn !== 'function') continue;
          try {
            await fn(step, this, signal);
          } catch (error) {
            if (signal.aborted) return;
            console.warn('[Scout]', this.copy.actionError, error);
            continue;
          }
          if (signal.aborted) return;
        }
        await afterPaint();
        if (signal.aborted) return;
        const target = this.resolve(step.target);
        if (!target && step.target) {
          console.info('[Scout] '+this.copy.unavailable,step.target);
          continue;
        }
        this.index = i;
        this.setTarget(target);
        this.updatePanel(step.title || 'Fonctionnalité', step.text || '', (i+1)+' / '+this.steps.length,
          i>0 ? this.copy.previous : this.copy.later, i===this.steps.length-1 ? this.copy.finish : this.copy.next);
        this.secondaryEl.disabled = false;
        this.setState('moving');
        if (target) {
          const reduced = this.motion.matches;
          const previousRect = target.getBoundingClientRect();
          if (previousRect.top < 12 || previousRect.bottom > window.innerHeight - 12) {
            target.scrollIntoView({block:'center', inline:'nearest', behavior: reduced ? 'instant' : 'smooth'});
          }
        }
        this.layout();
        window.setTimeout(() => {
          if (signal.aborted) return;
          this.setState('explaining', this.root.dataset.direction);
          this.layout();
        }, this.motion.matches ? 0 : 500);
        this.primaryEl.focus({preventScroll:true});
        if (typeof this.onStep === 'function') this.onStep(step,i);
        return;
      }
      if (direction < 0) {
        this.open();
        this.secondaryEl.disabled = false;
      } else if (this.index === -1) {
        this.open();
        this.descriptionEl.textContent = this.copy.noSteps;
        this.primaryEl.disabled = true;
        this.secondaryEl.focus({preventScroll:true});
      } else {
        this.finish();
      }
    }
    finish() {
      this.stepController?.abort(); this.mode = 'done'; this.setTarget(null);
      this.setState('success'); this.openPanel();
      this.updatePanel(this.copy.doneTitle,this.tour.outro || this.copy.done,'',this.copy.close,this.copy.restart);
      this.secondaryEl.disabled = false;
      this.layout();
      if (typeof this.onFinish === 'function') this.onFinish();
    }
    close(focus=false) {
      this.stepController?.abort(); this.mode = 'idle'; this.index = -1; this.setTarget(null);
      this.secondaryEl.disabled = false;
      this.panelEl.hidden = true;
      this.launcherEl.setAttribute('aria-expanded','false');
      this.launcherEl.setAttribute('aria-label',this.name+' : ouvrir le guide');
      this.setState('idle'); this.layout();
      if (focus) this.launcherEl.focus({preventScroll:true});
    }
    layout() {
      const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
      const m = 14, gap = 10;
      const a = this.anchorEl.getBoundingClientRect(), rw = a.width, rh = a.height;
      const panel = this.panelEl, open = !panel.hidden;
      const pw = open ? panel.offsetWidth : 0, ph = open ? panel.offsetHeight : 0;
      const tr = this.target && this.target.isConnected ? this.target.getBoundingClientRect() : null;
      const onScreen = tr && tr.width > 0 && tr.height > 0 && tr.bottom > 0 && tr.top < vh && tr.right > 0 && tr.left < vw;
      let ax = vw-rw-m, ay = vh-rh-m, px = vw-pw-m, py = ay-ph-gap;
      this.highlightEl.hidden = !onScreen;
      if (onScreen) {
        const target = {x:Math.max(3,tr.left-5),y:Math.max(3,tr.top-5),
          w:Math.max(0,Math.min(vw-3,tr.right+5)-Math.max(3,tr.left-5)),
          h:Math.max(0,Math.min(vh-3,tr.bottom+5)-Math.max(3,tr.top-5))};
        Object.assign(this.highlightEl.style,{left:target.x+'px',top:target.y+'px',width:target.w+'px',height:target.h+'px'});
        if (open && vw>=640 && pw+rw+gap+2*m<=vw) {
          const gw=pw+rw+gap, gh=Math.max(ph,rh);
          const cx=target.x+target.w/2, cy=target.y+target.h/2;
          const candidates=[
            {x:target.x+target.w+gap,y:cy-gh/2,robotFirst:true},
            {x:target.x-gw-gap,y:cy-gh/2,robotFirst:false},
            {x:cx-gw/2,y:target.y+target.h+gap,robotFirst:true},
            {x:cx-gw/2,y:target.y-gh-gap,robotFirst:true}
          ].map(c=>({...c,x:clamp(c.x,m,vw-gw-m),y:clamp(c.y,m,vh-gh-m)}));
          const score = c=>overlap({x:c.x,y:c.y,w:gw,h:gh},target)*20+
            Math.hypot(c.x+gw/2-cx,c.y+gh/2-cy);
          candidates.sort((a,b)=>score(a)-score(b));
          const b=candidates[0];
          ax=b.x+(b.robotFirst?0:pw+gap); px=b.x+(b.robotFirst?rw+gap:0);
          ay=b.y+(gh-rh)/2; py=b.y+(gh-ph)/2;
        } else if (open) {
          px=vw-pw-m; py=vh-ph-m; ax=vw-rw-m; ay=py-rh-gap;
          const topGroup={x:px,y:m,w:pw,h:ph+rh+gap};
          const bottomGroup={x:px,y:ay,w:pw,h:ph+rh+gap};
          if (overlap(topGroup,target)<overlap(bottomGroup,target)) {
            py=m; ay=py+ph+gap;
          }
        }
        const targetCenter = target.x+target.w/2;
        this.root.dataset.direction = targetCenter < ax+rw/2 ? 'left' : 'right';
      } else {
        this.root.dataset.direction = 'none';
        if (open && py<m) { py=m; ay=Math.max(m,vh-rh-m); }
      }
      ax=clamp(ax,m,vw-rw-m); ay=clamp(ay,m,vh-rh-m);
      px=clamp(px,m,vw-pw-m); py=clamp(py,m,vh-ph-m);
      this.anchorEl.style.transform = 'translate3d('+Math.round(ax)+'px,'+Math.round(ay)+'px,0)';
      if (open) {panel.style.left=Math.round(px)+'px';panel.style.top=Math.round(py)+'px';}
    }
    destroy() {
      this.stepController?.abort(); this.abort.abort();
      if (this.frame) cancelAnimationFrame(this.frame);
      if (this.resizeObserver) this.resizeObserver.disconnect();
      this.root.remove();
    }
  }
  window.ScoutGuide = ScoutGuide;
})();
