(() => {
  const API = "https://www.googleapis.com/drive/v3/files";
  const FOLDER = "application/vnd.google-apps.folder";
  const $ = (id) => document.getElementById(id);
  const status = $("gallery-status");

  const thumb = (id, w = 500) => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;
  const fullImage = (id) => `https://lh3.googleusercontent.com/d/${id}=w2000`;
  // The original upload, at full resolution.
  const originalVideo = (id) => `${API}/${id}?alt=media&key=${BCH.driveApiKey}`;
  // Drive's own player picks a lower quality; only used if the original can't play.
  const videoPlayer = (id) => `https://drive.google.com/file/d/${id}/preview`;
  const download = (id) => `https://drive.google.com/uc?export=download&id=${id}`;
  const isVideo = (f) => f.mimeType.startsWith("video/");
  const isMedia = (f) => f.mimeType.startsWith("image/") || isVideo(f);
  const isCover = (f) => /^cover/i.test(f.name);

  // List every file matching a Drive query (follows pagination).
  async function list(q) {
    const files = [];
    let pageToken = "";
    do {
      const params = new URLSearchParams({
        q: q + " and trashed = false",
        fields: "nextPageToken, files(id, name, mimeType, parents)",
        orderBy: "name",
        pageSize: "1000",
        key: BCH.driveApiKey,
      });
      if (pageToken) params.set("pageToken", pageToken);
      const res = await fetch(`${API}?${params}`);
      if (!res.ok) throw new Error(`Drive ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = await res.json();
      files.push(...json.files);
      pageToken = json.nextPageToken;
    } while (pageToken);
    return files;
  }

  // Club night folders are named "YYYY-MM-DD Title" or "YYYY.MM.DD".
  function parseNight(folder) {
    const m = folder.name.match(/^(\d{4})[-.](\d{2})[-.](\d{2})\s*(.*)$/);
    return m && { id: folder.id, date: `${m[1]}-${m[2]}-${m[3]}`, title: m[4] || "Club night" };
  }

  const listNights = async (season) =>
    (await list(`'${season.folderId}' in parents and mimeType = '${FOLDER}'`)).map(parseNight).filter(Boolean);

  const countText = (photos, videos) =>
    [photos && `${photos} photo${photos > 1 ? "s" : ""}`, videos && `${videos} video${videos > 1 ? "s" : ""}`]
      .filter(Boolean).join(" · ");

  // ---------------- All club nights ----------------
  async function showNights() {
    status.textContent = "Loading…";
    const seasons = await Promise.all(BCH.gallerySeasons.map(loadSeason));
    $("nights").append(...seasons);
    status.textContent = "";
  }

  // One season: a heading and a card for each club night that has photos or videos.
  async function loadSeason(season) {
    const nights = await listNights(season);

    // One request per night folder, in parallel (public access can't combine
    // several folders in one query).
    const files = (await Promise.all(nights.map((n) => list(`'${n.id}' in parents`)))).flat().filter(isMedia);

    const section = document.createElement("section");
    section.className = "season";
    section.innerHTML = `<h2></h2><div class="nights-grid"></div>`;
    section.querySelector("h2").textContent = season.name;
    const grid = section.querySelector(".nights-grid");
    nights
      .map((n) => {
        const mine = files.filter((f) => f.parents.includes(n.id));
        return { ...n, mine, cover: mine.find(isCover) || mine.find((f) => !isVideo(f)) || mine[0] };
      })
      .filter((n) => n.mine.length)
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((n) => {
        const a = document.createElement("a");
        a.className = "night-card";
        a.href = `gallery.html?night=${encodeURIComponent(n.id)}`;
        a.innerHTML = `<div class="cover"></div><div class="info"><div class="date"></div><div class="title"></div><div class="counts"></div></div>`;
        a.querySelector(".cover").style.backgroundImage = `url("${thumb(n.cover.id, 700)}")`;
        a.querySelector(".date").textContent = BCH.formatDate(n.date, { weekday: "short", day: "numeric", month: "long", year: "numeric" });
        a.querySelector(".title").textContent = n.title;
        const v = n.mine.filter(isVideo).length;
        a.querySelector(".counts").textContent = countText(n.mine.length - v, v);
        grid.append(a);
      });

    if (!grid.children.length) {
      const empty = document.createElement("p");
      empty.className = "season-empty";
      empty.textContent = "Photos will appear here after each club night.";
      grid.replaceWith(empty);
    }
    return section;
  }

  // ---------------- One club night ----------------
  let items = [];
  let current = 0;

  async function showNight(id) {
    $("nights-view").hidden = true;
    $("night-view").hidden = false;
    status.textContent = "Loading…";

    const night = (await Promise.all(BCH.gallerySeasons.map(listNights))).flat().find((n) => n.id === id);
    if (!night) return (status.textContent = "This club night wasn't found.");

    // Photos first (cover first of all), then videos.
    const files = (await list(`'${id}' in parents`)).filter(isMedia);
    items = [...files.filter((f) => !isVideo(f) && isCover(f)), ...files.filter((f) => !isVideo(f) && !isCover(f)), ...files.filter(isVideo)];

    const date = BCH.formatDate(night.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    document.title = `${night.title} – Gallery – Bachata Club Helsinki`;
    $("night-title").textContent = night.title;
    const v = items.filter(isVideo).length;
    $("night-meta").textContent = [date, countText(items.length - v, v)].filter(Boolean).join(" · ");

    const grid = $("media");
    items.forEach((f, i) => {
      const b = document.createElement("button");
      b.className = "media-item";
      b.setAttribute("aria-label", `${isVideo(f) ? "Video" : "Photo"} ${i + 1} of ${items.length}`);
      b.innerHTML = `<img loading="lazy" alt="">` + (isVideo(f) ? `<span class="play">\u25B6\uFE0E</span>` : "");
      b.querySelector("img").src = thumb(f.id, 400);
      b.addEventListener("click", () => openViewer(i));
      grid.append(b);
    });
    status.textContent = items.length ? "" : "No photos here yet. Check back after the club night!";
  }

  // ---------------- Viewer ----------------
  const viewer = $("viewer");
  const stage = $("viewer-stage");
  let lastFocus;

  // Stop any video (and its download) before removing it.
  function clearStage() {
    const video = stage.querySelector("video");
    if (video) {
      video.onerror = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    stage.innerHTML = "";
  }

  function showDrivePlayer(f) {
    const frame = document.createElement("iframe");
    frame.src = videoPlayer(f.id);
    frame.allow = "autoplay; fullscreen";
    frame.allowFullscreen = true;
    stage.append(frame);
  }

  function render() {
    const f = items[current];
    clearStage();
    if (isVideo(f)) {
      const video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.poster = thumb(f.id, 1000);
      video.onerror = () => { clearStage(); showDrivePlayer(f); };
      video.src = originalVideo(f.id);
      stage.append(video);
    } else {
      const img = document.createElement("img");
      img.alt = `Photo ${current + 1}`;
      img.src = thumb(f.id, 1000);           // quick preview…
      const big = new Image();               // …swapped for the large version
      big.onload = () => { if (items[current] === f) img.src = big.src; };
      big.src = fullImage(f.id);
      stage.append(img);
    }
    $("viewer-count").textContent = `${current + 1} / ${items.length}`;
    $("viewer-download").href = download(f.id);
  }

  function openViewer(i) {
    lastFocus = document.activeElement;
    current = i;
    viewer.hidden = false;
    document.body.style.overflow = "hidden";
    render();
    $("viewer-close").focus();
  }
  function closeViewer() {
    viewer.hidden = true;
    clearStage();
    document.body.style.overflow = "";
    lastFocus?.focus();
  }
  const step = (d) => { current = (current + d + items.length) % items.length; render(); };

  $("viewer-close").addEventListener("click", closeViewer);
  $("viewer-prev").addEventListener("click", () => step(-1));
  $("viewer-next").addEventListener("click", () => step(1));
  document.addEventListener("keydown", (e) => {
    if (viewer.hidden) return;
    if (e.key === "Escape") closeViewer();
    if (e.target.tagName === "VIDEO") return;   // arrows seek inside the video
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  // Swipe on phones.
  let touchX = null;
  stage.addEventListener("touchstart", (e) => {
    // Dragging on a video moves its timeline, so it isn't a swipe.
    touchX = e.target.tagName === "VIDEO" ? null : e.touches[0].clientX;
  }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    touchX = null;
  });

  // ---------------- Start ----------------
  if (!BCH.driveApiKey) {
    status.textContent = "The gallery is coming soon.";
    return;
  }
  const night = new URLSearchParams(location.search).get("night");
  (night ? showNight(night) : showNights()).catch((err) => {
    console.error(err);
    status.textContent = "The gallery couldn't load right now. Please try again in a moment.";
  });
})();
