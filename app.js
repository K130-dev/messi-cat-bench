import { createPlayer } from "./player.js";

import { english, language, t, translatePage, translateTask } from "./locale.js";
import { $, icon, escape, modelLabel } from "./ui.js";

async function read(path) {
  const response = await fetch(path);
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

function detail(title, html, sample) {
  $("#detail-title").innerHTML = sample ? modelLabel(sample) : escape(title);
  $("#content").innerHTML = html;
  $("#detail").showModal();
  $("#detail").scrollTop = 0;
}

function library(tasks, current) {
  const view = ["#ranking", "#method"].includes(location.hash) ? location.hash : "#gallery";
  detail(
    t("题目库", "Tasks"),
    tasks
      .map(
        (task) => `
    <a class="task" href="?task=${encodeURIComponent(task.id)}&amp;lang=${language}${view}" ${task === current ? 'aria-current="true"' : ""}>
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

function topic(task, data, base) {
  const { prompt, reference, settings, fps } = data;
  $("#topic").textContent = task.name;
  $("#number").textContent = t("题目 ", "Task ") + task.number;
  $("#description").textContent = task.description;
  $("#version").textContent = data.version;
  $("#art").src = task.art ? base + task.art : "assets/messi.svg";
  $("#art").classList.toggle("generic", !task.art);
  $("#reference").hidden = !reference;
  $("#reference").onclick = () =>
    detail(
      t("模型输入 · 参考图", "Reference image"),
      `<img class="original" alt="${t("本题使用的主体参考图", "Original image supplied to the models")}" src="${escape(base + reference)}">`,
    );
  const params = [
    ["clock", settings.duration + t(" 秒", " s")],
    ["phone", settings.ratio],
    ["screen", settings.resolution],
    ["frames", fps + " FPS"],
    ...(settings.generate_audio ? [["sound", t("有声", "Audio")]] : []),
  ];
  $("#specs").innerHTML = params.map(([id, name]) => `<span>${icon(id)}${escape(name)}</span>`).join("");
  $("#prompt").onclick = () => {
    detail(
      t("生成提示词", "Generation prompt"),
      `<p id="prompt-text">${escape(prompt)}</p>
      ${data.originalPrompt ? `<details><summary>Original Chinese prompt</summary><p lang="zh-CN" id="original-text">${escape(data.originalPrompt)}</p></details>` : ""}
      <div class="prompt-footer">${t("随机种子", "Seed")} ${escape(data.seed_label ?? settings.seed)}<button id="copy">${icon("copy")}${t("复制提示词", "Copy original")}</button></div>`,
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
    { name: t("综合评分", "Overall"), get: (sample) => sample.display_score },
    ...method.dimensions.flatMap((dim) => [
      { name: dim.name, weight: dim.weight, get: (sample) => sample.scores[dim.id] },
      ...dim.subitems.map((item) => ({
        name: item.name,
        weight: item.weight,
        sub: true,
        get: (sample) => sample.subscores[dim.id][item.id],
      })),
    ]),
  ];
}

function breakdown(sample, rows) {
  detail(
    sample.name,
    `<p class="comment">${escape(sample.comment)}</p><dl>${rows
      .map(
        (row) =>
          `<div class="${row.sub ? "sub" : ""}"><dt>${escape(row.name)}</dt><dd>${row.get(sample)}</dd></div>`,
      )
      .join("")}</dl>`,
    sample,
  );
}

function gallery(data, base, rows) {
  const { samples, settings } = data;
  const show = createPlayer(data, rows, base);
  const [width, height] = settings.ratio.split(":").map(Number);
  $("#cards").classList.toggle("wide", width >= height);
  $("#count").textContent = samples.length;
  $("#pair").hidden = $("#sync").hidden = samples.length < 2;
  $("#pair").onclick = () => show(samples.slice(0, 2), true);
  $("#sync").onclick = () => show(samples);
  for (const sample of samples) {
    const name = escape(sample.name);
    const card = document.createElement("article");
    const seconds = settings.duration;
    const length = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    card.innerHTML = `
      <button class="card-head" aria-label="${name} ${sample.display_score} ${t("分，查看评分明细", "points, view score breakdown")}">
        <strong>${modelLabel(sample)}</strong><span class="score">${sample.display_score}${icon("down")}</span>
      </button>
      <button class="poster" aria-label="${t("播放原片", "Play original clip")} ${name}">
        <img loading="lazy" src="${escape(base + sample.poster)}" alt="">
        <span>${icon("play")}${length}${icon("expand")}</span>
      </button>`;
    card.querySelector(".card-head").onclick = () => breakdown(sample, rows);
    card.querySelector(".poster").onclick = () => show([sample]);
    $("#cards").append(card);
  }
}

function ranking(task, data, rows) {
  const { samples } = data;
  const metrics = rows.filter((row) => !row.sub);
  const select = $("#metric");
  metrics.forEach((row, i) => select.add(new Option(row.name, i)));
  function render(index) {
    select.selectedIndex = index;
    const score = (sample) => Number(metrics[index].get(sample));
    const sorted = [...samples].sort((a, b) => score(b) - score(a));
    $("#ranking thead").innerHTML = `<tr><th>${t("排名", "Rank")}</th><th>${t("模型", "Model")}</th>${metrics
      .map(
        (row, i) =>
          `<th ${i === index ? 'aria-sort="descending"' : ""}><button>${escape(row.name)}${i === index ? icon("down") : ""}</button></th>`,
      )
      .join("")}</tr>`;
    $("#ranking tbody").innerHTML = sorted
      .map(
        (sample) =>
          `<tr><td>${1 + sorted.findIndex((other) => score(other) === score(sample))}</td>
        <th scope="row"><button>${modelLabel(sample)}</button></th>
        ${metrics.map((row, i) => `<td class="${i === index ? "selected" : ""}">${row.get(sample)}</td>`).join("")}</tr>`,
      )
      .join("");
    document.querySelectorAll("#ranking tbody button").forEach((button, i) => {
      button.onclick = () => breakdown(sorted[i], rows);
    });
    document.querySelectorAll("#ranking thead button").forEach((button, i) => {
      button.onclick = () => {
        render(i);
        document.querySelectorAll("#ranking thead button")[i].focus({ preventScroll: true });
      };
    });
  }
  select.onchange = () => render(select.selectedIndex);
  render(0);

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
  const csv = records
    .map((record) => record.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  $("#csv").href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  $("#csv").download = task.id + "-" + data.version + "-" + language + ".csv";
}

function method(data) {
  const { method, settings, rubric } = data;
  const { dimensions, scale } = method;
  $("#scope").innerHTML =
    icon("info") +
    t(
      `每款模型生成 ${method.samples_per_model} 条样片，采用${method.blind ? "盲评" : "非盲评"}。满分 ${method.scale[1]} 分，成绩仅反映本组样片的表现。`,
      `${method.samples_per_model} ${method.samples_per_model === 1 ? "clip" : "clips"} per model. ${method.blind ? "Reviewers did not know the model names." : "Reviewers knew the model names."} Scores are out of ${scale[1]} and apply only to these clips.`,
    );
  $("#method-content").innerHTML = `
    <h3>${t("生成条件", "Generation settings")}</h3><p>${escape(data.prompt)}</p>
    <p>${data.reference ? t("单张主体参考图 · ", "One subject reference image · ") : ""}${escape(settings.resolution)} · ${escape(settings.ratio)} ·
    ${settings.duration} ${t("秒", "s")} · ${data.fps} FPS · ${settings.generate_audio ? t("开启声音", "Audio on") : t("关闭声音", "Audio off")} · ${t("随机种子", "Seed")} ${escape(data.seed_label ?? settings.seed)}</p>
    <h3>${t("评分方式", "Scoring")}</h3>
    <p>${t(`每个独立评分项取 ${scale[0]} 至 ${scale[1]} 的整数。先按权重计算含小项的维度分，再加权汇总 ${dimensions.length} 个维度。计算过程保留完整精度，最终得分四舍五入保留 ${method.decimals} 位小数。`, `Each individual rating is a whole number from ${scale[0]} to ${scale[1]}. We average the subratings using their assigned weights, then combine the ${dimensions.length} weighted metrics. Only the final score is rounded, to ${method.decimals} decimal places, with ties rounded up.`)}</p>
    <ul>${dimensions
      .map(
        (dim) => `<li>${escape(dim.name)} <b>${dim.weight * 100}%</b>
      ${dim.subitems.length ? `<small>${dim.subitems.map((item) => escape(item.name) + " " + item.weight * 100 + "%").join(" · ")}</small>` : ""}</li>`,
      )
      .join("")}</ul>
    ${
      rubric
        ? `<h3>${t("评分参照", "Scoring rubric")}</h3>${rubric
            .map(
              ([label, low, mid, high]) => `
      <details><summary>${escape(label)}</summary>
        <p>1 ${t("分　", "· ")}${escape(low)}</p><p>3 ${t("分　", "· ")}${escape(mid)}</p><p>5 ${t("分　", "· ")}${escape(high)}</p>
      </details>`,
            )
            .join("")}`
        : ""
    }`;
}

async function init() {
  translatePage();
  const [tasks, brands] = await Promise.all([read("tasks/index.json"), read("assets/brands/index.json")]);
  if (english) for (const task of tasks) Object.assign(task, task.en);
  const id = new URLSearchParams(location.search).get("task");
  const task = id ? tasks.find((item) => item.id === id) : tasks[0];
  $("#library").onclick = () => library(tasks, task);
  if (!task) {
    $("#loading").textContent = t(
      "该题目未收录，请从题目库中选择。",
      "This task is unavailable. Choose another from Tasks.",
    );
    return;
  }
  const base = `tasks/${task.id}/`;
  const [data, translation] = await Promise.all([
    read(base + "benchmark.json"),
    english && task.en ? read(base + "en.json") : null,
  ]);
  if (translation) translateTask(data, translation);
  for (const sample of data.samples) sample.brandInfo = brands[sample.brand];
  data.samples.sort((a, b) => a.rank - b.rank);
  const rows = scoreRows(data.method);
  topic(task, data, base);
  gallery(data, base, rows);
  ranking(task, data, rows);
  method(data);

  function navigate() {
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    const hash = ["#ranking", "#method"].includes(location.hash) ? location.hash : "#gallery";
    document.querySelectorAll(".views section").forEach((view) => (view.hidden = view !== $(hash)));
    for (const link of document.querySelectorAll("nav a")) {
      if (link.hash === hash) {
        link.setAttribute("aria-current", "page");
        document.title = `${task.name} · ${link.textContent} | Messi Cat Bench`;
      } else link.removeAttribute("aria-current");
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", navigate);
  $("#loading").hidden = true;
  $("main").hidden = false;
  navigate();
}

init().catch((error) => {
  console.error(error);
  $("#loading").textContent = t(
    "评测数据加载失败，请刷新重试。",
    "Could not load the benchmark. Refresh to try again.",
  );
});
