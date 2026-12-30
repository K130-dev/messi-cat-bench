# Messi Cat Bench

以同一只戴蓝白围巾的银灰虎斑猫为主角，对比 AI 视频模型在不同任务中的表现。每道题独立展示提示词、参考图、生成参数、样片、评语和评分标准。排名只在当前题目内有效。

目前收录《小猫钻书包》V1.2。四款 Seedance 模型使用同一张主体参考照与相同提示词，随机种子为 0130，每款一条有声原片。题图由参考照生成，模型实际输入见[原图](tasks/cat-backpack/reference/cat.jpg)。

- 点击封面播放原片，点击模型名称或分数查看分项和评语。封面只截取了视频的一帧，播放器保留完整画幅。
- 同步播放默认静音，点某一条的扬声器可单独听它的原声。两两对比支持在相同进度替换模型。使用左右方向键逐帧查看，空格播放或暂停。
- 在排行榜中选择评分项可按该项排序，同分并列。CSV 由当前题的分数直接生成，包含各维度和小项。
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
4. 在 `method.dimensions` 中定义评分项和权重。独立评分项取整数，含小项的维度先加权计算，最后汇总并四舍五入。可选的 `rubric` 每行依次是名称和 1、3、5 分的参照描述。
5. 运行 `python3 validate.py` 检查素材路径、权重、分数与名次。安装 FFmpeg 后可运行 `python3 validate.py --media` 同时核对帧数、帧率、宽高比和音轨。

字体 Inter 使用 [SIL Open Font License](assets/Inter-OFL.txt)。
