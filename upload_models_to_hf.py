"""
把 before.ply / after.ply 上传到 HuggingFace，供 web viewer 跨域加载。

用法：
  1. pip install -U huggingface_hub          # 若未装
  2. huggingface-cli login                   # 输入你自己的 HF token（脚本不会替你输入）
  3. python upload_models_to_hf.py

脚本会：创建 public repo `pano-3dgs-viewer-models`，上传两个 .ply，
最后打印 resolve 直链 + 你的 HF 用户名（用于填进 main.js 的 HF_BASE）。
"""
from pathlib import Path
from huggingface_hub import HfApi, create_repo, whoami

REPO_NAME = "pano-3dgs-viewer-models"
SRC = Path(
    r"C:/Users/zhujunlin/Documents/Claude/Projects/3dgs"
    r"/phase3-panoramic-3dgs-demo/week9-web-viewer/assets/models"
)
FILES = ["after.ply", "before.ply"]  # 先传小的，便于尽早验证

api = HfApi()
user = whoami()["name"]
repo_id = f"{user}/{REPO_NAME}"
print(f"HF 账号：{user}  →  目标 repo：{repo_id}\n")

create_repo(repo_id, repo_type="model", private=False, exist_ok=True)

for f in FILES:
    p = SRC / f
    assert p.exists(), f"找不到 {p}"
    print(f"上传 {f}  ({p.stat().st_size / 1048576:.0f} MB) ...")
    api.upload_file(
        path_or_fileobj=str(p),
        path_in_repo=f,
        repo_id=repo_id,
        repo_type="model",
    )

print("\n✅ 完成！resolve 直链（带 CORS，可被网页跨域加载）：")
for f in FILES:
    print(f"  https://huggingface.co/{repo_id}/resolve/main/{f}")
print(f"\n👉 把 main.js 顶部 HF_BASE 里的 __HF_USER__ 换成：{user}")
