import json


def create_entry(
    client,
    message_id="m1",
    content="宋代商业很繁荣，汴京人口过百万。",
    files=None,
    assets=None,
    question="宋代的经济怎么样",
    overwrite=False,
):
    """按对话消息创建知识库条目。files / assets 为空时只写正文。"""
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
