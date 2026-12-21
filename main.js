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
  let playRequested = false;
  let supportedScrubbing = true;
  let targetFilmTime = 0;
  let scrubFrame = 0;
  let pointerFrame = 0;
  let latestPointerX = 0;
  let latestPointerY = 0;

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
    if (film && Number.isFinite(filmDuration) && filmDuration > 0) {
      targetFilmTime = Math.min(Math.max(0, pageProgress * filmDuration), Math.max(0, filmDuration - 0.04));
      queueFilmScrub();
    }
  }

  function queueFilmScrub() {
    if (!film || scrubFrame || !supportedScrubbing || reduceMotion.matches || playRequested) return;
    scrubFrame = window.requestAnimationFrame(scrubFilmFrame);
  }

  function scrubFilmFrame() {
    scrubFrame = 0;
    if (!film || !supportedScrubbing || reduceMotion.matches || playRequested) return;
    if (film.seeking) {
      film.addEventListener("seeked", queueFilmScrub, { once: true });
      return;
    }
    const difference = targetFilmTime - film.currentTime;
    if (Math.abs(difference) < 0.035 || film.readyState < HTMLMediaElement.HAVE_METADATA) return;
    const nextTime = Math.abs(difference) < 0.12 ? targetFilmTime : film.currentTime + difference * 0.22;
    try {
      film.currentTime = nextTime;
    } catch (error) {
      supportedScrubbing = false;
      filmStage.dataset.videoState = "unavailable";
      return;
    }
    film.addEventListener("seeked", queueFilmScrub, { once: true });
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
      supportedScrubbing = supportedScrubbing && Number.isFinite(film.duration);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pageProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      targetFilmTime = Math.min(pageProgress * filmDuration, Math.max(0, filmDuration - 0.04));
      queueFilmScrub();
    }, { once: true });
    film.addEventListener("loadeddata", () => {
      filmStage.dataset.videoState = "ready";
    }, { once: true });
    film.addEventListener("error", () => {
      filmStage.dataset.videoState = "unavailable";
      supportedScrubbing = false;
      setFilmButton(false);
    }, { once: true });
    film.load();
  }

  filmToggle.addEventListener("click", () => {
    if (!film || !filmDuration || !supportedScrubbing) return;
    if (film.paused) {
      playRequested = true;
      film.play().then(() => setFilmButton(true)).catch(() => {
        playRequested = false;
        setFilmButton(false);
      });
    } else {
      playRequested = false;
      film.pause();
      setFilmButton(false);
      queueFilmScrub();
    }
  });

  window.addEventListener("scroll", () => {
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
      if (scrubFrame) window.cancelAnimationFrame(scrubFrame);
      scrubFrame = 0;
      film.pause();
      playRequested = false;
      setFilmButton(false);
    } else {
      queueProgressUpdate();
    }
  });

  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion.matches) {
    window.addEventListener("pointermove", (event) => {
      latestPointerX = event.clientX;
      latestPointerY = event.clientY;
      if (pointerFrame) return;
      pointerFrame = window.requestAnimationFrame(() => {
        pointerFrame = 0;
        const x = (latestPointerX / Math.max(1, window.innerWidth) - 0.5) * -16;
        const y = (latestPointerY / Math.max(1, window.innerHeight) - 0.5) * -10;
        document.documentElement.style.setProperty("--film-pan-x", x.toFixed(1) + "px");
        document.documentElement.style.setProperty("--film-pan-y", y.toFixed(1) + "px");
      });
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => {
      document.documentElement.style.setProperty("--film-pan-x", "0px");
      document.documentElement.style.setProperty("--film-pan-y", "0px");
    });
  }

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
