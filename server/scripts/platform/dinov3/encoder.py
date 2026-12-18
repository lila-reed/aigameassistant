"""本机 DINOv3 特征进程。仅读写标准管道，绝不接受文件名或远端模型地址。"""

import base64
import hashlib
import io
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageOps
from safetensors.torch import load_file
import torch

ROOT = Path(__file__).resolve().parents[4]
CONFIG = json.loads((ROOT / "server/config/dinov3.json").read_text(encoding="utf-8"))
WEIGHTS = ROOT / "models/dinov3" / CONFIG["file"]
sys.path.insert(0, str(ROOT / "dinov3"))
# 仅导入官方骨干，避免 hubconf 同时加载检测、深度估计等无关依赖。
from dinov3.hub.backbones import dinov3_vits16


def load_model():
    with WEIGHTS.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != CONFIG["sha256"]:
            raise ValueError("DINOv3 SHA-256 mismatch")
    model = dinov3_vits16(pretrained=False)
    state = load_file(str(WEIGHTS), device="cpu")
    state["storage_tokens"] = state.pop("reg_token")
    for i in range(len(model.blocks)):
        for j in (1, 2):
            state[f"blocks.{i}.ls{j}.gamma"] = state.pop(f"blocks.{i}.gamma_{j}")
    # timm 省略了全零 QKV 偏置、训练用 mask 和可计算的 RoPE 周期。
    # 只补齐这些确定性初值，其余键或形状不匹配时严格拒绝启动。
    for key, value in model.state_dict().items():
        if key in ("mask_token", "rope_embed.periods") or key.endswith((".qkv.bias", ".qkv.bias_mask")):
            state[key] = value
    model.load_state_dict(state, strict=True)
    return model.eval().requires_grad_(False)


def decode(data):
    with Image.open(io.BytesIO(base64.b64decode(data, validate=True)), formats=("JPEG", "PNG", "WEBP")) as image:
        if (min(image.size) < 16 or max(image.size) > 8192 or image.width * image.height > 16_777_216
                or getattr(image, "is_animated", False)):
            raise ValueError("Invalid frame dimensions")
        return ImageOps.exif_transpose(image).convert("RGB")


def prepare(image):
    # 只保存重新编码的缩小图，不保留上传文件的元数据。
    image.thumbnail((768, 768), Image.Resampling.LANCZOS)
    if min(image.size) < 16:
        raise ValueError("Invalid frame ratio")
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=92)
    return base64.b64encode(buffer.getvalue()).decode("ascii")


@torch.inference_mode()
def feature(model, image):
    # 遵循 LVD-1689M 的缩放和 ImageNet 归一化。
    resized = image.resize((256, 256), Image.Resampling.BILINEAR)
    pixels = torch.from_numpy(np.array(resized)).float().div_(255)
    pixels.sub_(torch.tensor([0.485, 0.456, 0.406])).div_(torch.tensor([0.229, 0.224, 0.225]))
    vector = model(pixels.permute(2, 0, 1).unsqueeze(0))[0]
    if vector.shape != (384,) or not torch.isfinite(vector).all() or vector.norm() == 0:
        raise ValueError("Invalid DINOv3 output")
    return vector.tolist()


def main():
    torch.set_num_threads(2)
    torch.set_num_interop_threads(1)
    model = load_model()
    feature(model, Image.new("RGB", (256, 256)))  # 预热成功后才接受请求
    if "--check" in sys.argv:
        print("DINOv3 ViT-S/16 | CPU | 384-dim CLS | SHA-256 OK")
        return
    print('{"ready":true}', flush=True)
    for line in sys.stdin.buffer:
        request = json.loads(line)
        try:
            image = decode(request["image"])
            if request["action"] == "prepare":
                print(json.dumps({"image": prepare(image)}), flush=True)
                continue
            region = request.get("region")
            if region is not None:
                if not isinstance(region, dict) or set(region) != {"x", "y", "width", "height"}:
                    raise ValueError("Invalid region")
                x, y, width, height = (region[key] for key in ("x", "y", "width", "height"))
                values = (x, y, width, height)
                if any(isinstance(value, bool) or not isinstance(value, (int, float)) for value in values):
                    raise ValueError("Invalid region")
                if not all(np.isfinite(value) for value in values):
                    raise ValueError("Invalid region")
                if width <= 0 or height <= 0 or x < 0 or y < 0 or x + width > 1 + 1e-9 or y + height > 1 + 1e-9:
                    raise ValueError("Invalid region")
                left = max(0, int(np.floor(x * image.width)))
                top = max(0, int(np.floor(y * image.height)))
                right = min(image.width, int(np.ceil((x + width) * image.width)))
                bottom = min(image.height, int(np.ceil((y + height) * image.height)))
                if right <= left or bottom <= top:
                    raise ValueError("Invalid region")
                image = image.crop((left, top, right, bottom))
        except (ValueError, OSError, SyntaxError, Image.DecompressionBombError):
            print('{"error":"image"}', flush=True)
            continue
        print(json.dumps({"feature": feature(model, image)}, allow_nan=False), flush=True)


if __name__ == "__main__":
    main()
