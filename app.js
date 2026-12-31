import { createPairPlayer } from "./player.js?v=5";

import { english, language, t, translatePage, translateTask } from "./locale.js?v=5";
import { $, icon, escape, modelLabel } from "./ui.js";
import { buildLeaderboard, displayScore } from "./scores.js";

async function read(path) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) throw Error(path);
  return response.json();
}

for (const dialog of document.querySelectorAll("dialog")) {
  dialog.querySelector(".close").onclick = () => dialog.close();
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  });
}

function pauseGallery(except) {
  for (const video of document.querySelectorAll("#cards video")) {
    if (video !== except) video.pause();
  }
}

function detail(title, html, sample) {
  pauseGallery();
  $("#detail-title").innerHTML = sample ? modelLabel(sample) : escape(title);
  $("#content").innerHTML = html;
  $("#detail").showModal();
  $("#detail").scrollTop = 0;
}

function taskUrl(task) {
  return `?task=${encodeURIComponent(task.id)}&lang=${language}#gallery`;
}

function scenes(tasks, current) {
  $("#scenes").innerHTML = tasks.map((task) => `
    <a class="scene" href="${escape(taskUrl(task))}" ${task === current ? 'aria-current="page"' : ""}>
      ${task === current ? `<h1 id="topic">${escape(task.name)}</h1>` : escape(task.name)}
      <small>${escape(task.number)}</small>
    </a>`).join("");
  $("#scenes [aria-current]").scrollIntoView({ block: "nearest", inline: "nearest" });
}

function generationInfo(sample, data) {
  const resolution = sample.settings?.resolution ?? data.settings.resolution;
  const seed = sample.settings && "seed" in sample.settings
    ? sample.seed_label ?? sample.settings.seed
    : data.seed_label ?? data.settings.seed;
  return [
    resolution,
    seed == null ? t("未指定种子", "No seed specified") : t("随机种子 ", "Seed ") + seed,
  ].filter(Boolean).join(" · ");
}

function topic(task, data, base) {
  const { prompt, reference, settings, fps } = data;
  $("#description").textContent = task.description;
  $("#reference").hidden = !reference;
  $("#reference").onclick = () =>
    detail(
      t("模型输入 · 参考图", "Reference image"),
      `<img class="original" alt="${t("本题使用的主体参考图", "Original image supplied to the models")}" src="${escape(base + reference)}">`,
    );
  const params = [
    data.samples.length + t(" 款模型", " models"),
    settings.duration + t(" 秒", " s"),
    settings.ratio,
    fps + " fps",
    settings.generate_audio && t("有声", "Audio"),
    data.version,
  ];
  $("#specs").innerHTML = params.filter(Boolean).map((label) => `<span>${escape(label)}</span>`).join("");
  $("#prompt").onclick = () => {
    const groups = new Map();
    for (const sample of data.samples) {
      const info = sample.generation;
      if (!groups.has(info)) groups.set(info, []);
      groups.get(info).push(sample.name);
    }
    detail(
      t("生成提示词", "Generation prompt"),
      `<p id="prompt-text">${escape(prompt)}</p>
      ${data.originalPrompt ? `<details><summary>Original Chinese prompt</summary><p lang="zh-CN" id="original-text">${escape(data.originalPrompt)}</p></details>` : ""}
      ${[...groups].map(([info, names]) => `
        <p class="generation">${groups.size > 1 ? `<strong>${escape(names.join(t("、", ", ")))}</strong><br>` : ""}${escape(info)}</p>
      `).join("")}
      <div class="prompt-footer"><button id="copy">${icon("copy")}${t("复制提示词", "Copy original")}</button></div>`,
    );
    $("#copy").onclick = async (event) => {
      const button = event.currentTarget;
      try {
        await navigator.clipboard.writeText(data.originalPrompt ?? prompt);
        button.innerHTML = icon("check") + t("已复制", "Copied");
      } catch {
        if (data.originalPrompt) $("#content details").open = true;
        window.getSelection().selectAllChildren($("#original-text") ?? $("#prompt-text"));
        button.textContent = t("已选中，请手动复制", "Selected — copy manually");
      }
    };
  };
}

function scoreRows(method) {
  return [
    {
      name: t("综合评分", "Overall"),
      get: (sample) => sample.display_score,
      value: (sample) => sample.mean,
    },
    ...method.dimensions.flatMap((dim) => [
      {
        name: dim.name,
        label: dim.short_name,
        weight: dim.weight,
        get: (sample) => sample.results
          ? displayScore(sample.scores[dim.id], method.decimals)
          : sample.scores[dim.id],
        value: (sample) => sample.scores[dim.id],
      },
      ...dim.subitems.map((item) => ({
        name: item.name,
        sub: true,
        get: (sample) => sample.subscores[dim.id][item.id],
      })),
    ]),
  ];
}

