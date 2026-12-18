# DINOv3 ViT-S/16

此目录随平台提供 LVD-1689M 预训练权重，适用 [DINOv3 License](LICENSE.md)。来源为 [Meta DINOv3](https://github.com/facebookresearch/dinov3) 的 [timm safetensors 版本](https://huggingface.co/timm/vit_small_patch16_dinov3.lvd1689m/tree/3bf4720a82ec2066db88137180ff1f83a675cef0)。

[模型配置](../../server/config/dinov3.json)固定了来源、字节数和 SHA-256。安装脚本复用校验通过的本地文件，缺失或不匹配时重新下载。分发权重时请一同保留本目录的许可文本。玩家截图和个人分类器保存在独立的数据目录。
