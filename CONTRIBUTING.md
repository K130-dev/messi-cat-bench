# Messi Cat Bench 维护指南

## 本地运行

这是一个无需构建的静态站点。使用 Python 3.9+ 和 aiohttp 预览，支持视频分段读取。

```sh
python3 -m pip install aiohttp
python3 serve.py
```

打开 [本地首页](http://127.0.0.1:3000/)。页面使用 ES 模块和相对路径加载数据，需要通过 HTTP 访问。GitHub Pages 从 `gh-pages` 分支根目录发布。

## 更新评测结果

公开仓库只保存网站展示所需的题目、样片、封面和定稿成绩。生成记录、内部标识、评分细则和中间版本保留在私有数据仓库。按样片 `id` 合并结果，保留已有封面和品牌配置。新样片如有网站播放版，使用该版本并说明影响观看的改动。不要直接复制整份归档。

## 新增题目

1. 在 `tasks/<id>/` 建立目录，使用固定的英文小写 ID。在[题目库](tasks/index.json)添加一行对象，填写 `id`、`number`、`name` 和 `description`。第一项是首页默认场景。`art` 用作场景导航缩略图，建议浅色背景。`banner` 用作场景横幅，建议使用 3∶1 横图，主体偏右、左侧留暗部放标题。两项均可省略，缺少横幅时依次回退到缩略图和全站猫标志。
2. 参照[公开数据示例](tasks/cat-backpack/benchmark.json)填写同目录的 `benchmark.json`。保留本题提示词、公开参数和评分结果，所有素材路径均相对该目录。参考照使用 `reference`，没有参考图可省略。只添加已决定公开的数据和素材。
3. `samples` 中每项对应一个模型。填写唯一的 `id`、名称、名次、评论、`video`、`poster`、`scores`、`subscores` 和保留小数位的字符串 `display_score`。同一题使用相同画幅、帧率与帧数的 MP4，推荐 H.264 和 AAC。时间轴从第 0 帧到第 `frames - 1` 帧。封面可以通过 FFmpeg 提取。共用参数放在顶层 `settings`，各模型不同的分辨率和种子放在 `samples[].settings`，未指定种子时填 `null`。
4. 在 `method.dimensions` 中定义评分项和权重。独立评分项取整数，含小项的维度先加权计算，最后汇总并四舍五入。排行榜可用 `short_name` 设置中文简称，在英文文件的 `short_names` 中按评分项 ID 设置对应英文简称。明细和 CSV 仍使用完整名称。
5. 运行 `python3 validate.py` 检查素材路径、权重、分数与名次。安装 FFmpeg 后可运行 `python3 validate.py --media` 同时核对帧数、帧率、宽高比和音轨。预览时若竖屏封面裁掉关键动作，可在 `benchmark.json` 顶层用 `poster_position` 调整纵向取景，默认值为 `"72%"`。

## 跨题总榜

- [总榜](https://k130-dev.github.io/messi-cat-bench/?lang=zh#ranking)自动汇总所有场景，点击表头排序，点击模型名查看各场景的得分和评语。CSV 包含跨场景的总分、八维均分和各场景得分。各题独有的小项在[样片库](https://k130-dev.github.io/messi-cat-bench/?lang=zh#gallery)的评分明细和两两对比中查看。新增题目无需改动排序代码，仓库首页的表格和截图需同步更新。
- 同一个模型在各题中使用相同的 `id`、名称和品牌。八个主维度沿用示例中的 ID，每项权重均为 0.125。不同题目的小项可以不同，例如在物品还原度下分别评价背包和足球。
- [计分逻辑](scores.js)先按模型和主维度 ID 求各题 `scores` 的算术平均，再平均八个维度。模型只计入已测题目，缺测时会在模型名旁显示已测题数和总题数。排名按未舍入的分数计算，同分并列。综合评分展示时四舍五入到两位小数，单题的 `display_score` 仅用于展示。
- 使用 Node.js 22.7+ 运行 `node --test scores.test.mjs`，可验证多题合并、缺测、并列和舍入。

## 双语内容和品牌标志

- 在题目库条目的 `en` 中填写 `name` 和 `description`，在题目目录加入 [en.json](tasks/cat-backpack/en.json)。按评分项 ID 和样片 ID 写入翻译。两种语言共用视频与分数，英文版提供中文原始提示词。链接中的 `?lang=en` 或 `?lang=zh` 优先于浏览器保存的选择。
- 在[品牌表](assets/brands/index.json)中登记模型品牌。样片的 `brand` 使用该表的键。优先使用 `modelLogo`，未设置或加载失败时使用 `companyLogo`。标志文件和品牌表放在同一目录。
- HappyWan 使用本站绘制的首字母图标。字节跳动和可灵标志来自 [Lobe Icons](https://github.com/lobehub/lobe-icons) 的 `@lobehub/icons-static-svg` 1.107.0，附 [MIT 许可](assets/brands/LICENSE.txt)。商标归各自权利人所有。

字体 Inter 使用 [SIL Open Font License](assets/Inter-OFL.txt)。