function breakdown(sample, rows) {
  if (sample.results) {
    const results = [...sample.results];
    detail(
      sample.name,
      `<div class="table-scroll"><table class="results">
        <thead><tr><th scope="col">${t("评分项", "Metric")}</th>
          <th scope="col">${t("总榜", "All tasks")}</th>
          ${results.map(([task]) => `<th scope="col">${escape(task.name)}</th>`).join("")}
        </tr></thead>
        <tbody>${rows.map((row) => `<tr>
          <th scope="row">${escape(row.name)}</th><td class="selected">${row.get(sample)}</td>
          ${results.map(([, clip]) => `<td>${row.get(clip)}</td>`).join("")}
        </tr>`).join("")}</tbody>
      </table></div>
      ${results.map(([task, clip]) => `<details>
        <summary>${escape(task.name)} · ${t("评语", "Review")}</summary>
        <p>${escape(clip.comment)}</p>
        <a href="${escape(taskUrl(task))}">${t("查看样片", "View clips")} →</a>
      </details>`).join("")}`,
      sample,
    );
    return;
  }
  detail(
    sample.name,
    `<p class="comment">${escape(sample.comment)}</p>
    <p class="generation">${escape(sample.generation)}</p><dl>${rows
      .map(
        (row) =>
          `<div class="${row.sub ? "sub" : ""}"><dt>${escape(row.name)}</dt><dd>${row.get(sample)}</dd></div>`,
      )
      .join("")}</dl>`,
    sample,
  );
}

function attachClip(card, sample, base, fps) {
  const poster = card.querySelector(".poster");
  const video = card.querySelector("video");
  const retry = card.querySelector(".retry");

  // Load the clip only on the first click. Native controls handle replays.
  poster.onclick = () => {
    pauseGallery(video);
    retry.hidden = true;
    poster.hidden = true;
    video.hidden = false;
    video.src = base + sample.video;
    video.focus({ preventScroll: true });
    video.play().catch(() => {
      // If autoplay is blocked, the native play button is still available.
    });
  };
  video.onplay = () => {
    if (video.paused) return;
    if ($("#gallery").hidden || $("dialog[open]")) video.pause();
    else pauseGallery(video);
  };
  video.onerror = () => {
    video.hidden = true;
    poster.hidden = false;
    retry.hidden = false;
  };
  video.onkeydown = (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key) || !video.readyState) return;
    event.preventDefault();
    video.pause();
    const frame = Math.floor(video.currentTime * fps) + (event.key === "ArrowRight" ? 1 : -1);
    video.currentTime = Math.max(0, Math.min(video.duration, (frame + 0.25) / fps));
  };
}

function setupLayout(cards) {
  const buttons = document.querySelectorAll(".layout button");
  const key = "messi-cat-bench.layout";
  function apply(layout) {
    cards.classList.toggle("large", layout === "large");
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.id === layout));
  }
  try {
    if (sessionStorage.getItem(key) === "large") apply("large");
  } catch {
    // In private mode the controls still work for the current page.
  }
  for (const button of buttons) {
    button.onclick = () => {
      apply(button.id);
      try {
        sessionStorage.setItem(key, button.id);
      } catch {
        // Storage is optional.
      }
    };
  }
}

function metricBars(sample, method) {
  const values = method.dimensions.map(({ id, name, short_name }) => {
    const value = sample.scores[id];
    const label = (short_name ?? name) + " " + value;
    return `<span style="--value: ${value / method.scale[1] * 100}%" data-label="${escape(label)}"></span>`;
  });
  return `<span class="metrics" aria-hidden="true">${values.join("")}</span>`;
}

