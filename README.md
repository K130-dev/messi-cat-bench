# Messi Cat Bench

[中文版](https://k130-dev.github.io/messi-cat-bench/?lang=zh) · [English](https://k130-dev.github.io/messi-cat-bench/?lang=en)

Compare AI video models on the same cat video tasks. Compare two original clips side by side, inspect individual frames, and explore the scores and reviews. Each task has its own leaderboard.

以同一只戴蓝白围巾的银灰虎斑猫为主角，对比 AI 视频模型在不同任务中的表现。每道题独立展示提示词、参考图、生成参数、样片、评语和评分标准。排名只在当前题目内有效。

目前收录《小猫钻书包》V1.2。四款 Seedance 模型使用同一张主体参考照与相同提示词，随机种子为 0130，每款一条有声原片。题图由参考照生成，模型实际输入见[原图](tasks/cat-backpack/reference/cat.jpg)。

- 在「样片库」点击封面直接在卡片内播放原片，播放另一条时会自动暂停上一条。点击模型名称或分数查看分项和评语。封面只截取了视频的一帧，播放器保留完整画幅。
- 两两对比默认静音，点击扬声器可单独听一条样片的原声。切换模型时会保留播放进度。使用左右方向键逐帧查看，空格播放或暂停。
- 排行榜可按综合评分、八个主维度或六个小项排序。点击列标题或菜单旁的箭头切换升降序，同分并列，最高分始终为第一名。CSV 由当前题的分数直接生成，包含各维度和小项。
- 在题目库中切换题目会保留当前栏目。可分享独立地址，例如 `?task=cat-backpack#ranking`。

## 本地运行

这是一个无需构建的静态站点。使用 Python 3.9+ 和 aiohttp 预览，支持视频分段读取。

```sh
python3 -m pip install aiohttp
python3 serve.py
```

打开 [本地首页](http://127.0.0.1:3000/)。页面使用 ES 模块和相对路径加载数据，需要通过 HTTP 访问。在 GitHub Pages 中可直接选用包含这些文件的分支根目录。

## 新增题目

1. 在 `tasks/<id>/` 建立目录，使用固定的英文小写 ID。在[题目库](tasks/index.json)添加一行对象，填写 `id`、`number`、`name` 和 `description`。第一项是首页默认题目。可选的 `art` 指向本题横幅，建议采用浅灰底的 3∶1 横图，主体在画面中部偏右。省略时使用全站猫标志。
2. 参照[公开数据示例](tasks/cat-backpack/benchmark.json)填写同目录的 `benchmark.json`。保留本题提示词、参数和评分结果，所有素材路径均相对该目录。参考照使用 `reference`，没有参考图可省略。只添加已决定公开的数据和素材。
3. `samples` 中每项对应一个模型。填写唯一的 `id`、名称、名次、评论、`video`、`poster`、`scores`、`subscores` 和保留小数位的字符串 `display_score`。同一题使用相同画幅、帧率与帧数的 MP4，推荐 H.264 和 AAC。时间轴从第 0 帧到第 `frames - 1` 帧。封面可以通过 FFmpeg 提取。
4. 在 `method.dimensions` 中定义评分项和权重。独立评分项取整数，含小项的维度先加权计算，最后汇总并四舍五入。排行榜可用 `short_name` 设置中文简称，在英文文件的 `short_names` 中按评分项 ID 设置对应英文简称。明细和 CSV 仍使用完整名称。可选的 `rubric` 每行依次是名称和 1、3、5 分的参照描述。
5. 运行 `python3 validate.py` 检查素材路径、权重、分数与名次。安装 FFmpeg 后可运行 `python3 validate.py --media` 同时核对帧数、帧率、宽高比和音轨。

## 双语内容和品牌标志

- 在题目库条目的 `en` 中填写 `name` 和 `description`，在题目目录加入 [en.json](tasks/cat-backpack/en.json)。按评分项 ID 和样片 ID 写入翻译。两种语言共用视频与分数，英文版提供中文原始提示词。链接中的 `?lang=en` 或 `?lang=zh` 优先于浏览器保存的选择。
- 在[品牌表](assets/brands/index.json)中登记模型品牌。样片的 `brand` 使用该表的键。优先使用 `modelLogo`，未设置或加载失败时使用 `companyLogo`。标志文件和品牌表放在同一目录。
- 字节跳动标志来自 [Lobe Icons](https://github.com/lobehub/lobe-icons) 的 `@lobehub/icons-static-svg` 1.107.0，附 [MIT 许可](assets/brands/LICENSE.txt)。商标归各自权利人所有。

字体 Inter 使用 [SIL Open Font License](assets/Inter-OFL.txt)。
