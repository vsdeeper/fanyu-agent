from app import entries

from tests.helpers import create_entry


def test_is_safe_id_rejects_path_pieces():
    assert entries.is_safe_id("abc123")
    assert not entries.is_safe_id("../x")
    assert not entries.is_safe_id("a/b")
    assert not entries.is_safe_id("")


def test_to_plain_text_strips_markdown():
    plain = entries.to_plain_text("## 一、总体评估\n\n**低风险**，讲锅里的事。")
    assert "\n" not in plain
    assert "#" not in plain
    assert "*" not in plain
    assert "总体评估" in plain
    assert "低风险" in plain


def test_make_excerpt_appends_ellipsis():
    assert entries.make_excerpt("甲乙丙", limit=2) == "甲乙…"


def test_create_list_search_delete(client, tmp_path):
    res = create_entry(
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

    again = create_entry(client, content="宋代商业很繁荣。")
    assert again.json()["created"] is False
    assert again.json()["entry"]["id"] == entry["id"]
    assert again.json()["entry"]["assets"] == []

    listed = client.get("/entries").json()
    assert listed["total"] == 1

    hits = client.post("/search", json={"query": "宋代"}).json()["hits"]
    assert hits and hits[0]["entry"]["id"] == entry["id"]

    assert client.delete(f"/entries/{entry['id']}").status_code == 200
    assert client.get(f"/entries/{entry['id']}").status_code == 404
    assert not (tmp_path / "knowledge" / "assets" / entry["id"]).exists()


def test_patch_title_and_empty_entry(client):
    entry = create_entry(client, message_id="m3").json()["entry"]
    patched = client.patch(f"/entries/{entry['id']}", json={"title": "新标题"}).json()
    assert patched["title"] == "新标题"
    for _ in range(2):
        res = create_entry(client, message_id="m3")
        assert res.status_code == 200, res.text
        assert res.json()["entry"]["title"] == "新标题"

    assert create_entry(client, message_id="m4", content="  ").status_code == 400


def test_patch_content_rebuilds_chunks(client):
    res = create_entry(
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

    client.patch(
        f"/entries/{entry['id']}",
        json={"content": "风险在下面三个地方。2222\n\n## 一、总体评估\n\n**低风险**，讲锅里的事。"},
    )
    snippet = client.post("/search", json={"query": "2222"}).json()["hits"][0]["snippet"]
    assert "\n" not in snippet and "#" not in snippet and "*" not in snippet
    assert "2222" in snippet and "总体评估" in snippet

    assert client.patch(f"/entries/{entry['id']}", json={"content": ""}).status_code == 200
    assert client.patch(f"/entries/{entry['id']}", json={}).status_code == 422

    bare = create_entry(client, message_id="m6").json()["entry"]
    assert client.patch(f"/entries/{bare['id']}", json={"content": " "}).status_code == 400
    assert client.patch("/entries/nope", json={"content": "x"}).status_code == 404


def test_readd_edited_entry_requires_overwrite(client, tmp_path):
    image = [{"kind": "image", "fileName": "a.png", "mediaType": "image/png", "description": "旧图"}]
    entry = create_entry(
        client, message_id="m7", files=[("files", ("a.png", b"old", "image/png"))], assets=image
    ).json()["entry"]
    old_asset = entry["assets"][0]["id"]
    client.patch(f"/entries/{entry['id']}", json={"title": "改过的标题", "content": "改过的正文"})

    conflict = create_entry(client, message_id="m7")
    assert conflict.status_code == 409
    assert conflict.json()["detail"] == "entry_edited"

    res = create_entry(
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
    assert create_entry(client, message_id="m7").status_code == 200


def test_list_orders_by_updated_at(client):
    first = create_entry(client, message_id="o1").json()["entry"]
    create_entry(client, message_id="o2")
    client.patch(f"/entries/{first['id']}", json={"title": "最近修改"})
    items = client.get("/entries").json()["items"]
    assert [item["messageId"] for item in items] == ["o1", "o2"]