function gallery(data, base, rows) {
  const { samples, settings, method } = data;
  const showPair = createPairPlayer(data, rows, base);
  const [width, height] = settings.ratio.split(":").map(Number);
  const cards = $("#cards");
  cards.classList.toggle("wide", width >= height);
  cards.style.setProperty("--ratio", width + " / " + height);
  setupLayout(cards);
  $("#pair").hidden = samples.length < 2;
  $("#pair").onclick = () => {
    pauseGallery();
    showPair();
  };
  const seconds = settings.duration;
  const length = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  for (const sample of samples) {
    const name = escape(sample.name);
    const card = document.createElement("article");
    const resolution = sample.settings?.resolution ?? settings.resolution;
    const action = t("查看评分明细", "View score breakdown");
    card.innerHTML = `
      <h2><button class="clip-title" aria-label="${name} · ${action}">${modelLabel(sample)}</button></h2>
      <button class="poster" aria-label="${t("播放样片", "Play clip")} ${name}">
        <img loading="lazy" src="${escape(base + sample.poster)}" alt="">
        <span class="playbar"><span class="play-icon">${icon("play")}</span>${length}
          ${resolution ? `<span class="resolution">${escape(resolution)}</span>` : ""}
        </span>
        <span class="retry" role="alert" hidden>${t("加载失败，点击重试", "Couldn’t load clip. Tap to retry.")}</span>
      </button>
      <video hidden controls playsinline preload="none" aria-label="${name} ${t("样片", "clip")}"></video>
      <button class="card-head" aria-label="${name} ${sample.display_score} / ${method.scale[1]} · ${action}">
        <span class="score">${sample.display_score}</span><small>/ ${method.scale[1]}</small>
        ${metricBars(sample, method)}${icon("down")}
      </button>
      <p class="review">${escape(sample.comment)}</p>`;
    const showScores = () => breakdown(sample, rows);
    card.querySelector(".clip-title").onclick = showScores;
    card.querySelector(".card-head").onclick = showScores;
    attachClip(card, sample, base, data.fps);
    cards.append(card);
  }
}

