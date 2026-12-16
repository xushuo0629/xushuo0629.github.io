(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const $ = (selector, scope = doc) => scope.querySelector(selector);
  const $$ = (selector, scope = doc) => Array.from(scope.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  let prefersReduced = motionQuery.matches;

  /* ------------------------------------------------------------------------
     Color theme (light default, dark optional via header toggle)
     ------------------------------------------------------------------------ */

  const themeToggle = $('.theme-toggle');
  const themeMeta = $('meta[name="theme-color"]');
  const themeColors = { light: '#F6F5F0', dark: '#101319' };
  let currentTheme = root.dataset.theme === 'dark' ? 'dark' : 'light';

  function applyTheme(theme, persist) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    if (currentTheme === 'dark') {
      root.dataset.theme = 'dark';
    } else {
      root.removeAttribute('data-theme');
    }
    if (themeMeta) themeMeta.setAttribute('content', themeColors[currentTheme]);
    if (themeToggle) {
      const isDark = currentTheme === 'dark';
      const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
      themeToggle.setAttribute('aria-pressed', String(isDark));
      themeToggle.setAttribute('aria-label', label);
      themeToggle.title = label;
    }
    if (persist) {
      try {
        localStorage.setItem('theme', currentTheme);
      } catch (error) {}
    }
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: currentTheme } }));
  }

  applyTheme(currentTheme, false);

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark', true);
    });
  }

  /* ------------------------------------------------------------------------
     Header shadow, scroll progress, mobile menu, active nav link
     ------------------------------------------------------------------------ */

  const header = $('.site-header');
  const progressBar = $('#scroll-progress-bar');
  let scrollQueued = false;

  function updateScrollUi() {
    const y = window.scrollY || window.pageYOffset || 0;
    if (header) header.classList.toggle('is-scrolled', y > 16);
    if (progressBar) {
      const scrollable = root.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? clamp(y / scrollable, 0, 1) : 0;
      progressBar.style.width = `${(ratio * 100).toFixed(2)}%`;
    }
    scrollQueued = false;
  }

  window.addEventListener('scroll', () => {
    if (!scrollQueued) {
      scrollQueued = true;
      window.requestAnimationFrame(updateScrollUi);
    }
  }, { passive: true });
  updateScrollUi();

  const navToggle = $('.nav-toggle');
  const navMenu = $('#primary-menu');
  const navAnchors = $$('.nav-links a');

  function closeMenu() {
    if (!navMenu || !navToggle) return;
    navMenu.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
  }

  if (navToggle && navMenu) {
    navToggle.addEventListener('click', () => {
      const open = navMenu.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
    });

    navAnchors.forEach((link) => link.addEventListener('click', closeMenu));

    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMenu();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 860) closeMenu();
    });
  }

  const trackedSections = [doc.querySelector('.hero'), ...['about', 'research', 'experience', 'publications', 'contact']
    .map((id) => doc.getElementById(id))]
    .filter(Boolean);

  if ('IntersectionObserver' in window && trackedSections.length) {
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        navAnchors.forEach((link) => {
          if (link.getAttribute('href') === `#${id}`) {
            link.setAttribute('aria-current', 'true');
          } else {
            link.removeAttribute('aria-current');
          }
        });
      });
    }, { rootMargin: '-38% 0px -55% 0px', threshold: 0 });

    trackedSections.forEach((section) => sectionObserver.observe(section));
  }

  /* ------------------------------------------------------------------------
     Reveal-on-scroll
     ------------------------------------------------------------------------ */

  const revealItems = $$('.reveal');
  if (prefersReduced || !('IntersectionObserver' in window)) {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    revealItems.forEach((item) => revealObserver.observe(item));
  }

  /* ------------------------------------------------------------------------
     Research interests — animated figure previews
     ------------------------------------------------------------------------ */

  function initResearchVisuals() {
    const grid = $('.research-grid');
    if (!grid) return;
    const cards = $$('[data-research-card]', grid);
    if (!cards.length) return;

    const stackedQuery = window.matchMedia('(max-width: 900px)');
    let hoverCard = null;
    let focusCard = null;
    let tapCard = null;
    let visible = false;
    let raf = 0;

    const update = () => {
      raf = 0;
      let active = null;

      if (!prefersReduced && visible && !document.hidden) {
        const viewport = window.innerHeight;
        const candidates = cards
          .map((card) => ({ card, rect: card.getBoundingClientRect() }))
          .filter(({ rect }) => rect.bottom > 140 && rect.top < viewport * 0.88);

        const pinned = [hoverCard, focusCard, tapCard].find(
          (card) => card && candidates.some((item) => item.card === card)
        );
        active = pinned || null;

        if (!active && candidates.length) {
          if (stackedQuery.matches) {
            active = candidates
              .slice()
              .sort((a, b) =>
                Math.abs(a.rect.top + a.rect.height / 2 - viewport * 0.52) -
                Math.abs(b.rect.top + b.rect.height / 2 - viewport * 0.52)
              )[0].card;
          } else {
            const rect = grid.getBoundingClientRect();
            const progress = (viewport * 0.76 - rect.top) / Math.min(rect.height, viewport * 0.76);
            const index = clamp(Math.floor(progress * cards.length), 0, cards.length - 1);
            active = cards[index];
          }
        }
      }

      cards.forEach((card) => {
        card.toggleAttribute('data-active', card === active);
      });
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    cards.forEach((card) => {
      card.addEventListener('pointerenter', (event) => {
        if (!finePointerQuery.matches || event.pointerType === 'touch') return;
        hoverCard = card;
        schedule();
      });
      card.addEventListener('pointerleave', () => {
        if (hoverCard === card) hoverCard = null;
        schedule();
      });
      card.addEventListener('click', () => {
        tapCard = card;
        schedule();
      });
      card.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        tapCard = card;
        schedule();
      });
      card.addEventListener('focusin', () => {
        focusCard = card;
        schedule();
      });
      card.addEventListener('focusout', (event) => {
        if (focusCard === card && !card.contains(event.relatedTarget)) focusCard = null;
        schedule();
      });
    });

    doc.addEventListener('pointerdown', (event) => {
      if (tapCard && !grid.contains(event.target)) {
        tapCard = null;
        schedule();
      }
    });

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (!visible) {
          hoverCard = null;
          focusCard = null;
          tapCard = null;
        }
        schedule();
      }, { threshold: 0 });
      observer.observe(grid);
    } else {
      visible = true;
      schedule();
    }

    window.addEventListener('scroll', () => {
      if (visible) schedule();
    }, { passive: true });
    window.addEventListener('resize', schedule);
    finePointerQuery.addEventListener?.('change', () => {
      hoverCard = null;
      schedule();
    });
    motionQuery.addEventListener?.('change', schedule);
    doc.addEventListener('visibilitychange', schedule);
  }

  initResearchVisuals();

  /* ------------------------------------------------------------------------
     Publication filters
     ------------------------------------------------------------------------ */

  const filterBar = $('#pub-filters');
  const filterButtons = $$('.filter-btn', filterBar || doc);
  const pubCards = $$('.pub-card');
  const pubGroups = $$('.pub-group');
  const pubCount = $('#pub-count');

  function applyFilter(filter) {
    let visibleTotal = 0;

    pubGroups.forEach((group) => {
      let visibleGroup = 0;
      $$('.pub-card', group).forEach((card) => {
        const show = filter === 'all' || card.dataset.type === filter;
        card.hidden = !show;
        if (show) {
          visibleGroup += 1;
          visibleTotal += 1;
        }
      });
      group.hidden = visibleGroup === 0;
      const groupCount = $('[data-group-count]', group);
      if (groupCount) groupCount.textContent = String(visibleGroup);
    });

    if (pubCount) {
      pubCount.textContent = filter === 'all'
        ? `Showing all ${pubCards.length} entries`
        : `Showing ${visibleTotal} of ${pubCards.length} entries`;
    }

    filterButtons.forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  if (filterBar && filterButtons.length) {
    filterBar.hidden = false;
    filterButtons.forEach((button) => {
      button.addEventListener('click', () => applyFilter(button.dataset.filter || 'all'));
    });
    const initialFilter = filterButtons.find((button) => button.classList.contains('is-active'));
    applyFilter(initialFilter ? initialFilter.dataset.filter : 'all');
  }

  /* ------------------------------------------------------------------------
     Portrait card tilt
     ------------------------------------------------------------------------ */

  function initTilt() {
    if (!finePointerQuery.matches) return;
    $$('[data-tilt]').forEach((wrap) => {
      const card = $('.portrait-card', wrap) || wrap;
      let raf = 0;
      let tiltX = 0;
      let tiltY = 0;

      wrap.addEventListener('pointermove', (event) => {
        if (prefersReduced || event.pointerType === 'touch') return;
        const rect = wrap.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width - 0.5;
        const py = (event.clientY - rect.top) / rect.height - 0.5;
        tiltX = clamp(-py * 10, -6, 6);
        tiltY = clamp(px * 12, -8, 8);
        if (!raf) {
          raf = window.requestAnimationFrame(() => {
            card.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`;
            raf = 0;
          });
        }
      });

      wrap.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }

  initTilt();

  /* ------------------------------------------------------------------------
     Cursor glow (desktop fine pointers only)
     ------------------------------------------------------------------------ */

  const cursorGlow = $('.cursor-glow');
  let glowX = window.innerWidth / 2;
  let glowY = window.innerHeight / 2;
  let glowTargetX = glowX;
  let glowTargetY = glowY;
  let glowActive = false;
  let glowRaf = 0;

  function glowStep() {
    glowX += (glowTargetX - glowX) * 0.16;
    glowY += (glowTargetY - glowY) * 0.16;
    if (cursorGlow) {
      cursorGlow.style.transform = `translate3d(${glowX.toFixed(2)}px, ${glowY.toFixed(2)}px, 0)`;
    }
    const dx = Math.abs(glowTargetX - glowX);
    const dy = Math.abs(glowTargetY - glowY);
    if (glowActive || dx > 0.15 || dy > 0.15) {
      glowRaf = window.requestAnimationFrame(glowStep);
    } else {
      glowRaf = 0;
    }
  }

  if (cursorGlow && finePointerQuery.matches) {
    window.addEventListener('pointermove', (event) => {
      if (prefersReduced || event.pointerType === 'touch') return;
      glowTargetX = event.clientX;
      glowTargetY = event.clientY;
      if (!glowActive) {
        glowX = glowTargetX;
        glowY = glowTargetY;
        glowActive = true;
        cursorGlow.classList.add('is-active');
      }
      if (!glowRaf) glowRaf = window.requestAnimationFrame(glowStep);
    }, { passive: true });

    const hideGlow = () => {
      glowActive = false;
      cursorGlow.classList.remove('is-active');
    };
    doc.addEventListener('mouseleave', hideGlow);
    window.addEventListener('blur', hideGlow);
  }

  /* ------------------------------------------------------------------------
     Interactive starfield + constellation particles
     ------------------------------------------------------------------------ */

  const STAR_PALETTES = {
    light: {
      stars: ['25, 29, 37', '32, 78, 216', '81, 89, 99', '37, 99, 235'],
      starAlpha: [0.1, 0.32],
      particles: ['32, 78, 216', '59, 130, 246', '81, 89, 99', '37, 99, 235'],
      particleAlpha: 0.46,
      line: '32, 78, 216',
      lineAlpha: 0.13,
      pointer: '32, 78, 216',
      pointerAlpha: 0.3,
      meteorTail: '32, 78, 216',
      meteorMid: '59, 130, 246',
      meteorHead: '25, 29, 37',
      meteorAlpha: 0.42
    },
    dark: {
      stars: ['255, 255, 255', '169, 192, 255', '125, 211, 252', '196, 181, 253'],
      starAlpha: [0.3, 0.85],
      particles: ['169, 192, 255', '125, 211, 252', '103, 232, 249', '147, 197, 253'],
      particleAlpha: 0.68,
      line: '169, 192, 255',
      lineAlpha: 0.16,
      pointer: '125, 211, 252',
      pointerAlpha: 0.4,
      meteorTail: '169, 192, 255',
      meteorMid: '125, 211, 252',
      meteorHead: '255, 255, 255',
      meteorAlpha: 0.85
    }
  };

  class Starfield {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true });
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.stars = [];
      this.particles = [];
      this.meteors = [];
      this.pointer = { x: 0, y: 0, active: false };
      this.running = false;
      this.raf = 0;
      this.lastTime = 0;
      this.elapsed = 0;
      this.nextMeteor = 4 + Math.random() * 6;
      this.resizeTimer = 0;
      this.reduced = prefersReduced;
      this.theme = currentTheme;

      this.tick = this.tick.bind(this);
      this.resize = this.resize.bind(this);

      if (!this.ctx) return;

      this.bindPointer();
      this.resize();

      window.addEventListener('resize', () => {
        window.clearTimeout(this.resizeTimer);
        this.resizeTimer = window.setTimeout(this.resize, 140);
      }, { passive: true });

      motionQuery.addEventListener?.('change', (event) => {
        this.setReduced(event.matches);
      });

      window.addEventListener('themechange', (event) => {
        this.theme = event.detail && event.detail.theme === 'dark' ? 'dark' : 'light';
        this.createScene();
        this.draw();
      });

      this.setReduced(this.reduced);
    }

    bindPointer() {
      window.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch') return;
        this.pointer.x = event.clientX;
        this.pointer.y = event.clientY;
        this.pointer.active = true;
      }, { passive: true });

      doc.addEventListener('mouseleave', () => {
        this.pointer.active = false;
      });
      window.addEventListener('blur', () => {
        this.pointer.active = false;
      });
    }

    resize() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      this.width = width;
      this.height = height;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.canvas.width = Math.round(width * this.dpr);
      this.canvas.height = Math.round(height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.createScene();

      if (this.reduced) {
        this.draw();
      }
    }

    createScene() {
      const { width, height } = this;
      const palette = STAR_PALETTES[this.theme] || STAR_PALETTES.light;
      const [minStarAlpha, maxStarAlpha] = palette.starAlpha;

      const starCount = clamp(Math.round((width * height) / 9000), 70, 220);
      this.stars = Array.from({ length: starCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.35 + Math.random() * 1.25,
        alpha: minStarAlpha + Math.random() * (maxStarAlpha - minStarAlpha),
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 1.1,
        depth: 0.3 + Math.random() * 0.7,
        color: palette.stars[Math.floor(Math.random() * palette.stars.length)]
      }));

      const particleCount = clamp(Math.round(width / 30), 16, 46);
      this.particles = Array.from({ length: particleCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 11,
        radius: 0.9 + Math.random() * 1.5,
        color: palette.particles[Math.floor(Math.random() * palette.particles.length)]
      }));

      this.meteors = [];
    }

    setReduced(reduced) {
      this.reduced = reduced;
      if (reduced) {
        this.stop();
        this.draw();
      } else {
        this.start();
      }
    }

    start() {
      if (this.running || this.reduced) return;
      this.running = true;
      this.lastTime = 0;
      this.raf = window.requestAnimationFrame(this.tick);
    }

    stop() {
      this.running = false;
      if (this.raf) {
        window.cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    tick(timestamp) {
      if (!this.running) return;
      if (!this.lastTime) this.lastTime = timestamp;
      const dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
      this.lastTime = timestamp;
      this.elapsed += dt;
      this.update(dt);
      this.draw();
      this.raf = window.requestAnimationFrame(this.tick);
    }

    update(dt) {
      const { width, height, pointer } = this;

      for (const star of this.stars) {
        star.phase += star.speed * dt;
      }

      for (const particle of this.particles) {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;

        if (pointer.active) {
          const dx = particle.x - pointer.x;
          const dy = particle.y - pointer.y;
          const distance = Math.hypot(dx, dy) || 1;
          if (distance < 170) {
            const force = (1 - distance / 170) * 26 * dt;
            particle.x += (dx / distance) * force;
            particle.y += (dy / distance) * force;
          }
        }

        if (particle.x < -24) particle.x = width + 24;
        if (particle.x > width + 24) particle.x = -24;
        if (particle.y < -24) particle.y = height + 24;
        if (particle.y > height + 24) particle.y = -24;
      }

      if (!this.reduced) {
        if (this.elapsed > this.nextMeteor) {
          this.spawnMeteor();
          this.elapsed = 0;
          this.nextMeteor = 7 + Math.random() * 9;
        }

        for (let i = this.meteors.length - 1; i >= 0; i -= 1) {
          const meteor = this.meteors[i];
          meteor.x += meteor.vx * dt;
          meteor.y += meteor.vy * dt;
          meteor.life += dt;
          if (meteor.life > meteor.maxLife || meteor.x < -260 || meteor.x > width + 260 || meteor.y > height + 260) {
            this.meteors.splice(i, 1);
          }
        }
      }
    }

    spawnMeteor() {
      const fromLeft = Math.random() < 0.5;
      const angle = fromLeft
        ? (Math.PI / 4) + (Math.random() - 0.5) * 0.2
        : (Math.PI * 3 / 4) + (Math.random() - 0.5) * 0.2;
      const speed = 580 + Math.random() * 260;
      this.meteors.push({
        x: fromLeft ? Math.random() * this.width * 0.45 : this.width * 0.55 + Math.random() * this.width * 0.45,
        y: -30 + Math.random() * this.height * 0.28,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.45,
        length: 110 + Math.random() * 80
      });
    }

    draw() {
      const ctx = this.ctx;
      if (!ctx) return;

      const { width, height, pointer } = this;
      const palette = STAR_PALETTES[this.theme] || STAR_PALETTES.light;
      const pointerActive = pointer.active && !this.reduced;
      const parallaxX = pointerActive ? ((pointer.x - width / 2) / width) * 26 : 0;
      const parallaxY = pointerActive ? ((pointer.y - height / 2) / height) * 26 : 0;

      ctx.clearRect(0, 0, width, height);

      // Distant stars
      for (const star of this.stars) {
        const twinkle = 0.7 + 0.3 * Math.sin(star.phase);
        const alpha = star.alpha * twinkle;
        const x = star.x + parallaxX * star.depth;
        const y = star.y + parallaxY * star.depth;
        ctx.beginPath();
        ctx.fillStyle = `rgba(${star.color}, ${alpha.toFixed(3)})`;
        ctx.arc(x, y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Constellation lines between nearby particles
      ctx.lineWidth = 0.7;
      for (let i = 0; i < this.particles.length; i += 1) {
        const a = this.particles[i];
        for (let j = i + 1; j < this.particles.length; j += 1) {
          const b = this.particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distanceSq = dx * dx + dy * dy;
          if (distanceSq < 132 * 132) {
            const distance = Math.sqrt(distanceSq);
            const alpha = (1 - distance / 132) * palette.lineAlpha;
            ctx.strokeStyle = `rgba(${palette.line}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Pointer connections
      if (pointerActive) {
        for (const particle of this.particles) {
          const dx = particle.x - pointer.x;
          const dy = particle.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 170) {
            const alpha = (1 - distance / 170) * palette.pointerAlpha;
            ctx.strokeStyle = `rgba(${palette.pointer}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(particle.x, particle.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      // Particles
      for (const particle of this.particles) {
        ctx.beginPath();
        ctx.fillStyle = `rgba(${particle.color}, ${palette.particleAlpha})`;
        ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shooting stars
      for (const meteor of this.meteors) {
        const progress = meteor.life / meteor.maxLife;
        const fade = Math.sin(progress * Math.PI);
        const speed = Math.hypot(meteor.vx, meteor.vy) || 1;
        const tailX = meteor.x - (meteor.vx / speed) * meteor.length;
        const tailY = meteor.y - (meteor.vy / speed) * meteor.length;
        const gradient = ctx.createLinearGradient(tailX, tailY, meteor.x, meteor.y);
        gradient.addColorStop(0, `rgba(${palette.meteorTail}, 0)`);
        gradient.addColorStop(0.65, `rgba(${palette.meteorMid}, ${(palette.meteorAlpha * 0.55 * fade).toFixed(3)})`);
        gradient.addColorStop(1, `rgba(${palette.meteorHead}, ${(palette.meteorAlpha * fade).toFixed(3)})`);

        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(meteor.x, meteor.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.fillStyle = `rgba(${palette.meteorHead}, ${(palette.meteorAlpha * fade).toFixed(3)})`;
        ctx.arc(meteor.x, meteor.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const canvas = $('#starfield');
  if (canvas) {
    new Starfield(canvas);
  }

  /* ------------------------------------------------------------------------
     Contact field — radial line particles + magnetic paper-plane button
     ------------------------------------------------------------------------ */

  const CONTACT_LAYER_WIDTHS = [1, 1.12, 1.26, 1.4, 1.56, 1.72];
  const CONTACT_LAYERS = CONTACT_LAYER_WIDTHS.length;
  const CONTACT_ARC_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const mixNumber = (from, to, amount) => Math.round(from + (to - from) * amount);
  const angleDelta = (target, current) => {
    let delta = target - current;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    return delta;
  };

  class ContactField {
    constructor(section, fieldCanvas, arrow) {
      this.section = section;
      this.canvas = fieldCanvas;
      this.arrow = arrow;
      this.ctx = fieldCanvas.getContext('2d');
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.spacing = 46;
      this.cols = 0;
      this.rows = 0;
      this.offsetX = 0;
      this.offsetY = 0;
      this.layers = Array.from({ length: CONTACT_LAYERS }, () => []);
      this.dots = [];
      this.pulses = [];
      this.pointer = { x: 0, y: 0, tx: 0, ty: 0, active: false };
      this.activity = 0;
      this.time = 0;
      this.reduced = motionQuery.matches;
      this.themeMix = currentTheme === 'dark' ? 1 : 0;
      this.targetMix = this.themeMix;
      this.colors = [];
      this.dotColor = '';
      this.colorsDirty = true;
      this.visible = false;
      this.running = false;
      this.raf = 0;
      this.lastTime = 0;
      this.sectionRect = null;
      this.introDone = false;
      this.introTimer = 0;

      this.tick = this.tick.bind(this);

      if (!this.ctx) return;

      this.rebuildColors();
      this.bind();
      this.resize();

      window.addEventListener('themechange', (event) => {
        this.targetMix = event.detail && event.detail.theme === 'dark' ? 1 : 0;
        if (this.reduced || !this.visible || document.hidden) {
          this.themeMix = this.targetMix;
          this.rebuildColors();
          this.draw();
        } else {
          this.start();
        }
      });

      motionQuery.addEventListener?.('change', (event) => {
        this.reduced = event.matches;
        if (this.reduced) {
          this.stop();
          this.pulses.length = 0;
          this.activity = 0;
          this.pointer.active = false;
          this.pointer.x = this.pointer.tx;
          this.pointer.y = this.pointer.ty;
          this.themeMix = this.targetMix;
          this.rebuildColors();
          this.draw();
        } else if (this.visible) {
          this.start();
        }
      });
    }

    rebuildColors() {
      const mix = this.themeMix;
      const neutral = [mixNumber(96, 158, mix), mixNumber(104, 168, mix), mixNumber(112, 186, mix)];
      const accent = [mixNumber(32, 169, mix), mixNumber(78, 192, mix), mixNumber(216, 255, mix)];

      this.colors = [];
      for (let i = 0; i < CONTACT_LAYERS; i += 1) {
        const k = i / (CONTACT_LAYERS - 1);
        const r = mixNumber(neutral[0], accent[0], k);
        const g = mixNumber(neutral[1], accent[1], k);
        const b = mixNumber(neutral[2], accent[2], k);
        const alpha = 0.14 + k * 0.64;
        this.colors.push(`rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
      }
      this.dotColor = `rgba(${accent[0]}, ${accent[1]}, ${accent[2]}, 0.76)`;
      this.colorsDirty = false;
    }

    bind() {
      const { section } = this;

      section.addEventListener('pointerenter', (event) => {
        if (!finePointerQuery.matches || this.reduced || event.pointerType === 'touch') return;
        this.sectionRect = section.getBoundingClientRect();
        const x = event.clientX - this.sectionRect.left;
        const y = event.clientY - this.sectionRect.top;
        this.pointer.x = x;
        this.pointer.y = y;
        this.pointer.tx = x;
        this.pointer.ty = y;
        this.pointer.active = true;
      }, { passive: true });

      section.addEventListener('pointermove', (event) => {
        if (!finePointerQuery.matches || this.reduced || event.pointerType === 'touch') return;
        if (!this.sectionRect) this.sectionRect = section.getBoundingClientRect();
        this.pointer.tx = event.clientX - this.sectionRect.left;
        this.pointer.ty = event.clientY - this.sectionRect.top;
        this.pointer.active = true;
      }, { passive: true });

      section.addEventListener('pointerleave', () => {
        this.pointer.active = false;
      });

      section.addEventListener('pointerdown', (event) => {
        this.emitPulse(event.clientX, event.clientY, 0.95);
      });

      window.addEventListener('scroll', () => {
        this.sectionRect = null;
      }, { passive: true });

      if ('ResizeObserver' in window) {
        new ResizeObserver(() => this.resize()).observe(section);
      } else {
        window.addEventListener('resize', () => this.resize());
      }

      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
          const entry = entries[0];
          this.visible = entry.isIntersecting;
          if (this.visible) {
            if (this.reduced) {
              this.draw();
            } else {
              this.start();
            }
            if (!this.introDone && !this.reduced && entry.intersectionRatio >= 0.25) {
              this.introDone = true;
              window.clearTimeout(this.introTimer);
              this.introTimer = window.setTimeout(() => {
                this.introTimer = 0;
                if (!this.visible || document.hidden || this.reduced) return;
                if (this.arrow) {
                  const rect = this.arrow.getBoundingClientRect();
                  this.emitPulse(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.05);
                }
              }, 360);
            }
          } else {
            this.stop();
          }
        }, { threshold: [0, 0.25] });
        observer.observe(section);
      } else {
        this.visible = true;
        this.start();
      }

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.stop();
        } else if (this.visible) {
          if (this.reduced) {
            this.draw();
          } else {
            this.start();
          }
        }
      });
    }

    resize() {
      const rect = this.section.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.sectionRect = null;

      if (width === this.width && height === this.height && dpr === this.dpr) return;

      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.lineCap = 'round';

      this.spacing = width < 600 ? 52 : 46;
      this.cols = Math.max(2, Math.floor(width / this.spacing));
      this.rows = Math.max(2, Math.floor(height / this.spacing));
      this.offsetX = (width - (this.cols - 1) * this.spacing) * 0.5;
      this.offsetY = (height - (this.rows - 1) * this.spacing) * 0.5;

      this.draw();
      if (this.visible && !this.reduced && !this.running) this.start();
    }

    emitPulse(clientX, clientY, strength = 1) {
      if (this.reduced || !this.visible || document.hidden || !this.width || !this.height) return;
      const rect = this.section.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const maxRadius = Math.hypot(Math.max(x, this.width - x), Math.max(y, this.height - y)) + 80;
      this.pulses.push({ x, y, radius: 12, maxRadius, strength });
      if (this.pulses.length > 4) this.pulses.shift();
      this.start();
    }

    start() {
      if (this.running || this.reduced || !this.visible || document.hidden) return;
      this.running = true;
      this.lastTime = 0;
      this.raf = window.requestAnimationFrame(this.tick);
    }

    stop() {
      this.running = false;
      if (this.raf) {
        window.cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    tick(timestamp) {
      if (!this.running) return;
      if (!this.lastTime) this.lastTime = timestamp;
      const dt = clamp((timestamp - this.lastTime) / 1000, 0.001, 0.05);
      this.lastTime = timestamp;
      this.time += dt;

      if (Math.abs(this.targetMix - this.themeMix) > 0.002) {
        this.themeMix += (this.targetMix - this.themeMix) * (1 - Math.exp(-15 * dt));
        if (Math.abs(this.targetMix - this.themeMix) <= 0.004) this.themeMix = this.targetMix;
        this.colorsDirty = true;
      }
      if (this.colorsDirty) this.rebuildColors();

      const follow = 1 - Math.exp(-12 * dt);
      this.pointer.x += (this.pointer.tx - this.pointer.x) * follow;
      this.pointer.y += (this.pointer.ty - this.pointer.y) * follow;
      this.activity += ((this.pointer.active ? 1 : 0) - this.activity) * (1 - Math.exp(-7 * dt));

      for (let i = this.pulses.length - 1; i >= 0; i -= 1) {
        const pulse = this.pulses[i];
        pulse.radius += 560 * dt;
        if (pulse.radius >= pulse.maxRadius) this.pulses.splice(i, 1);
      }

      this.draw();
      this.raf = window.requestAnimationFrame(this.tick);
    }

    draw() {
      const ctx = this.ctx;
      if (!ctx || !this.width || !this.height) return;

      ctx.clearRect(0, 0, this.width, this.height);
      for (let i = 0; i < CONTACT_LAYERS; i += 1) this.layers[i].length = 0;
      this.dots.length = 0;

      const reduced = this.reduced;
      const activity = this.activity;
      const time = this.time;
      const pulses = this.pulses;

      for (let row = 0; row < this.rows; row += 1) {
        const y = this.offsetY + row * this.spacing;
        const edgeY = Math.min(1, Math.min(y / 44, (this.height - y) / 44));
        const waveY = reduced ? 0 : Math.cos(y * 0.0095 - time * 0.55) * 0.42;

        for (let col = 0; col < this.cols; col += 1) {
          const x = this.offsetX + col * this.spacing;
          const edgeX = Math.min(1, Math.min(x / 44, (this.width - x) / 44));
          const edge = Math.min(edgeX, edgeY);
          if (edge <= 0.05) continue;

          let angle = reduced ? -0.65 : Math.sin(x * 0.0075 + time * 0.72) * 0.48 + waveY;
          let intensity = 0;
          let length = 7.5;

          if (!reduced && activity > 0.005) {
            const dx = this.pointer.x - x;
            const dy = this.pointer.y - y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 260 * 260) {
              const reach = 1 - Math.sqrt(distSq) / 260;
              const pull = reach * reach * activity;
              angle += angleDelta(Math.atan2(dy, dx), angle) * Math.min(1, pull * 1.15);
              if (pull > intensity) intensity = pull;
              length += pull * 9.5;
            }
          }

          if (!reduced) {
            for (let p = 0; p < pulses.length; p += 1) {
              const pulse = pulses[p];
              const dx = x - pulse.x;
              const dy = y - pulse.y;
              const outer = pulse.radius + 64;
              const inner = Math.max(0, pulse.radius - 64);
              const distSq = dx * dx + dy * dy;
              if (distSq > outer * outer || distSq < inner * inner) continue;
              const offset = Math.abs(Math.sqrt(distSq) - pulse.radius);
              if (offset >= 64) continue;
              const decay = Math.max(0, 1 - pulse.radius / pulse.maxRadius);
              const falloff = (1 - offset / 64) ** 2;
              const push = falloff * decay * pulse.strength;
              angle += angleDelta(Math.atan2(dy, dx), angle) * Math.min(1, push * 1.1);
              if (push * 1.05 > intensity) intensity = push * 1.05;
              length += push * 9;
            }
          }

          const strength = Math.min(1, intensity * (0.45 + edge * 0.55));
          const layer = Math.min(CONTACT_LAYERS - 1, Math.floor(strength * CONTACT_LAYERS));
          const half = length * 0.5;
          const ox = Math.cos(angle) * half;
          const oy = Math.sin(angle) * half;

          this.layers[layer].push(x - ox, y - oy, x + ox, y + oy);
          if (strength > 0.36) {
            this.dots.push(x + ox, y + oy, 1.4 + strength * 0.8);
          }
        }
      }

      ctx.lineCap = 'round';
      for (let i = 0; i < CONTACT_LAYERS; i += 1) {
        const segments = this.layers[i];
        if (!segments.length) continue;
        ctx.strokeStyle = this.colors[i];
        ctx.lineWidth = CONTACT_LAYER_WIDTHS[i];
        ctx.beginPath();
        for (let j = 0; j < segments.length; j += 4) {
          ctx.moveTo(segments[j], segments[j + 1]);
          ctx.lineTo(segments[j + 2], segments[j + 3]);
        }
        ctx.stroke();
      }

      if (this.dots.length) {
        ctx.fillStyle = this.dotColor;
        ctx.beginPath();
        for (let i = 0; i < this.dots.length; i += 3) {
          const x = this.dots[i];
          const y = this.dots[i + 1];
          const radius = this.dots[i + 2];
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
  }

  function initContactArrow(arrow, field) {
    if (!arrow) return;

    const mail = $('.contact-glyph--mail', arrow);
    const plane = $('.contact-glyph--plane', arrow);
    const trail = $('.contact-glyph--trail', arrow);
    const satellite = $('.contact-arrow__satellite', arrow);
    const pulse = $('.contact-arrow__pulse', arrow);
    const hero = arrow.closest('.contact-hero');

    let animations = [];
    let engaged = false;
    let intersecting = false;
    let autoPlayed = false;
    let autoTimer = 0;
    let arrowRect = null;
    let compassX = 0;
    let compassY = 0;
    let compassRaf = 0;

    const emitButtonPulse = () => {
      if (!field) return;
      const rect = arrow.getBoundingClientRect();
      field.emitPulse(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.25);
    };

    const clearAnimations = () => {
      animations.forEach((animation) => {
        animation.onfinish = null;
        try {
          animation.cancel();
        } catch (error) {}
      });
      animations = [];
    };

    const inViewport = () => {
      const rect = arrow.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < window.innerHeight && rect.width > 0;
    };

    const play = (keepEngaged) => {
      if (!inViewport() || document.hidden || prefersReduced || animations.length) return;

      emitButtonPulse();

      if (!mail || !plane || !satellite || !pulse || typeof Element.prototype.animate !== 'function') return;

      const duration = 1080;
      const mailFrames = keepEngaged
        ? [
            { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0, easing: CONTACT_ARC_EASE },
            { transform: 'scale(0.76) rotate(-10deg) translate(-4px, 4px)', opacity: 0, offset: 0.2 },
            { transform: 'scale(0.76) rotate(-10deg)', opacity: 0, offset: 1 }
          ]
        : [
            { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0, easing: CONTACT_ARC_EASE },
            { transform: 'scale(0.76) rotate(-10deg) translate(-4px, 4px)', opacity: 0, offset: 0.2 },
            { transform: 'translate(-100%, 100%) scale(0.8)', opacity: 0, offset: 0.6, easing: CONTACT_ARC_EASE },
            { transform: 'translate(2px, -2px) scale(1.04)', opacity: 1, offset: 0.86, easing: 'ease-out' },
            { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 1 }
          ];
      const planeFrames = keepEngaged
        ? [
            { transform: 'translate(-12%, 12%) scale(0.62) rotate(-12deg)', opacity: 0, offset: 0 },
            { transform: 'translate(-6%, 6%) scale(0.92) rotate(-4deg)', opacity: 1, offset: 0.18, easing: 'cubic-bezier(0.55, 0, 1, 1)' },
            { transform: 'translate(150%, -150%) scale(0.74) rotate(8deg)', opacity: 0, offset: 0.52 },
            { transform: 'translate(-115%, 115%) scale(0.78) rotate(-8deg)', opacity: 0, offset: 0.55, easing: CONTACT_ARC_EASE },
            { transform: 'translate(3px, -3px) scale(1.05) rotate(2deg)', opacity: 1, offset: 0.84, easing: 'ease-out' },
            { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1, offset: 1 }
          ]
        : [
            { transform: 'translate(-12%, 12%) scale(0.62) rotate(-12deg)', opacity: 0, offset: 0 },
            { transform: 'translate(-6%, 6%) scale(0.96) rotate(-4deg)', opacity: 1, offset: 0.2, easing: 'cubic-bezier(0.55, 0, 1, 1)' },
            { transform: 'translate(150%, -150%) scale(0.74) rotate(8deg)', opacity: 0, offset: 0.56 },
            { transform: 'translate(-18%, 18%) scale(0.76) rotate(-10deg)', opacity: 0, offset: 1 }
          ];
      const trailFrames = [
        { transform: 'translate(-16%, 16%) scale(0.7)', opacity: 0, offset: 0 },
        { transform: 'translate(-6%, 6%) scale(0.95)', opacity: 0, offset: 0.18 },
        { transform: 'translate(6%, -6%) scale(1.05)', opacity: 0.72, offset: 0.34, easing: CONTACT_ARC_EASE },
        { transform: 'translate(42%, -42%) scale(1.1)', opacity: 0, offset: 0.56 },
        { transform: 'translate(42%, -42%) scale(1.1)', opacity: 0, offset: 1 }
      ];

      const list = [];
      if (trail) list.push(trail.animate(trailFrames, { duration, easing: 'linear' }));
      const planeAnimation = plane.animate(planeFrames, { duration, easing: 'linear' });
      list.push(mail.animate(mailFrames, { duration, easing: 'linear' }), planeAnimation);
      list.push(
        satellite.animate([{ transform: 'rotate(-45deg)' }, { transform: 'rotate(315deg)' }], { duration, easing: CONTACT_ARC_EASE }),
        satellite.animate(
          [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 1, offset: 0.76 }, { opacity: 0, offset: 1 }],
          { duration, easing: 'ease-out' }
        ),
        pulse.animate(
          [
            { transform: 'scale(0.92)', opacity: 0, offset: 0 },
            { transform: 'scale(0.92)', opacity: 0, offset: 0.18 },
            { transform: 'scale(1)', opacity: 0.55, offset: 0.36, easing: CONTACT_ARC_EASE },
            { transform: 'scale(1.36)', opacity: 0, offset: 1 }
          ],
          { duration, easing: 'linear' }
        )
      );
      animations = list;

      planeAnimation.onfinish = () => {
        list.forEach((animation) => {
          animation.onfinish = null;
        });
        animations = [];
        if (engaged) arrow.dataset.engaged = 'true';
        else delete arrow.dataset.engaged;
      };
    };

    arrow.addEventListener('pointerenter', (event) => {
      if (!finePointerQuery.matches || event.pointerType === 'touch') return;
      engaged = true;
      arrow.dataset.engaged = 'true';
      arrowRect = arrow.getBoundingClientRect();
      if (!prefersReduced) arrow.dataset.pointerActive = 'true';
      play(true);
    });

    arrow.addEventListener('pointermove', (event) => {
      if (!finePointerQuery.matches || prefersReduced || event.pointerType === 'touch') return;
      if (!arrowRect) arrowRect = arrow.getBoundingClientRect();
      if (!arrowRect.width || !arrowRect.height) return;
      arrow.dataset.pointerActive = 'true';
      const ox = clamp(((event.clientX - arrowRect.left) / arrowRect.width) * 2 - 1, -1, 1);
      const oy = clamp(((event.clientY - arrowRect.top) / arrowRect.height) * 2 - 1, -1, 1);
      arrow.style.setProperty('--pointer-x', ox.toFixed(3));
      arrow.style.setProperty('--pointer-y', oy.toFixed(3));
    });

    arrow.addEventListener('pointerleave', () => {
      engaged = false;
      arrowRect = null;
      delete arrow.dataset.pointerActive;
      if (!animations.length) delete arrow.dataset.engaged;
      arrow.style.removeProperty('--pointer-x');
      arrow.style.removeProperty('--pointer-y');
    });

    arrow.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') play(false);
    });

    arrow.addEventListener('pointercancel', () => {
      engaged = false;
      delete arrow.dataset.engaged;
      clearAnimations();
    });

    arrow.addEventListener('focus', () => {
      if (!arrow.matches(':focus-visible')) return;
      engaged = true;
      arrow.dataset.engaged = 'true';
      play(true);
    });

    arrow.addEventListener('blur', () => {
      engaged = false;
      if (!animations.length) delete arrow.dataset.engaged;
    });

    if ('IntersectionObserver' in window) {
      const arrowObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        intersecting = entry.isIntersecting;
        if (!entry.isIntersecting) {
          engaged = false;
          delete arrow.dataset.engaged;
          clearAnimations();
          return;
        }
        if (!autoPlayed && !prefersReduced && entry.intersectionRatio >= 0.65) {
          autoPlayed = true;
          window.clearTimeout(autoTimer);
          autoTimer = window.setTimeout(() => {
            autoTimer = 0;
            play(false);
          }, 420);
        }
      }, { threshold: [0, 0.65] });
      arrowObserver.observe(arrow);
    } else {
      intersecting = true;
    }

    window.addEventListener('blur', () => {
      engaged = false;
      delete arrow.dataset.engaged;
      clearAnimations();
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      engaged = false;
      delete arrow.dataset.engaged;
      clearAnimations();
    });

    motionQuery.addEventListener?.('change', (event) => {
      if (!event.matches) return;
      clearAnimations();
      arrowRect = null;
      delete arrow.dataset.pointerActive;
      arrow.style.removeProperty('--compass-angle');
      arrow.style.removeProperty('--pointer-x');
      arrow.style.removeProperty('--pointer-y');
      if (engaged) arrow.dataset.engaged = 'true';
      else delete arrow.dataset.engaged;
    });

    if (hero) {
      const updateCompass = () => {
        compassRaf = 0;
        if (prefersReduced || !finePointerQuery.matches || document.hidden) return;
        const rect = arrow.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = compassX - cx;
        const dy = compassY - cy;
        const dist = Math.hypot(dx, dy);
        const falloff = Math.max(0, 1 - dist / 420);

        if (dist <= 420) {
          arrow.style.setProperty('--compass-angle', `${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)}deg`);
        } else {
          arrow.style.removeProperty('--compass-angle');
        }

        if (!arrow.hasAttribute('data-pointer-active')) {
          const ux = dx / Math.max(80, dist);
          const uy = dy / Math.max(80, dist);
          arrow.style.setProperty('--pointer-x', (ux * falloff * 1.1).toFixed(3));
          arrow.style.setProperty('--pointer-y', (uy * falloff * 1.1).toFixed(3));
        }
      };

      hero.addEventListener('pointermove', (event) => {
        if (!finePointerQuery.matches || prefersReduced || event.pointerType === 'touch') return;
        compassX = event.clientX;
        compassY = event.clientY;
        if (!compassRaf) compassRaf = window.requestAnimationFrame(updateCompass);
      }, { passive: true });

      hero.addEventListener('pointerleave', () => {
        if (compassRaf) {
          window.cancelAnimationFrame(compassRaf);
          compassRaf = 0;
        }
        arrow.style.removeProperty('--compass-angle');
        if (!arrow.hasAttribute('data-pointer-active')) {
          arrow.style.removeProperty('--pointer-x');
          arrow.style.removeProperty('--pointer-y');
        }
      });
    }
  }

  const contactSection = $('#contact');
  const contactCanvas = $('[data-contact-field]', contactSection || doc);
  const contactArrow = $('[data-contact-arrow]', contactSection || doc);
  if (contactSection && contactCanvas) {
    const contactField = new ContactField(contactSection, contactCanvas, contactArrow);
    initContactArrow(contactArrow, contactField);
  }

  /* ------------------------------------------------------------------------
     Keep state in sync for live motion-preference changes
     ------------------------------------------------------------------------ */

  motionQuery.addEventListener?.('change', (event) => {
    prefersReduced = event.matches;
    if (prefersReduced) {
      revealItems.forEach((item) => item.classList.add('is-visible'));
      glowActive = false;
      if (cursorGlow) cursorGlow.classList.remove('is-active');
      $$('[data-tilt] .portrait-card').forEach((card) => {
        card.style.transform = '';
      });
    }
  });
})();
