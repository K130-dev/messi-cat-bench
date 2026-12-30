import { $, icon, escape } from "./ui.js";

export function createPlayer(data, rows, base) {
  const { fps, frames, settings, samples } = data;
  const dialog = $("#viewer");
  const stage = $("#stage");
  const toggle = $("#toggle");
  const seek = $("#seek");
  const loop = $("#loop");
  const speed = $("#speed");
  const scores = $("#comparison");
  const compare = $("#compare-scores");
  const last = frames - 1;
  const [w, h] = settings.ratio.split(":").map(Number);
  seek.max = last;
  $("#duration").textContent = (last / fps).toFixed(2);
  let tracks = [];
  let frame = 0;
  let playing = false;
  let tick;
  let generation = 0;

  function display(position) {
    frame = Math.min(last, Math.max(0, position));
    seek.value = frame;
    $("#time").textContent = (frame / fps).toFixed(2);
    seek.setAttribute("aria-valuetext", `第 ${frame + 1} 帧，共 ${frames} 帧`);
  }

  function move(position) {
    display(position);
    // Seek just inside a frame to avoid rounding to the preceding frame.
    for (const { video } of tracks) {
      const time = frame ? (frame + 0.25) / fps : 0;
      if (video.currentTime !== time) video.currentTime = time;
    }
  }

  function setPlaying(value) {
    playing = value;
    const label = playing ? "暂停" : "播放";
    toggle.innerHTML = icon(playing ? "pause" : "play");
    toggle.setAttribute("aria-label", label);
    toggle.title = label + " (空格)";
  }

  function pause() {
    generation++;
    cancelAnimationFrame(tick);
    tracks.forEach(({ video }) => video.pause());
    stage.removeAttribute("aria-busy");
    setPlaying(false);
  }

  function fail() {
    pause();
    $("#error").hidden = false;
  }

  function start(video) {
    const id = generation;
    video.play().catch((error) => {
      if (id === generation && error.name !== "AbortError") fail();
    });
  }

  function follow() {
    const earliest = Math.min(...tracks.map((t) => t.video.currentTime));
    const position = Math.floor(earliest * fps);
    if (frame !== position) display(position);
    if (tracks.every((t) => t.video.ended)) {
      pause();
      display(last);
      if (loop.getAttribute("aria-pressed") === "true") play();
      return;
    }
    // Only hold leading tracks. A buffering video must be able to catch up.
    for (const { video } of tracks) {
      const ahead = (video.currentTime - earliest) * fps;
      if (ahead > 1 && !video.paused && frame < last) video.pause();
      else if ((ahead < 0.3 || frame === last) && video.paused && !video.ended) start(video);
    }
    tick = requestAnimationFrame(follow);
  }

  function startTogether() {
    if (tracks.some((t) => t.video.error)) return fail();
    if (tracks.some((t) => t.video.seeking || t.video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA)) {
      stage.setAttribute("aria-busy", "true");
      tick = requestAnimationFrame(startTogether);
      return;
    }
    stage.removeAttribute("aria-busy");
    tracks.forEach((t) => start(t.video));
    follow();
  }

  function play() {
    $("#error").hidden = true;
    if (frame === last) move(0);
    for (const { video } of tracks) {
      if (video.error) {
        video.load();
        video.currentTime = frame / fps;
      }
    }
    setPlaying(true);
    if (tracks.length > 1) startTogether();
    else {
      // Start single clips in the click handler so mobile browsers allow audio.
      start(tracks[0].video);
      follow();
    }
  }

  function step(position) {
    pause();
    move(position);
  }

  function sound(active) {
    for (const track of tracks) {
      const on = track === active;
      track.video.muted = !on;
      track.audio.innerHTML = icon(on ? "sound" : "mute");
      track.audio.setAttribute("aria-pressed", String(on));
      track.audio.title = track.audio.ariaLabel = (on ? "静音 " : "播放原声 ") + track.sample.name;
    }
  }

  function renderComparison() {
    scores.innerHTML = `<table><thead><tr><th>评分项</th>${tracks.map((t) => `<th>${escape(t.sample.name)}</th>`).join("")}</tr></thead>
      <tbody>${rows
        .map((row) => {
          const values = tracks.map((t) => row.get(t.sample));
          const max = Math.max(...values);
          return `<tr class="${row.sub ? "sub" : ""}"><th>${escape(row.name)}</th>${values
            .map((v) => `<td class="${+v === max && max > Math.min(...values) ? "selected" : ""}">${v}</td>`)
            .join("")}</tr>`;
        })
        .join(
          "",
        )}</tbody></table>${tracks.length === 1 ? `<p class="comment">${escape(tracks[0].sample.comment)}</p>` : ""}`;
  }

  function showScores(enabled) {
    pause();
    scores.hidden = !enabled;
    $("#controls").hidden = enabled;
    stage.hidden = enabled;
    compare.textContent = enabled ? "返回视频" : "查看分项";
    compare.setAttribute("aria-expanded", String(enabled));
    if (enabled) renderComparison();
    else move(frame);
  }

  function load(track, sample) {
    track.sample = sample;
    track.label.textContent = sample.name;
    const video = track.video;
    video.src = base + sample.video;
    video.poster = base + sample.poster;
    video.defaultPlaybackRate = video.playbackRate = Number(speed.value);
    video.setAttribute("aria-label", sample.name + " 原片");
    for (const other of tracks) {
      for (const option of other.select.options) {
        option.disabled = tracks.some((t) => t !== other && t.sample.id === option.value);
      }
    }
  }

  function makeTrack(sample, pair) {
    const panel = document.createElement("div");
    panel.innerHTML = `<div class="track-head">
      <div class="track-name">
        <strong></strong>${pair ? icon("down") : ""}
        <select aria-label="${tracks.length ? "右侧" : "左侧"}模型" ${pair ? "" : "hidden"}></select>
      </div>
      <button class="icon" ${settings.generate_audio ? "" : "hidden"}></button>
      </div><video preload="auto" playsinline muted></video>`;
    const select = panel.querySelector("select");
    const audio = panel.querySelector("button");
    const video = panel.querySelector("video");
    const track = { sample, audio, select, video, label: panel.querySelector("strong") };
    if (pair) {
      for (const model of samples) select.add(new Option(model.name, model.id));
      select.value = sample.id;
      select.onchange = () => {
        const resume = playing;
        pause();
        load(
          track,
          samples.find((s) => s.id === select.value),
        );
        sound(tracks.find((t) => !t.video.muted));
        move(frame);
        if (resume) play();
      };
    }
    audio.onclick = () => sound(video.muted ? track : null);
    video.onclick = toggle.onclick;
    video.onerror = () => {
      if (dialog.open) fail();
    };
    tracks.push(track);
    stage.append(panel);
    load(track, sample);
  }

  toggle.onclick = () => (playing ? step(frame) : play());
  $("#previous").onclick = () => step(frame - 1);
  $("#next").onclick = () => step(frame + 1);
  seek.oninput = () => step(Number(seek.value));
  speed.onchange = () => tracks.forEach((t) => (t.video.playbackRate = Number(speed.value)));
  loop.onclick = () => loop.setAttribute("aria-pressed", loop.getAttribute("aria-pressed") !== "true");
  compare.onclick = () => showScores(scores.hidden);
  dialog.onkeydown = (event) => {
    if (!scores.hidden || event.target.tagName === "SELECT" || event.altKey || event.metaKey || event.ctrlKey)
      return;
    if (event.code === "Space" && (event.target.tagName !== "BUTTON" || event.target === toggle)) {
      event.preventDefault();
      toggle.click();
    } else if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      step(frame + (event.key === "ArrowLeft" ? -1 : 1));
    }
  };
  dialog.onclose = () => {
    pause();
    for (const { video } of tracks) {
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    }
    tracks = [];
    stage.replaceChildren();
  };

  return (selected, pair = false) => {
    const count = selected.length;
    $("#player-title").textContent = pair ? "两两对比" : count === 1 ? "样片播放" : "同步播放";
    dialog.style.setProperty("--columns", Math.min(4, count));
    dialog.style.setProperty("--ratio", w / h);
    dialog.classList.toggle("multiple", count > 2);
    speed.value = "1";
    loop.setAttribute("aria-pressed", "false");
    $("#error").hidden = true;
    selected.forEach((sample) => makeTrack(sample, pair));
    sound(settings.generate_audio && count === 1 ? tracks[0] : null);
    frame = 0;
    showScores(false);
    dialog.showModal();
    if (!pair) play();
  };
}
