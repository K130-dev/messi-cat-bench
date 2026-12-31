"""Check the public task catalog and scores. Use --media to also run ffprobe."""
import argparse
import json
import re
import subprocess
from decimal import Decimal, ROUND_HALF_UP
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "tasks"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"), parse_float=Decimal)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def asset(folder, name):
    path = (folder / name).resolve()
    require(path.is_relative_to(folder) and path.is_file() and path.stat().st_size, f"素材不可用 {name}")
    return path


def unique(items):
    ids = [item["id"] for item in items]
    require(ids and len(ids) == len(set(ids)), f"列表为空或 ID 重复 {ids}")


def check_video(path, data):
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)
    ]))
    comment = probe["format"].get("tags", {}).get("comment", "")
    require(not comment.startswith("vid:"), f"{path} 含内部视频编号")
    streams = probe["streams"]
    video = next(s for s in streams if s["codec_type"] == "video")
    audio = any(s["codec_type"] == "audio" for s in streams)
    settings = data["settings"]
    require(audio == settings["generate_audio"], f"{path} 音轨不符")
    require(Fraction(video["avg_frame_rate"]) == data["fps"], f"{path} 帧率不符")
    require(int(video["nb_frames"]) == data["frames"], f"{path} 帧数不符")
    require(Fraction(video["width"], video["height"]) == Fraction(settings["ratio"].replace(":", "/")),
            f"{path} 画幅不符")


def weighted(items, scores, subscores, scale):
    unique(items)
    require(sum(item["weight"] for item in items) == 1, "评分权重之和应为 1")
    require(set(scores) == {item["id"] for item in items}, "评分项和评分标准不匹配")
    total = Decimal(0)
    for item in items:
        key = item["id"]
        value = scores[key]
        if item.get("subitems"):
            expected = weighted(item["subitems"], subscores[key], {}, scale)
            require(value == expected, f"{key} 子项加权应为 {expected}")
        else:
            require(scale[0] <= value <= scale[1] and int(value) == value, f"{key} 评分越界或非整数")
        total += value * item["weight"]
    return total


def check_english(task, data, folder):
    require(all(task.get("en", {}).get(k) for k in ("name", "description")), "请填写英文题目和说明")
    en = read(asset(folder, "en.json"))
    require(en.get("prompt") and en.get("title"), "英文提示词或标题为空")
    for dim in data["method"]["dimensions"]:
        for item in [dim, *dim["subitems"]]:
            require(en["metrics"].get(item["id"]), f'缺少英文评分项 {item["id"]}')
    for sample in data["samples"]:
        require(en["comments"].get(sample["id"]), f'缺少英文评语 {sample["id"]}')
    require("rubric" not in en and "rubric" not in data, "评分细则应留在私有数据仓库")


def check_task(task, media, brands, models):
    require(re.fullmatch(r"[a-z0-9-]+", task["id"]), "题目 ID 只能使用小写字母、数字和连字符")
    folder = ROOT / task["id"]
    data = read(asset(folder, "benchmark.json"))
    check_english(task, data, folder)
    for field in ("art", "banner"):
        if task.get(field):
            asset(folder, task[field])
    if data.get("reference"):
        asset(folder, data["reference"])
    method = data["method"]
    require(method["rounding"] == "ROUND_HALF_UP", "请确认舍入方式与网站说明一致")
    require(method["scale"] == [1, 5] and method["decimals"] == 2, "总榜使用五分制，保留两位小数")
    dimensions = method["dimensions"]
    require(len(dimensions) == 8 and all(d["weight"] == Decimal("0.125") for d in dimensions),
            "总榜要求八个主维度等权")
    require(data["fps"] > 0 and data["frames"] > 1, "时间轴参数无效")
    samples = data["samples"]
    unique(samples)
    means = {}
    private_fields = {"source", "model_id", "original_video", "original_sha256", "trimmed_video"}
    for sample in samples:
        require(sample.get("brand") in brands, f'{sample["name"]} 未配置品牌')
        identity = (sample["brand"], sample["name"])
        require(models.setdefault(sample["id"], identity) == identity,
                f'模型 ID {sample["id"]} 在不同题目中的品牌或名称不一致')
        require(not private_fields.intersection(sample), f'{sample["name"]} 含内部归档字段')
        video = asset(folder, sample["video"])
        asset(folder, sample["poster"])
        if media:
            check_video(video, data)
        score = weighted(dimensions, sample["scores"], sample.get("subscores", {}), method["scale"])
        means[sample["id"]] = score
        display = score.quantize(Decimal(1).scaleb(-method["decimals"]), rounding=ROUND_HALF_UP)
        require(str(display) == sample["display_score"], f'{sample["name"]} 总分应为 {display}')
    for sample in samples:
        rank = 1 + sum(value > means[sample["id"]] for value in means.values())
        require(rank == sample["rank"], f'{sample["name"]} 排名应为 {rank}')
    print(f'{task["number"]} {task["name"]} {data["version"]} · {len(samples)} 条样片通过校验')
    return {dim["id"] for dim in dimensions}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--media", action="store_true", help="使用 ffprobe 校验视频")
    tasks = read(ROOT / "index.json")
    unique(tasks)
    args = parser.parse_args()
    logos = ROOT.parent / "assets" / "brands"
    brands = read(logos / "index.json")
    for key, brand in brands.items():
        require(brand.get("modelLogo") or brand.get("companyLogo"), f"{key} 缺少标志")
        for field in ("modelLogo", "companyLogo"):
            if brand.get(field):
                asset(logos, brand[field])
    models = {}
    common = check_task(tasks[0], args.media, brands, models)
    for task in tasks[1:]:
        require(check_task(task, args.media, brands, models) == common,
                f'{task["name"]} 的八个主维度 ID 与其他题目不一致')
