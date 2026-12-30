import { createPlayer } from "./player.js";

import { $, icon, escape } from "./ui.js";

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

function detail(title, html) {
  $("#detail-title").textContent = title;
  $("#content").innerHTML = html;
  $("#detail").showModal();
  $("#detail").scrollTop = 0;
}

function library(tasks, current) {
  const view = ["#ranking", "#method"].includes(location.hash) ? location.hash : "#gallery";
  detail(
    "题目库",
    tasks
      .map(
        (task) => `
    <a class="task" href="?task=${encodeURIComponent(task.id)}${view}" ${task === current ? 'aria-current="true"' : ""}>
      <img loading="lazy" src="${task.art ? `tasks/${escape(task.id)}/${escape(task.art)}` : "assets/messi.svg"}" alt="">
      <span><small>题目 ${escape(task.number)}</small><strong>${escape(task.name)}</strong></span>
      ${task === current ? icon("check") : ""}
    </a>`,
      )
      .join(""),
  );
  const active = $("#content [aria-current]");
  if (active) active.onclick = (event) => {
    event.preventDefault();
    $("#detail").close();
  };
}

function topic(task, data, base) {
  const { prompt, reference, settings, fps } = data;
  $("#topic").textContent = task.name;
  $("#number").textContent = "题目 " + task.number;
  $("#description").textContent = task.description;
  $("#version").textContent = data.version;
  $("#art").src = task.art ? base + task.art : "assets/messi.svg";
  $("#art").classList.toggle("generic", !task.art);
  $("#reference").hidden = !reference;
  $("#reference").onclick = () =>
    detail(
      "模型输入 · 参考图",
      `<img class="original" alt="本题使用的主体参考图" src="${escape(base + reference)}">`,
    );
  const params = [
    ["clock", settings.duration + " 秒"],
    ["phone", settings.ratio],
    ["screen", settings.resolution],
    ["frames", fps + " FPS"],
    ...(settings.generate_audio ? [["sound", "有声"]] : []),
  ];
  $("#specs").innerHTML = params.map(([id, name]) => `<span>${icon(id)}${escape(name)}</span>`).join("");
  $("#prompt").onclick = () => {
    detail(
      "生成提示词",
      `<p id="prompt-text">${escape(prompt)}</p>
      <div class="prompt-footer">随机种子 ${escape(data.seed_label ?? settings.seed)}<button id="copy">${icon("copy")}复制提示词</button></div>`,
    );
    $("#copy").onclick = async (event) => {
      const button = event.currentTarget;
      try {
        await navigator.clipboard.writeText(prompt);
        button.innerHTML = icon("check") + "已复制";
      } catch {
        window.getSelection().selectAllChildren($("#prompt-text"));
        button.textContent = "已选中，请手动复制";
      }
    };
  };
}

function scoreRows(method) {
  return [
    { name: "综合评分", get: (sample) => sample.display_score },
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
      <button class="card-head" aria-label="${name}，${sample.display_score} 分，查看评分明细">
        <strong>${name}</strong><span>${sample.display_score}${icon("down")}</span>
      </button>
      <button class="poster" aria-label="播放 ${name} 原片">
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
    $("#ranking thead").innerHTML = `<tr><th>排名</th><th>模型</th>${metrics
      .map(
        (row, i) =>
          `<th ${i === index ? 'aria-sort="descending"' : ""}><button>${escape(row.name)}${i === index ? icon("down") : ""}</button></th>`,
      )
      .join("")}</tr>`;
    $("#ranking tbody").innerHTML = sorted
      .map(
        (sample) =>
          `<tr><td>${1 + sorted.findIndex((other) => score(other) === score(sample))}</td>
        <th scope="row"><button>${escape(sample.name)}</button></th>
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
    ["评分项", "权重或说明", ...samples.map((s) => s.name)],
    ...rows.map((row) => [
      row.name,
      row.weight
        ? (row.sub ? "维度内 " : "总分的 ") + row.weight * 100 + "%"
        : `满分 ${data.method.scale[1]} 分`,
      ...samples.map(row.get),
    ]),
  ];
  const csv = records
    .map((record) => record.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  $("#csv").href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  $("#csv").download = task.id + "-" + data.version + ".csv";
}

function method(data) {
  const { method, settings, rubric } = data;
  const { dimensions, scale } = method;
  $("#scope").innerHTML =
    icon("info") +
    `每款模型生成 ${method.samples_per_model} 条样片，采用${method.blind ? "盲评" : "非盲评"}。满分 ${method.scale[1]} 分，成绩仅反映本组样片的表现。`;
  $("#method-content").innerHTML = `
    <h3>生成条件</h3><p>${escape(data.prompt)}</p>
    <p>${data.reference ? "单张主体参考图 · " : ""}${escape(settings.resolution)} · ${escape(settings.ratio)} ·
    ${settings.duration} 秒 · ${data.fps} FPS · ${settings.generate_audio ? "开启声音" : "关闭声音"} · 随机种子 ${escape(data.seed_label ?? settings.seed)}</p>
    <h3>评分方式</h3>
    <p>每个独立评分项取 ${scale[0]} 至 ${scale[1]} 的整数。先按权重计算含小项的维度分，再加权汇总 ${dimensions.length} 个维度。计算过程保留完整精度，最终得分四舍五入保留 ${method.decimals} 位小数。</p>
    <ul>${dimensions
      .map(
        (dim) => `<li>${escape(dim.name)} <b>${dim.weight * 100}%</b>
      ${dim.subitems.length ? `<small>${dim.subitems.map((item) => escape(item.name) + " " + item.weight * 100 + "%").join(" · ")}</small>` : ""}</li>`,
      )
      .join("")}</ul>
    ${
      rubric
        ? `<h3>评分参照</h3>${rubric
            .map(
              ([label, low, mid, high]) => `
      <details><summary>${escape(label)}</summary>
        <p>1 分　${escape(low)}</p><p>3 分　${escape(mid)}</p><p>5 分　${escape(high)}</p>
      </details>`,
            )
            .join("")}`
        : ""
    }`;
}

async function init() {
  const tasks = await read("tasks/index.json");
  const id = new URLSearchParams(location.search).get("task");
  const task = id ? tasks.find((item) => item.id === id) : tasks[0];
  $("#library").onclick = () => library(tasks, task);
  if (!task) {
    $("#loading").textContent = "该题目未收录，请从题目库中选择。";
    return;
  }
  const base = `tasks/${task.id}/`;
  const data = await read(base + "benchmark.json");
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
  $("#loading").textContent = "评测数据加载失败，请刷新重试。";
});