function ranking(data) {
  const { samples, tasks } = data;
  const rows = scoreRows(data.method);
  const stats = [
    [samples.length, t("款模型", "models")],
    [tasks.length, t("个场景", "scenes")],
    [tasks.reduce((sum, task) => sum + task.data.samples.length, 0), t("条样片", "clips")],
  ];
  $("#stats").innerHTML = stats.map(([count, label]) =>
    `<span><strong>${count}</strong> ${label}</span>`).join("");

  let active = rows[0];
  let ascending = false;
  const head = $("#ranking thead");
  head.innerHTML = `<tr><th scope="col">${t("排名", "Rank")}</th><th scope="col">${t("模型", "Model")}</th>
    ${rows.map((row) => `<th scope="col"><button>
      <span>${escape(row.label ?? row.name)}</span>${icon("sort-both")}
    </button></th>`).join("")}</tr>`;
  const headers = head.querySelectorAll("button");

  function render() {
    headers.forEach((button, i) => {
      const current = active === rows[i];
      const cell = button.closest("th");
      if (current) cell.setAttribute("aria-sort", ascending ? "ascending" : "descending");
      else cell.removeAttribute("aria-sort");
      const action = current && !ascending
        ? t("按分数从低到高排序", "Sort lowest to highest")
        : t("按分数从高到低排序", "Sort highest to lowest");
      button.title = rows[i].name + " · " + action;
      button.setAttribute("aria-label", button.title);
      button.querySelector("use").setAttribute("href", "assets/icons.svg#i-" + (current ? "down" : "sort-both"));
    });

    // Reversing display order never changes the rank assigned to a given score.
    const score = active.value;
    const sorted = [...samples].sort((a, b) => score(b) - score(a));
    const ranks = new Map();
    sorted.forEach((sample, i) => {
      if (!ranks.has(score(sample))) ranks.set(score(sample), i + 1);
    });
    if (ascending) sorted.sort((a, b) => score(a) - score(b));

    $("#ranking tbody").innerHTML = sorted.map((sample) => {
      const rank = ranks.get(score(sample));
      const coverage = sample.results.size < tasks.length ? `<small>(${sample.results.size}/${tasks.length})</small>` : "";
      const cells = rows.map((row) => row === active
        ? `<td class="selected"><span style="--score: ${score(sample) / data.method.scale[1] * 100}%">${row.get(sample)}</span></td>`
        : `<td>${row.get(sample)}</td>`);
      return `<tr><td><span data-rank="${rank}">${rank}</span></td>
        <th scope="row"><button>${modelLabel(sample)}${coverage}</button></th>
        ${cells.join("")}</tr>`;
    }).join("");
    document.querySelectorAll("#ranking tbody button").forEach((button, i) => {
      button.onclick = () => breakdown(sorted[i], rows);
    });
  }

  headers.forEach((button, i) => {
    button.onclick = () => {
      ascending = rows[i] === active && !ascending;
      active = rows[i];
      render();
    };
  });
  render();

  const records = [
    [t("评分项", "Metric"), t("权重或说明", "Weight or scale"), ...samples.map((s) => s.name)],
    ...rows.map((row) => [
      row.name,
      row.weight
        ? t("总分的 ", "Overall ") + row.weight * 100 + "%"
        : t(`满分 ${data.method.scale[1]} 分`, `Out of ${data.method.scale[1]}`),
      ...samples.map(row.get),
    ]),
  ];
  for (const item of tasks) {
    records.push([
      item.name, t("场景评分", "Scene score"),
      ...samples.map((s) => s.results.get(item)?.display_score ?? ""),
    ]);
  }
  const csv = records
    .map((record) => record.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  const download = $("#csv");
  download.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  download.download = `all-tasks-${language}.csv`;
}

function renderScope({ method, samples }) {
  $("#scope").innerHTML =
    icon("info") +
    t(
      `每款模型评 ${method.samples_per_model} 条样片，采用${method.blind ? "盲评" : "非盲评"}。满分 ${method.scale[1]} 分，成绩仅反映本组表现。`,
      `${method.samples_per_model} ${method.samples_per_model === 1 ? "clip" : "clips"} per model. ${method.blind ? "Reviewers did not know the model names." : "Reviewers knew the model names."} Scores are out of ${method.scale[1]} and apply only to these clips.`,
    );
  for (const sample of samples) {
    if (!sample.display_edit) continue;
    const { trim_start_frames: trim, hold_end_frames: hold } = sample.display_edit;
    $("#scope").append(t(
      `${sample.name} 播放版剪去开头 ${trim} 帧，末帧延长 ${hold} 帧，结尾补静音。`,
      ` The web version of ${sample.name} skips the first ${trim} frames and holds the last frame for ${hold} extra frames with silence.`,
    ));
  }
}

async function loadTask(task, brands) {
  const base = `tasks/${task.id}/`;
  const [data, translation] = await Promise.all([
    read(base + "benchmark.json"),
    english && task.en ? read(base + "en.json") : null,
  ]);
  if (translation) translateTask(data, translation);
  for (const sample of data.samples) {
    sample.brandInfo = brands[sample.brand];
    sample.generation = generationInfo(sample, data);
  }
  data.samples.sort((a, b) => a.rank - b.rank);
  task.data = data;
}

async function init() {
  translatePage();
  const [tasks, brands] = await Promise.all([read("tasks/index.json"), read("assets/brands/index.json")]);
  if (english) for (const task of tasks) Object.assign(task, task.en);
  const url = new URL(location.href);
  const id = url.searchParams.get("task");
  const task = tasks.find((item) => item.id === id) ?? tasks[0];
  if (id !== null && id !== task.id) {
    url.searchParams.delete("task");
    history.replaceState(null, "", url);
  }

  let boardReady = false;
  let galleryReady = false;
  async function navigate() {
    if (location.hash === "#task-ranking") history.replaceState(null, "", "#ranking");
    const showRanking = location.hash === "#ranking";
    pauseGallery();
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    for (const link of document.querySelectorAll("nav a")) {
      if (link.hash === (showRanking ? "#ranking" : "#gallery")) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    $("main").hidden = true;
    $("#loading").hidden = false;
    $("#loading").textContent = t("正在载入评测数据…", "Loading results…");
    const needed = showRanking ? tasks : [task];
    try {
      await Promise.all(needed.map((item) => {
        if (!item.loading) item.loading = loadTask(item, brands).catch((error) => {
          delete item.loading;
          throw error;
        });
        return item.loading;
      }));
    } catch (error) {
      if (showRanking === (location.hash === "#ranking")) showError(error);
      return;
    }
    if (showRanking !== (location.hash === "#ranking")) return;
    $("#loading").hidden = true;
    $("main").hidden = false;
    $("#gallery").hidden = showRanking;
    $("#ranking").hidden = !showRanking;
    if (showRanking && !boardReady) {
      ranking(buildLeaderboard(tasks));
      boardReady = true;
    } else if (!showRanking && !galleryReady) {
      const base = `tasks/${task.id}/`;
      scenes(tasks, task);
      topic(task, task.data, base);
      gallery(task.data, base, scoreRows(task.data.method));
      renderScope(task.data);
      galleryReady = true;
    }
    const title = showRanking ? $("#rank-title").textContent : task.name + t(" · 样片库", " · Gallery");
    document.title = title + " | Messi Cat Bench";
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", navigate);
  await navigate();
}

function showError(error) {
  console.error(error);
  $("#loading").textContent = t(
    "评测数据加载失败，请刷新重试。",
    "Could not load the benchmark. Refresh to try again.",
  );
}

init().catch(showError);
