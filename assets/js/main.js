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
