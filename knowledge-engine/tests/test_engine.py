import json

import pytest
from fastapi.testclient import TestClient

from app import chunking, config, schemas


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "read_data_dir", lambda: tmp_path)
    monkeypatch.setattr(config, "_locked_data_dir", None)
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


def _create(
    client,
    message_id="m1",
    content="宋代商业很繁荣，汴京人口过百万。",
    files=None,
    assets=None,
    question="宋代的经济怎么样",
    overwrite=False,
):
    payload = {
        "title": "宋代经济",
        "content": content,
        "question": question,
        "sources": [{"url": "https://example.com", "title": "例子"}],
        "chatId": "chat1",
        "messageId": message_id,
        "assets": assets or [],
        "overwrite": overwrite,
    }
    return client.post("/entries", data={"payload": json.dumps(payload)}, files=files or [])


def test_chunk_text_splits_long_text():
    chunks = chunking.chunk_text("甲" * 1000, size=400, overlap=50)
    assert len(chunks) == 3
    assert all(len(c) <= 400 for c in chunks)


def test_create_list_search_delete(client, tmp_path):
    res = _create(
        client,
        files=[
            ("files", ("cat.png", b"\x89PNG fake", "image/png")),
            ("files", ("DESIGN.md", "# 设计\n\n主色调为墨绿色".encode(), "text/markdown")),
        ],
        assets=[
            {"kind": "image", "fileName": "cat.png", "mediaType": "image/png", "description": "一只橘猫的海报"},
            {"kind": "document", "fileName": "DESIGN.md", "mediaType": "text/markdown"},
        ],
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["created"] is True
    entry = body["entry"]
    assert entry["imageCount"] == 1 and entry["documentCount"] == 1

    again = _create(client, content="宋代商业很繁荣。")
    assert again.json()["created"] is False
    assert again.json()["entry"]["id"] == entry["id"]
    assert again.json()["entry"]["assets"] == []

    listed = client.get("/entries").json()
    assert listed["total"] == 1

    hits = client.post("/search", json={"query": "宋代"}).json()["hits"]
    assert hits and hits[0]["entry"]["id"] == entry["id"]

    assert client.post("/search", json={"query": "量子计算机编程"}).json()["hits"] == []

    assert client.delete(f"/entries/{entry['id']}").status_code == 200
    assert client.get(f"/entries/{entry['id']}").status_code == 404
    assert not (tmp_path / "knowledge" / "assets" / entry["id"]).exists()


def test_image_and_document_are_searchable(client):
    res = _create(
        client,
        message_id="m2",
        content="",
        files=[
            ("files", ("a.png", b"img", "image/png")),
            ("files", ("DESIGN.md", "# 设计系统\n\n主色调为墨绿色，圆角 8px".encode(), "text/markdown")),
        ],
        assets=[
            {"kind": "image", "fileName": "a.png", "mediaType": "image/png", "description": "一只橘猫的海报"},
            {"kind": "document", "fileName": "DESIGN.md", "mediaType": "text/markdown"},
        ],
    )
    entry = res.json()["entry"]
    image_hits = client.post("/search", json={"query": "橘猫"}).json()["hits"]
    assert image_hits[0]["sourceKind"] == "image"
    doc_hits = client.post("/search", json={"query": "墨绿色"}).json()["hits"]
    assert doc_hits[0]["sourceKind"] == "document"

    doc = next(a for a in entry["assets"] if a["kind"] == "document")
    file_res = client.get(f"/entries/{entry['id']}/assets/{doc['id']}")
    assert file_res.status_code == 200
    assert "attachment" in file_res.headers["content-disposition"]


def test_search_ignores_content_free_and_weak_matches(client):
    _create(client, message_id="q1", content="这个角度不容易违规吧", question="")
    _create(
        client,
        message_id="q2",
        content="两个配色版本都已生成：暖橙版和奶油版，戴瓜皮帽、八字胡",
        question="",
    )
    _create(client, message_id="q3", content="宋代商业很繁荣，汴京人口过百万", question="")

    for query in ["怎么样", "好不好", "这个怎么样？"]:
        assert client.post("/search", json={"query": query}).json()["hits"] == [], query

    # 向量相似度只有 0.53 左右，靠「配色」关键词命中
    hits = client.post("/search", json={"query": "配色方案"}).json()["hits"]
    assert [h["entry"]["messageId"] for h in hits] == ["q2"]

    # 没有共同关键词，靠向量相似度命中
    hits = client.post("/search", json={"query": "宋朝经济"}).json()["hits"]
    assert hits and hits[0]["entry"]["messageId"] == "q3"


def test_patch_title_and_empty_entry(client):
    entry = _create(client, message_id="m3").json()["entry"]
    patched = client.patch(f"/entries/{entry['id']}", json={"title": "新标题"}).json()
    assert patched["title"] == "新标题"
    # 只改标题不算改过，再添加不用确认覆盖；连续再添加也不会被当成改过
    for _ in range(2):
        res = _create(client, message_id="m3")
        assert res.status_code == 200, res.text
        assert res.json()["entry"]["title"] == "新标题"

    assert _create(client, message_id="m4", content="  ").status_code == 400


def test_patch_content_rebuilds_chunks(client):
    res = _create(
        client,
        message_id="m5",
        content="宋代商业很繁荣，汴京人口过百万。",
        files=[("files", ("a.png", b"img", "image/png"))],
        assets=[{"kind": "image", "fileName": "a.png", "mediaType": "image/png", "description": "一只橘猫的海报"}],
    )
    entry = res.json()["entry"]

    patched = client.patch(
        f"/entries/{entry['id']}", json={"content": "唐代长安是丝绸之路的起点。"}
    ).json()
    assert patched["content"] == "唐代长安是丝绸之路的起点。"
    assert patched["title"] == entry["title"]

    hits = client.post("/search", json={"query": "丝绸之路"}).json()["hits"]
    assert hits and hits[0]["entry"]["id"] == entry["id"]
    assert client.post("/search", json={"query": "汴京人口"}).json()["hits"] == []
    image_hits = client.post("/search", json={"query": "橘猫"}).json()["hits"]
    assert image_hits and image_hits[0]["sourceKind"] == "image"

    client.patch(
        f"/entries/{entry['id']}",
        json={"content": "风险在下面三个地方。2222\n\n## 一、总体评估\n\n**低风险**，讲锅里的事。"},
    )
    snippet = client.post("/search", json={"query": "2222"}).json()["hits"][0]["snippet"]
    assert "\n" not in snippet and "#" not in snippet and "*" not in snippet
    assert "2222" in snippet and "总体评估" in snippet

    # 有附件时正文可以清空
    assert client.patch(f"/entries/{entry['id']}", json={"content": ""}).status_code == 200
    assert client.patch(f"/entries/{entry['id']}", json={}).status_code == 422

    bare = _create(client, message_id="m6").json()["entry"]
    assert client.patch(f"/entries/{bare['id']}", json={"content": " "}).status_code == 400
    assert client.patch("/entries/nope", json={"content": "x"}).status_code == 404


def test_readd_edited_entry_requires_overwrite(client, tmp_path):
    image = [{"kind": "image", "fileName": "a.png", "mediaType": "image/png", "description": "旧图"}]
    entry = _create(
        client, message_id="m7", files=[("files", ("a.png", b"old", "image/png"))], assets=image
    ).json()["entry"]
    old_asset = entry["assets"][0]["id"]
    client.patch(f"/entries/{entry['id']}", json={"title": "改过的标题", "content": "改过的正文"})

    conflict = _create(client, message_id="m7")
    assert conflict.status_code == 409
    assert conflict.json()["detail"] == "entry_edited"

    res = _create(
        client,
        message_id="m7",
        content="对话里的原文",
        files=[("files", ("b.png", b"new", "image/png"))],
        assets=[{**image[0], "fileName": "b.png", "description": "新图"}],
        overwrite=True,
    )
    assert res.status_code == 200, res.text
    updated = res.json()["entry"]
    assert updated["id"] == entry["id"]
    assert updated["title"] == "改过的标题"
    assert updated["content"] == "对话里的原文"

    new_asset = updated["assets"][0]["id"]
    entry_dir = tmp_path / "knowledge" / "assets" / entry["id"]
    assert [p.name for p in entry_dir.iterdir()] == [f"{new_asset}.png"]
    assert client.get(f"/entries/{entry['id']}/assets/{old_asset}").status_code == 404
    assert client.get(f"/entries/{entry['id']}/assets/{new_asset}").content == b"new"

    # 覆盖后正文回到对话原文，再添加不用再确认
    assert _create(client, message_id="m7").status_code == 200


def test_list_orders_by_updated_at(client):
    first = _create(client, message_id="o1").json()["entry"]
    _create(client, message_id="o2")
    client.patch(f"/entries/{first['id']}", json={"title": "最近修改"})
    items = client.get("/entries").json()["items"]
    assert [item["messageId"] for item in items] == ["o1", "o2"]


def test_too_many_assets(client):
    count = schemas.MAX_ASSETS + 1
    res = _create(
        client,
        message_id="m8",
        files=[("files", (f"{i}.png", b"x", "image/png")) for i in range(count)],
        assets=[
            {"kind": "image", "fileName": f"{i}.png", "mediaType": "image/png"} for i in range(count)
        ],
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "too_many_assets"


def test_health(client):
    body = client.get("/health").json()
    assert body["ok"] is True and body["modelReady"] is True
