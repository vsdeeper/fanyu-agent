# knowledge-engine

凡域知识库引擎。负责条目与附件存储、切块、向量化和混合检索，只监听 `127.0.0.1:8765`，由 Next.js 的 `/api/knowledge/*` 转发调用，浏览器不直接访问。

## 启动

需要 [uv](https://docs.astral.sh/uv/)。uv 按 `.python-version` 使用 Python 3.14；本机没有时会自动下载。

在项目根目录跑 `pnpm dev` 会同时启动 Next.js 和引擎。只想启动引擎时：

```bash
pnpm dev:knowledge
# 等价于：uv run --directory knowledge-engine uvicorn app.main:app --host 127.0.0.1 --port 8765 --reload --reload-dir app
# 改了 app/ 下的代码会自动重启，每次重启都要重新加载 embedding 模型
```

`uv` 不在 PATH 里时（例如用 `pip install --user uv` 安装），可以改用 `python -m uv`。

启动时会自检：加载 sqlite-vec 扩展、建表、加载 embedding 模型。任一步失败进程直接退出。运行中可以访问 `GET /health` 再检查一次。

## 数据位置

读取项目根目录 `data/local-config.json` 的 `dataDir`（和 Next.js 同一个数据目录），数据放在数据目录下的 `knowledge/`：

- `knowledge.db`：条目、附件记录、片段、FTS5 关键词索引和 sqlite-vec 向量。日志模式为 `DELETE`，不产生 `-wal`/`-shm`。
- `assets/{entryId}/`：图片和文档的副本。

在应用配置里改了数据目录后，要重启引擎才会生效。

## 缓存

都在 `knowledge-engine/.cache/`，已加入 `.gitignore`：

- `fastembed/`：embedding 模型 `BAAI/bge-small-zh-v1.5`，约 90 MB，首次启动时从 Hugging Face 下载。下载慢时可以先设置环境变量 `HF_ENDPOINT=https://hf-mirror.com` 再启动。
- `jieba.cache`：jieba 词典随包安装，不需要下载；首次分词时在这里生成加载缓存。

## 换 embedding 模型

修改 `app/config.py` 的 `EMBEDDING_MODEL` 和 `EMBEDDING_DIM` 后重启。引擎发现库里记录的模型不同，会自动重建全部向量。

## Windows 注意事项

`onnxruntime` 1.21 起的 Windows 二进制需要 VC++ 运行库 14.40 以上。运行库太旧时，导入 onnxruntime（启动引擎）会直接崩溃，没有报错信息。遇到这种情况先升级 [VC++ 运行库](https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist)。

## 维护

- `POST /maintenance/vacuum`：大量删除条目后回收数据库空间。

## 测试

```bash
cd knowledge-engine
uv run pytest
```
