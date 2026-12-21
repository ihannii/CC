(() => {
  const film = document.getElementById("cinematic-film");
  const filmStage = document.querySelector(".film-stage");
  const filmToggle = document.getElementById("film-toggle");
  const filmToggleLabel = document.querySelector(".film-toggle-label");
  const filmToggleIcon = document.querySelector(".film-toggle-icon");
  const topProgress = document.getElementById("top-progress-fill");
  const sceneCurrent = document.getElementById("scene-current");
  const sceneName = document.getElementById("scene-name");
  const sceneFill = document.getElementById("scene-marker-fill");
  const menuToggle = document.getElementById("menu-toggle");
  const nav = document.getElementById("site-nav");
  const scenes = Array.from(document.querySelectorAll("[data-scene]"));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const filmDurationFallback = 10;
  let filmDuration = filmDurationFallback;
  let rafPending = false;
  let activeScene = scenes[0];
  let hasScrolled = false;
  let playRequested = false;
  let supportedScrubbing = true;

  document.getElementById("year").textContent = String(new Date().getFullYear());

  function setFilmButton(playing) {
    filmToggle.setAttribute("aria-label", playing ? "Pause cinematic film" : "Play cinematic film");
    filmToggle.title = playing ? "Pause cinematic film" : "Play cinematic film";
    filmToggleLabel.textContent = playing ? "Pause film" : "Play film";
    filmToggleIcon.textContent = playing ? "Ⅱ" : "▶";
  }

  function progressMetrics() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    document.documentElement.style.setProperty("--page-progress", (progress * 100) + "%");
    topProgress.style.width = (progress * 100) + "%";
    return progress;
  }

  function mapScrollToFilm() {
    rafPending = false;
    // Map total scroll distance to the film's real duration. Longer chapters naturally hold the timeline longer.
    const pageProgress = progressMetrics();
    const markerLine = window.innerHeight * 0.52;
    document.documentElement.style.setProperty("--film-scale", String(1.015 + pageProgress * 0.045));
    document.documentElement.style.setProperty("--film-shift", ((0.5 - pageProgress) * 1.25) + "vh");
    let selectedScene = null;
    let closestScene = scenes[0];
    let nearestDistance = Infinity;
    scenes.forEach((scene) => {
      const bounds = scene.getBoundingClientRect();
      if (bounds.top <= markerLine && bounds.bottom > markerLine) {
        selectedScene = scene;
      } else {
        const distance = Math.min(Math.abs(bounds.top - markerLine), Math.abs(bounds.bottom - markerLine));
        if (distance < nearestDistance) {
          nearestDistance = distance;
          closestScene = scene;
        }
      }
    });
    setActiveScene(selectedScene || closestScene);
    if (film && supportedScrubbing && Number.isFinite(filmDuration) && filmDuration > 0 && !reduceMotion.matches) {
      const targetTime = pageProgress * filmDuration;
      if (!playRequested && Math.abs(film.currentTime - targetTime) > 0.07) {
        try {
          film.currentTime = Math.min(Math.max(0, targetTime), Math.max(0, filmDuration - 0.04));
        } catch (error) {
          supportedScrubbing = false;
          filmStage.dataset.videoState = "fallback";
        }
      }
    }
  }

  function queueProgressUpdate() {
    if (!rafPending) {
      rafPending = true;
      window.requestAnimationFrame(mapScrollToFilm);
    }
  }

  function setActiveScene(scene) {
    if (!scene || scene === activeScene) return;
    activeScene = scene;
    sceneCurrent.textContent = scene.dataset.scene;
    sceneName.textContent = scene.dataset.name;
    const numeric = Number(scene.dataset.scene);
    sceneFill.style.height = Math.max(8, ((numeric - 1) / 8) * 100) + "%";
  }

  const sceneObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) entry.target.querySelectorAll(".reveal").forEach((item) => item.classList.add("is-visible"));
    });
  }, { threshold: [0.2, 0.45, 0.7] });

  scenes.forEach((scene) => sceneObserver.observe(scene));
  document.querySelectorAll(".reveal").forEach((item) => {
    if (item.getBoundingClientRect().top < window.innerHeight * 0.88) item.classList.add("is-visible");
  });

  function beginFilm() {
    film.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(film.duration) && film.duration > 0) filmDuration = film.duration;
      try {
        film.currentTime = 0;
        filmStage.dataset.videoState = "ready";
      } catch (error) {
        supportedScrubbing = false;
      }
      supportedScrubbing = supportedScrubbing && Number.isFinite(film.duration);
      if (reduceMotion.matches) {
        film.pause();
        setFilmButton(false);
        return;
      }
      const initialPlay = film.play();
      if (initialPlay && typeof initialPlay.then === "function") {
        initialPlay.then(() => {
          setFilmButton(true);
          window.setTimeout(() => {
            if (!hasScrolled && !playRequested) {
              film.pause();
              setFilmButton(false);
            }
          }, 1250);
        }).catch(() => setFilmButton(false));
      }
    }, { once: true });
    film.addEventListener("error", () => {
      filmStage.dataset.videoState = "unavailable";
      supportedScrubbing = false;
      setFilmButton(false);
    }, { once: true });
    film.load();
  }

  filmToggle.addEventListener("click", () => {
    if (!film || !filmDuration) return;
    if (film.paused) {
      playRequested = true;
      film.play().then(() => setFilmButton(true)).catch(() => setFilmButton(false));
    } else {
      playRequested = false;
      film.pause();
      setFilmButton(false);
    }
  });

  window.addEventListener("scroll", () => {
    hasScrolled = true;
    if (playRequested) {
      playRequested = false;
      film.pause();
      setFilmButton(false);
    }
    queueProgressUpdate();
  }, { passive: true });
  window.addEventListener("resize", queueProgressUpdate, { passive: true });
  window.addEventListener("orientationchange", queueProgressUpdate, { passive: true });

  reduceMotion.addEventListener?.("change", () => {
    if (reduceMotion.matches) {
      film.pause();
      setFilmButton(false);
    } else {
      queueProgressUpdate();
    }
  });

  menuToggle.addEventListener("click", () => {
    const open = menuToggle.getAttribute("aria-expanded") !== "true";
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    nav.classList.toggle("is-open", open);
  });
  nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
    nav.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation");
  }));

  const initialScene = scenes.find((scene) => scene.id === "home");
  if (initialScene) {
    sceneCurrent.textContent = initialScene.dataset.scene;
    sceneName.textContent = initialScene.dataset.name;
    initialScene.querySelectorAll(".reveal").forEach((item) => item.classList.add("is-visible"));
  }
  mapScrollToFilm();
  beginFilm();
})();
