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

function taskUrl(task, view) {
  return `?task=${encodeURIComponent(task.id)}&lang=${language}#${view}`;
}

function library(tasks, current) {
  const view = ["#ranking", "#task-ranking"].includes(location.hash) ? "task-ranking" : "gallery";
  detail(
    t("题目库", "Tasks"),
    tasks
      .map(
        (task) => `
    <a class="task" href="${escape(taskUrl(task, view))}" ${task === current ? 'aria-current="true"' : ""}>
      <img loading="lazy" src="${task.art ? `tasks/${escape(task.id)}/${escape(task.art)}` : "assets/messi.svg"}" alt="">
      <span><small>${t("题目", "Task")} ${escape(task.number)}</small><strong>${escape(task.name)}</strong></span>
      ${task === current ? icon("check") : ""}
    </a>`,
      )
      .join(""),
  );
  const active = $("#content [aria-current]");
  if (active)
    active.onclick = (event) => {
      event.preventDefault();
      $("#detail").close();
    };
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
  $("#version").textContent = data.version;
  $("#art").src = task.art ? base + task.art : "assets/messi.svg";
  $("#art").classList.toggle("generic", !task.art);
  $("#reference").hidden = !reference;
  $("#reference").onclick = () =>
    detail(
      t("模型输入 · 参考图", "Reference image"),
      `<img class="original" alt="${t("本题使用的主体参考图", "Original image supplied to the models")}" src="${escape(base + reference)}">`,
    );
  const resolutions = new Set(data.samples.map((s) => s.settings?.resolution ?? settings.resolution).filter(Boolean));
  const params = [
    ["clock", settings.duration + t(" 秒", " s")],
    ["phone", settings.ratio],
    ...(resolutions.size ? [["screen", [...resolutions].join(" / ")]] : []),
    ["frames", fps + " FPS"],
    ...(settings.generate_audio ? [["sound", t("有声", "Audio")]] : []),
  ];
  $("#specs").innerHTML = params.map(([id, name]) => `<span>${icon(id)}${escape(name)}</span>`).join("");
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
      id: "overall",
      name: t("综合评分", "Overall"),
      get: (sample) => sample.display_score,
      value: (sample) => sample.mean,
    },
    ...method.dimensions.flatMap((dim) => [
      {
        id: dim.id,
        name: dim.name,
        label: dim.short_name,
        weight: dim.weight,
        get: (sample) => sample.results
          ? displayScore(sample.scores[dim.id], method.decimals)
          : sample.scores[dim.id],
        value: (sample) => sample.scores[dim.id],
      },
      ...dim.subitems.map((item) => ({
        id: dim.id + "." + item.id,
        parent: dim.id,
        name: item.name,
        label: item.short_name,
        weight: item.weight,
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
        <a href="${escape(taskUrl(task, "gallery"))}">${t("查看样片", "View clips")} →</a>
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

function gallery(data, base, rows) {
  const { samples, settings } = data;
  const showPair = createPairPlayer(data, rows, base);
  const [width, height] = settings.ratio.split(":").map(Number);
  $("#cards").classList.toggle("wide", width >= height);
  if (data.poster_position) $("#cards").style.setProperty("--poster-position", data.poster_position);
  $("#count").textContent = samples.length;
  $("#pair").hidden = samples.length < 2;
  $("#pair").onclick = () => {
    pauseGallery();
    showPair();
  };
  for (const sample of samples) {
    const name = escape(sample.name);
    const card = document.createElement("article");
    const seconds = settings.duration;
    const length = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    card.innerHTML = `
      <button class="card-head" aria-label="${name} ${sample.display_score} ${t("分，查看评分明细", "points, view score breakdown")}">
        <strong>${modelLabel(sample)}</strong><span class="score">${sample.display_score}${icon("down")}</span>
      </button>
      <button class="poster" aria-label="${t("播放样片", "Play clip")} ${name}">
        <img loading="lazy" src="${escape(base + sample.poster)}" alt="">
        <span>${icon("play")}${length}</span>
        <span class="retry" role="alert" hidden>${t("加载失败，点击重试", "Couldn’t load clip. Tap to retry.")}</span>
      </button>
      <video hidden controls playsinline preload="none" aria-label="${name} ${t("样片", "clip")}"></video>`;
    card.querySelector(".card-head").onclick = () => breakdown(sample, rows);
    attachClip(card, sample, base, data.fps);
    $("#cards").append(card);
  }
}

function ranking(task, data, rows) {
  const { samples, tasks } = data;
  const select = $("#metric");
  select.replaceChildren();
  $("#ranking .hint").textContent = tasks
    ? t("点击模型名查看各题得分和评语。按未舍入的分数排名，同分并列。", "Select a model to see its scores and reviews by task. Ranks use unrounded scores, with ties sharing a rank.")
    : t("可按主维度或小项排序。点击模型名查看评语和明细，同分并列。", "Sort by a metric or subscore. Select a model for its review and scores. Ties share a rank.");
  const direction = $("#direction");
  const [overall, ...dimensions] = rows.filter((row) => !row.sub);
  const option = (row) => new Option(row.label ?? row.name, row.id);
  function addGroup(label, items) {
    if (!items.length) return;
    const group = document.createElement("optgroup");
    group.label = label;
    group.append(...items.map(option));
    select.append(group);
  }
  select.add(option(overall));
  addGroup(t("主维度", "Metrics"), dimensions);
  for (const dim of dimensions) {
    addGroup(
      (dim.label ?? dim.name) + t(" · 小项", " · Subscores"),
      rows.filter((row) => row.parent === dim.id),
    );
  }

  let active = overall;
  let ascending = false;

  function render() {
    select.value = active.id;
    const reverseLabel = ascending
      ? t("按分数从高到低排序", "Sort highest to lowest")
      : t("按分数从低到高排序", "Sort lowest to highest");
    direction.title = reverseLabel;
    direction.setAttribute("aria-label", reverseLabel);
    direction.classList.toggle("ascending", ascending);

    // Ranks always measure performance, even when the lowest scores are shown first.
    const score = active.value ?? active.get;
    const sorted = [...samples].sort((a, b) => score(b) - score(a));
    const ranks = new Map();
    sorted.forEach((sample, i) => {
      if (!ranks.has(score(sample))) ranks.set(score(sample), i + 1);
    });
    if (ascending) sorted.sort((a, b) => score(a) - score(b));

    // Show only the chosen subscore next to its parent so the eight metrics stay visible.
    const columns = rows.filter((row) => !row.sub || row === active);
    const order = ascending ? "ascending" : "descending";
    $("#ranking thead").innerHTML =
      `<tr><th scope="col">${t("排名", "Rank")}</th><th scope="col">${t("模型", "Model")}</th>${columns
        .map((row) => {
          const current = row === active;
          const title = current ? reverseLabel : t("按此项降序排列", "Sort highest to lowest");
          return `<th scope="col" ${current ? `aria-sort="${order}"` : ""}>
          <button title="${escape(row.name)} · ${title}">
            <span>${escape(row.label ?? row.name)}</span>
            ${icon(current ? "down" : "sort-both")}
          </button></th>`;
        })
        .join("")}</tr>`;
    $("#ranking tbody").innerHTML = sorted
      .map(
        (sample) =>
          `<tr><td>${ranks.get(score(sample))}</td>
        <th scope="row"><button>${modelLabel(sample)}${tasks && sample.results.size < tasks.length ? ` <small>(${sample.results.size}/${tasks.length})</small>` : ""}</button></th>
        ${columns.map((row) => `<td class="${row === active ? "selected" : ""}">${row.get(sample)}</td>`).join("")}</tr>`,
      )
      .join("");
    document.querySelectorAll("#ranking tbody button").forEach((button, i) => {
      button.onclick = () => breakdown(sorted[i], rows);
    });
    document.querySelectorAll("#ranking thead button").forEach((button, i) => {
      button.onclick = () => {
        ascending = columns[i] === active && !ascending;
        active = columns[i];
        render();
        $("#ranking [aria-sort] button").focus({ preventScroll: true });
      };
    });
  }
  select.onchange = () => {
    active = rows.find((row) => row.id === select.value);
    ascending = false;
    render();
  };
  direction.onclick = () => {
    ascending = !ascending;
    render();
  };
  render();

  const records = [
    [t("评分项", "Metric"), t("权重或说明", "Weight or scale"), ...samples.map((s) => s.name)],
    ...rows.map((row) => [
      row.name,
      row.weight
        ? (row.sub ? t("维度内 ", "Within metric ") : t("总分的 ", "Overall ")) + row.weight * 100 + "%"
        : t(`满分 ${data.method.scale[1]} 分`, `Out of ${data.method.scale[1]}`),
      ...samples.map(row.get),
    ]),
  ];
  if (tasks) {
    for (const item of tasks) {
      records.push([
        item.name, t("单题综合评分", "Task score"),
        ...samples.map((s) => s.results.get(item)?.display_score ?? ""),
      ]);
    }
  }
  const csv = records
    .map((record) => record.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  const download = $("#csv");
  if (download.href) URL.revokeObjectURL(download.href);
  download.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  download.download = (tasks ? "all-tasks" : task.id + "-" + data.version) + "-" + language + ".csv";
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
    const values = Object.values(sample.scores);
    sample.mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    sample.brandInfo = brands[sample.brand];
    sample.generation = generationInfo(sample, data);
  }
  data.samples.sort((a, b) => a.rank - b.rank);
  task.data = data;
}

function renderBoards(tasks, current) {
  const links = [null, ...tasks].map((task) => {
    const link = document.createElement("a");
    link.textContent = task ? task.name : t("总榜", "All tasks");
    link.href = task ? taskUrl(task, "task-ranking") : "#ranking";
    if (task === current) link.setAttribute("aria-current", "page");
    return link;
  });
  $("#boards").replaceChildren(...links);
}

async function init() {
  translatePage();
  const [tasks, brands] = await Promise.all([read("tasks/index.json"), read("assets/brands/index.json")]);
  if (english) for (const task of tasks) Object.assign(task, task.en);
  const id = new URLSearchParams(location.search).get("task");
  const task = id ? tasks.find((item) => item.id === id) : tasks[0];
  $("#library").onclick = () => library(tasks, location.hash === "#ranking" ? null : task);
  if (!task) {
    $("#loading").textContent = t(
      "该题目未收录，请从题目库中选择。",
      "This task is unavailable. Choose another from Tasks.",
    );
    return;
  }
  await loadTask(task, brands);
  const { data } = task;
  const base = `tasks/${task.id}/`;
  const rows = scoreRows(data.method);
  topic(task, data, base);
  gallery(data, base, rows);
  renderScope(data);

  let board;
  async function navigate() {
    pauseGallery();
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    const all = location.hash === "#ranking";
    const showRanking = all || location.hash === "#task-ranking";
    // The gallery and the single-task board need only the current task.
    if (all && !board) {
      $("main").hidden = true;
      $("#loading").hidden = false;
      try {
        await Promise.all(tasks.filter((item) => !item.data).map((item) => loadTask(item, brands)));
        board = buildLeaderboard(tasks);
      } catch (error) {
        if (location.hash === "#ranking") showError(error);
        return;
      }
      if (location.hash !== "#ranking") return;
    }
    $("#loading").hidden = true;
    $("main").hidden = false;
    $("#gallery").hidden = showRanking;
    $("#ranking").hidden = !showRanking;
    $("#scope").hidden = $("#version").hidden = $(".intro .actions").hidden = all;
    $("#topic").textContent = all ? t("模型总榜", "Leaderboard") : task.name;
    $("#number").textContent = all
      ? t(`${tasks.length} 道题目 · ${board.samples.length} 款模型`, `${tasks.length} tasks · ${board.samples.length} models`)
      : t("题目 ", "Task ") + task.number;
    $("#description").textContent = all
      ? t(
          "每个维度先跨题求平均，再对八个维度取平均，满分 5 分。",
          "Each metric is averaged across the tasks a model completed. The eight averages carry equal weight in its score out of 5.",
        )
      : task.description;
    if (showRanking) {
      renderBoards(tasks, all ? null : task);
      ranking(task, all ? board : data, all ? scoreRows(board.method) : rows);
    }
    for (const link of document.querySelectorAll("nav a")) {
      if (link.hash === (showRanking ? "#ranking" : "#gallery")) {
        link.setAttribute("aria-current", "page");
        document.title = (all ? $("#topic").textContent : `${task.name} · ${link.textContent}`) + " | Messi Cat Bench";
      } else link.removeAttribute("aria-current");
    }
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
