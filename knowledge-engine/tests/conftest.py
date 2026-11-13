import pytest
from fastapi.testclient import TestClient

from app import config


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """把数据目录指到临时目录，并用真实 embedding 模型启动应用。"""
    monkeypatch.setattr(config, "read_data_dir", lambda: tmp_path)
    monkeypatch.setattr(config, "_locked_data_dir", None)
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
